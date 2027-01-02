import { expect, test, type Page } from "@playwright/test";
import type { FoldedDiff, FoldedDiffSettings } from "./fixtures/mount-folded-diff.js";
import { gotoPage } from "./helpers.js";

declare global {
  interface Window {
    __folded?: FoldedDiff;
  }
}

async function mountDiff(page: Page, settings: FoldedDiffSettings = {}): Promise<void> {
  // Browser tests run without highlighting unless they ask for it.
  if (settings.highlight) {
    await page.addInitScript(() => Reflect.set(globalThis, "__kitUiForceSyntaxHighlight", true));
  }
  await gotoPage(page, "pierre-file-diff");
  await page.evaluate(async (settings) => {
    const { mountFoldedDiff } = await import("/tests/browser/fixtures/mount-folded-diff.ts");
    window.__folded = mountFoldedDiff(settings);
  }, settings);
  if (!settings.whole && !settings.syntaxGap && !settings.lone)
    await expect(bars(page).first()).toBeVisible();
  if (settings.highlight) await expect(colored(page).first()).toBeAttached();
}

const diff = (page: Page) => page.locator("diffs-container");
const colored = (page: Page) => diff(page).locator("[data-line] span[style*='--diffs-token']");
const bars = (page: Page) => page.locator("diffs-container [data-unmodified-lines]:visible");
const marks = (page: Page) => page.locator("diffs-container [data-kit-gap-note]:visible");
const bar = (page: Page, text: RegExp) =>
  page.locator("diffs-container [data-separator-content]:visible").filter({ hasText: text });
const scrollTo = (page: Page, line: number, side: "additions" | "deletions" = "additions") =>
  page.evaluate(([line, side]) => window.__folded!.scrollTo(line, side), [line, side] as const);
const load = (page: Page) => page.evaluate(() => window.__folded!.load());

/** Whether the line with this text is in the visible part of the scrolling box. */
const inView = (page: Page, text: string) =>
  diff(page).evaluate((host, text) => {
    const line = [...host.shadowRoot!.querySelectorAll("[data-line]")].find((el) =>
      el.textContent.includes(text),
    );
    if (!line) return false;
    const box = host.closest("#folded-diff")!.getBoundingClientRect();
    const { top, bottom } = line.getBoundingClientRect();
    return top >= box.top && bottom <= box.bottom;
  }, text);

for (const viewMode of ["unified", "split"] as const) {
  test(`a ${viewMode} diff says which folded lines have comments`, async ({ page }) => {
    await mountDiff(page, {
      viewMode,
      comments: [[3], [10], [50], [60, "deletions"], [300], [500], [501], [502]],
    });
    await expect(marks(page)).toHaveText(["1 comment", "2 comments", "1 comment", "3 comments"]);
    await page.evaluate(() => window.__folded!.comment(202, 300));
    await expect(marks(page)).toHaveText(["2 comments"]);
    await expect(bar(page, /- 199 unmodified lines/)).toContainText("2 comments");
    // Opening the lines shows their comment and leaves it out of the note.
    await marks(page).click();
    await load(page);
    await expect(page.getByText("Comment on 202")).toBeVisible();
    await expect(marks(page)).toHaveText(["1 comment"]);
  });

  test(`scrollToLine opens folded lines of a ${viewMode} diff`, async ({ page }) => {
    await mountDiff(page, { viewMode });
    expect(await scrollTo(page, 300)).toBe(true);
    await load(page);
    // Line 300 of the new file is line 299 of the old one.
    await expect.poll(() => inView(page, "line299 =")).toBe(true);
    // The file is there now, so the next lines need no request.
    expect(await scrollTo(page, 300, "deletions")).toBe(true);
    await expect.poll(() => inView(page, "line300 =")).toBe(true);
    for (const [line, text] of [
      [3, "line3 ="],
      [390, "line389 ="],
      [595, "line594 ="],
    ] as const) {
      expect(await scrollTo(page, line)).toBe(true);
      await expect.poll(() => inView(page, text)).toBe(true);
    }
    expect(await scrollTo(page, 150, "deletions")).toBe(true);
    await expect.poll(() => inView(page, "line150 =")).toBe(true);
    expect(await page.evaluate(() => window.__folded!.loads)).toBe(1);
  });
}

test("scrollToLine opens only the lines near the one it goes to", async ({ page }) => {
  await mountDiff(page);
  await scrollTo(page, 20);
  await load(page);
  await expect.poll(() => inView(page, "line20 =")).toBe(true);
  await expect(diff(page)).not.toContainText("line150 =");
});

test("scrollToLine cannot open lines without a loader", async ({ page }) => {
  await mountDiff(page, { loader: false, comments: [[50]] });
  expect(await scrollTo(page, 300)).toBe(false);
  await expect(marks(page)).toHaveText(["1 comment"]);
  await expect(bar(page, /- 190 unmodified lines/)).toContainText("1 comment");
});

for (const wrap of [false, true]) {
  test(`scrollToLine reaches its line while colors are pending${wrap ? ", with wrapped lines" : ""}`, async ({
    page,
  }) => {
    await mountDiff(page, { highlight: true, wrap, comments: [[500]] });
    for (const line of [500, 300]) {
      expect(await scrollTo(page, line)).toBe(true);
      if (line === 500) await load(page);
      await expect.poll(() => inView(page, `line${line - 1} =`)).toBe(true);
    }
    await expect(page.getByText("Comment on 500")).toBeAttached();
    await expect(
      diff(page).locator("[data-diff-new-line='300'] span[style*='--diffs-token']").first(),
    ).toBeAttached();
    expect(await inView(page, "line299 =")).toBe(true);
  });
}

for (const viewMode of ["unified", "split"] as const) {
  test(`a first jump in a ${viewMode} diff ends at its line once the colors are there`, async ({
    page,
  }) => {
    await mountDiff(page, { viewMode, highlight: true, wrap: true, comments: [[300]] });
    expect(await scrollTo(page, 300)).toBe(true);
    await load(page);
    await expect(
      diff(page).locator("[data-diff-new-line='300'] span[style*='--diffs-token']").first(),
    ).toBeAttached();
    await expect.poll(() => inView(page, "line299 =")).toBe(true);
    await expect(page.getByText("Comment on 300")).toBeVisible();
  });
}

for (const [firstLine, text] of [
  ["inserted", "line49 ="],
  ["deleted", "line51 ="],
] as const) {
  test(`lines after a first line that is ${firstLine} can be reached`, async ({ page }) => {
    await mountDiff(page, { firstLine, comments: [[50]] });
    await expect(marks(page)).toHaveText(["1 comment"]);
    expect(await scrollTo(page, 50)).toBe(true);
    await load(page);
    await expect.poll(() => inView(page, text)).toBe(true);
  });
}

for (const [firstLine, text] of [
  ["inserted", "line49 ="],
  ["deleted", "line51 ="],
] as const) {
  test(`lines after a first line that is ${firstLine} can be reached when nothing else changes`, async ({
    page,
  }) => {
    await mountDiff(page, { firstLine, lone: true });
    expect(await scrollTo(page, 50)).toBe(true);
    await load(page);
    await expect.poll(() => inView(page, text)).toBe(true);
  });
}

test("a jump that was replaced shows no error when its file fails", async ({ page }) => {
  await mountDiff(page);
  await scrollTo(page, 300);
  await scrollTo(page, 402);
  await page.evaluate(() => window.__folded!.fail());
  await page.evaluate(() => new Promise((done) => setTimeout(done, 100)));
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("replacing a jump leaves a file alone that the diff itself waits for", async ({ page }) => {
  await mountDiff(page, { syntaxGap: true });
  const requests = () => page.evaluate(() => window.__folded!.requests.length);
  await expect.poll(requests).toBe(1);
  await scrollTo(page, 300);
  await scrollTo(page, 401);
  await page.evaluate(() => window.__folded!.requests.forEach((request) => request.load()));
  await expect(bars(page).first()).toBeVisible();
  await expect(diff(page)).toContainText("after400");
});

for (const viewMode of ["unified", "split"] as const) {
  test(`in a ${viewMode} diff, a button that opens lines says that they have comments`, async ({
    page,
  }) => {
    await mountDiff(page, { viewMode, comments: [[50], [60]] });
    const described = (hunkIndex: number) =>
      diff(page)
        .locator(`[data-expand-index="${hunkIndex}"] [data-expand-button]:visible`)
        .evaluateAll((buttons) =>
          buttons.map((button) => {
            const id = button.getAttribute("aria-describedby");
            return id && (button.getRootNode() as ShadowRoot).getElementById(id)?.textContent;
          }),
        );
    expect(new Set(await described(1))).toEqual(new Set(["2 comments"]));
    expect(new Set(await described(0))).toEqual(new Set([null]));
    await page.evaluate(() => window.__folded!.comment());
    await expect.poll(async () => [...new Set(await described(1))]).toEqual([null]);
  });
}

test("a newer jump replaces one that waits for the file", async ({ page }) => {
  await mountDiff(page);
  expect(await scrollTo(page, 300)).toBe(true);
  expect(await scrollTo(page, 402)).toBe(true);
  await expect(marks(page)).toHaveCount(0);
  const before = await diff(page).evaluate((host) => host.parentElement!.scrollTop);
  await load(page);
  await expect.poll(() => page.evaluate(() => window.__folded!.loads)).toBe(1);
  await page.evaluate(() => new Promise((done) => setTimeout(done, 200)));
  expect(await inView(page, "line401 =")).toBe(true);
  await expect(diff(page)).not.toContainText("line299 =");
  expect(before).toBeGreaterThanOrEqual(0);
});

test("a press on a fold replaces a jump that waits for the file", async ({ page }) => {
  await mountDiff(page);
  expect(await scrollTo(page, 500)).toBe(true);
  await bars(page).first().click();
  await expect(marks(page)).toHaveText(["Loading lines"]);
  await load(page);
  await expect(diff(page)).toContainText("line3 =");
  // Opening the other fold later does not jump.
  await bars(page).last().click();
  await expect(diff(page)).toContainText("line420 =");
  expect(await inView(page, "line499 =")).toBe(false);
});

for (const [line, gap] of [
  [50, /- 190 unmodified lines/],
  [300, /- 199 unmodified lines/],
] as const) {
  test(`a split diff without a loader counts a comment on line ${line} once`, async ({ page }) => {
    await mountDiff(page, { viewMode: "split", loader: false, comments: [[line]] });
    await expect(marks(page)).toHaveText(["1 comment"]);
    await expect(bar(page, gap)).toContainText("1 comment");
  });
}

test("scrollToLine says no for lines that do not exist", async ({ page }) => {
  await mountDiff(page);
  await scrollTo(page, 595);
  await load(page);
  await expect.poll(() => inView(page, "line594 =")).toBe(true);
  expect(await scrollTo(page, 602)).toBe(false);
  expect(await scrollTo(page, 601, "deletions")).toBe(false);
});

for (const [whole, side, missing] of [
  ["added", "additions", "deletions"],
  ["deleted", "deletions", "additions"],
] as const) {
  for (const bare of [false, true]) {
    test(`scrollToLine says no for the missing side of a file that is ${whole}${bare ? ", from a bare patch" : ""}`, async ({
      page,
    }) => {
      await mountDiff(page, { whole, bare });
      await expect(diff(page)).toContainText("const two");
      expect(await scrollTo(page, 2, side)).toBe(true);
      expect(await scrollTo(page, 1, missing)).toBe(false);
      expect(await scrollTo(page, 9, side)).toBe(false);
      expect(await page.evaluate(() => window.__folded!.loads)).toBe(0);
    });
  }
}

test("a jump still works after new comments arrived", async ({ page }) => {
  await mountDiff(page);
  await bars(page)
    .nth(1)
    .click({ modifiers: ["Shift"] });
  await load(page);
  await expect(diff(page)).toContainText("line150 =");
  await page.evaluate(() => window.__folded!.comment(150));
  await expect(page.getByText("Comment on 150")).toBeAttached();
  expect(await scrollTo(page, 150)).toBe(true);
  await expect.poll(() => inView(page, "line150 =")).toBe(true);
});

test("the loading text goes away when a second request answers first", async ({ page }) => {
  await mountDiff(page, { syntaxGap: true });
  const requests = () => page.evaluate(() => window.__folded!.requests.length);
  const answer = (index: number, how: "load" | "fail") =>
    page.evaluate(([index, how]) => window.__folded!.requests[index]![how](), [
      index,
      how,
    ] as const);
  await expect.poll(requests).toBe(1);
  await answer(0, "fail");
  await expect(page.getByRole("alert")).toContainText("offline");
  await bars(page).nth(1).click();
  await expect.poll(requests).toBe(2);
  await answer(1, "fail");
  await page.getByRole("button", { name: "Retry" }).click();
  // Retry also wakes the diff's own request for the file.
  await expect.poll(requests).toBe(4);
  await answer(3, "load");
  await expect(diff(page)).toContainText("line50 =");
  await expect(marks(page)).toHaveCount(0);
  await expect(page.locator(".kit-pierre-diff > [role='status']")).toHaveText("");
});

test("scrollToLine opens folded lines in a virtualized diff when a loader is supplied", async ({
  page,
}) => {
  await mountDiff(page, { virtual: true, comments: [[50]] });
  await expect(marks(page)).toHaveText(["1 comment"]);
  expect(await scrollTo(page, 300)).toBe(true);
  await expect.poll(() => page.evaluate(() => window.__folded!.loads)).toBe(1);
  await load(page);
  await expect.poll(() => inView(page, "line299 =")).toBe(true);
});

test("scrollToLine cannot open folded lines in a virtualized diff without a loader", async ({
  page,
}) => {
  await mountDiff(page, { virtual: true, loader: false, comments: [[50]] });
  await expect(marks(page)).toHaveText(["1 comment"]);
  expect(await scrollTo(page, 300)).toBe(false);
  expect(await page.evaluate(() => window.__folded!.loads)).toBe(0);
});

test("Retry after a full-context render error still completes a pending scrollToLine jump", async ({
  page,
}) => {
  await mountDiff(page);
  await page.evaluate(async () => {
    const { failNextFullContextRenderOnce } =
      await import("/tests/browser/fixtures/fail-pierre-full-context-render.ts");
    failNextFullContextRenderOnce("file", "simulated full-context render failure");
  });

  expect(await scrollTo(page, 300)).toBe(true);
  await load(page);
  const alert = page.getByRole("alert");
  await expect(alert).toBeVisible();
  await expect(alert).toContainText("simulated full-context render failure");

  await alert.getByRole("button", { name: "Retry" }).click();
  await load(page);
  await expect(alert).toHaveCount(0);
  await expect.poll(() => inView(page, "line299 =")).toBe(true);
});

test("a bar says that its lines are loading", async ({ page }) => {
  await mountDiff(page, { comments: [[50]] });
  expect(await scrollTo(page, 0)).toBe(false);
  const status = page.locator(".kit-pierre-diff > [role='status']");
  await expect(status).toHaveText("");
  await bars(page).nth(1).click();
  await expect(marks(page)).toHaveText(["Loading lines"]);
  await expect(bar(page, /- 190 unmodified lines/)).toContainText("Loading lines");
  await expect(status).toHaveText("Loading lines");
  await page.evaluate(() => window.__folded!.fail());
  await expect(page.getByRole("alert")).toContainText("offline");
  await expect(marks(page)).toHaveText(["1 comment"]);
  await expect(status).toHaveText("");

  await page.getByRole("button", { name: "Retry" }).click();
  await expect(marks(page)).toHaveText(["Loading lines"]);
  await load(page);
  await expect(diff(page)).toContainText("line50 =");
  await expect(marks(page)).toHaveCount(0);
  await expect(status).toHaveText("");
});

test("another file does not keep the loading note", async ({ page }) => {
  await mountDiff(page);
  await bars(page).nth(1).click();
  await expect(marks(page)).toHaveText(["Loading lines"]);
  await page.evaluate(() => window.__folded!.nextFile());
  await expect(marks(page)).toHaveCount(0);
  await expect(bars(page).first()).toBeVisible();
});

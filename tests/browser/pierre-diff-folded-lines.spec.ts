import { expect, test, type Page } from "@playwright/test";
import type { FoldedDiff, FoldedDiffSettings } from "./fixtures/mount-folded-diff.js";
import { gotoPage } from "./helpers.js";

declare global {
  interface Window {
    __folded?: FoldedDiff;
  }
}

async function mountDiff(page: Page, settings: FoldedDiffSettings = {}): Promise<void> {
  await gotoPage(page, "pierre-file-diff");
  await page.evaluate(async (settings) => {
    const { mountFoldedDiff } = await import("/tests/browser/fixtures/mount-folded-diff.ts");
    window.__folded = mountFoldedDiff(settings);
  }, settings);
  await expect(bars(page).first()).toBeVisible();
}

const diff = (page: Page) => page.locator("diffs-container");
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

test("scrollToLine leaves the folds of a virtualized diff closed", async ({ page }) => {
  await mountDiff(page, { virtual: true, comments: [[50]] });
  await expect(marks(page)).toHaveText(["1 comment"]);
  expect(await scrollTo(page, 300)).toBe(false);
  expect(await page.evaluate(() => window.__folded!.loads)).toBe(0);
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

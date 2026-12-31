import { expect, test, type Page } from "@playwright/test";
import type { ComponentProps } from "svelte";
import type { PierreFileDiff } from "../../src/lib/pierre-diff.js";
import { gotoPage } from "./helpers.js";

// Selecting lines in a diff whose app passes no `selectedRange`.

type Props = ComponentProps<typeof PierreFileDiff>;
type Range = NonNullable<Props["selectedRange"]>;
type Settings = Partial<
  Pick<
    Props,
    | "enableLineSelection"
    | "lineAnnotations"
    | "wordWrap"
    | "selectedRange"
    | "selectedRanges"
    | "viewMode"
  >
> & { path?: string };

declare global {
  interface Window {
    __selection?: {
      selected: (Range | null)[];
      added: Range[];
      update: (next: Settings) => void;
    };
  }
}

const LINES = 60;

/** Mounts a diff with one removed and one added line after 60 lines. */
async function mountDiff(page: Page, callbacks: ("select" | "add")[]): Promise<void> {
  await gotoPage(page, "pierre-file-diff");
  await page.evaluate(
    async ({ callbacks, count }) => {
      const [{ mountReactive }, { PierreFileDiff }] = await Promise.all([
        import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
        import("/src/lib/pierre-diff.ts"),
      ]);
      const host = document.createElement("div");
      document.body.replaceChildren(host);
      const file = (path: string) => ({
        path,
        patch: [
          `@@ -1,${count + 1} +1,${count + 1} @@`,
          ...Array.from({ length: count }, (_, i) => ` const line${i + 1} = ${i + 1};`),
          "-const before = 0;",
          "+const after = 0;",
          "",
        ].join("\n"),
      });
      const selected: (Range | null)[] = [];
      const added: Range[] = [];
      const { update } = mountReactive(PierreFileDiff, host, {
        file: file("one.ts"),
        disableSyntaxHighlighting: true,
        enableLineSelection: true,
        ...(callbacks.includes("select") && {
          onLineSelected: (range: Range | null) => void selected.push(range),
        }),
        ...(callbacks.includes("add") && {
          onGutterUtilityClick: (range: Range) => void added.push(range),
        }),
        renderAnnotation: () => {
          const note = document.createElement("p");
          note.textContent = "A new comment";
          return note;
        },
      });
      window.__selection = {
        selected,
        added,
        update: ({ path, ...next }) => update({ ...next, ...(path && { file: file(path) }) }),
      };
    },
    { callbacks, count: LINES },
  );
  await expect(number(page, 3)).toBeVisible();
}

const diff = (page: Page) => page.locator(".kit-pierre-diff");
const number = (page: Page, line: number) =>
  diff(page).locator(`[data-column-number][data-diff-new-line="${line}"]`);
const update = (page: Page, next: Settings) =>
  page.evaluate((settings) => window.__selection!.update(settings), next);
const calls = (page: Page) =>
  page.evaluate(() => ({
    selected: window.__selection!.selected.map((range) => range && [range.start, range.end]),
    added: window.__selection!.added.map((range) => [range.start, range.end]),
  }));

/** The numbers of the lines drawn as selected. */
const marked = (page: Page) =>
  diff(page)
    .locator("[data-column-number][data-selected-line]")
    .evaluateAll((rows) => rows.map((row) => Number(row.getAttribute("data-column-number"))));

test("the reader's selection survives a refresh of the same file only", async ({ page }) => {
  await mountDiff(page, ["select"]);
  await number(page, 3).click();
  await expect.poll(() => marked(page)).toEqual([3]);

  await update(page, {
    lineAnnotations: [{ side: "additions", lineNumber: 5, metadata: { id: "new" } }],
  });
  await expect(page.getByText("A new comment")).toBeVisible();
  await expect.poll(() => marked(page)).toEqual([3]);
  await update(page, { wordWrap: true });
  await expect(diff(page).locator("pre[data-overflow='wrap']")).toBeVisible();
  await expect.poll(() => marked(page)).toEqual([3]);
  // The app heard of the choice once, and never that it was gone.
  expect((await calls(page)).selected).toEqual([[3, 3]]);

  await update(page, { path: "two.ts" });
  await expect(diff(page).locator("[data-diff-path='two.ts']").first()).toBeVisible();
  await expect.poll(() => marked(page)).toEqual([]);
  expect((await calls(page)).selected).toEqual([[3, 3]]);

  // Nor is it back with the first file.
  await update(page, { path: "one.ts" });
  await expect(diff(page).locator("[data-diff-path='one.ts']").first()).toBeVisible();
  await number(page, 6).click();
  await expect.poll(() => marked(page)).toEqual([6]);
  await update(page, { path: "two.ts" });
  await expect(diff(page).locator("[data-diff-path='two.ts']").first()).toBeVisible();
  await update(page, { path: "one.ts" });
  await expect(diff(page).locator("[data-diff-path='one.ts']").first()).toBeVisible();
  await page.getByRole("button", { name: "Select new line 9" }).first().focus();
  await page.keyboard.press("Shift+Enter");
  await expect.poll(() => marked(page)).toEqual([9]);
});

test("an app that passes a selection still decides, and can clear it", async ({ page }) => {
  await mountDiff(page, ["select"]);
  await number(page, 3).click();
  await expect.poll(() => marked(page)).toEqual([3]);
  await update(page, { selectedRange: { start: 7, end: 8, side: "additions" } });
  await expect.poll(() => marked(page)).toEqual([7, 8]);
  // Taking the selection back does not bring up the older one.
  await update(page, { selectedRange: undefined });
  await expect.poll(() => marked(page)).toEqual([]);
});

test("the + button is there after a switch from the split to the unified view", async ({
  page,
}) => {
  await mountDiff(page, ["add"]);
  await update(page, { viewMode: "split" });
  const old = diff(page).locator("[data-deletions] [data-column-number='3']");
  await old.click();
  await expect.poll(() => marked(page)).toContain(3);
  await update(page, { viewMode: "unified" });
  await expect(diff(page).locator("pre[data-diff-type='single']")).toBeVisible();
  await expect.poll(() => marked(page)).toEqual([]);
  await number(page, 8).hover();
  await expect(page.getByRole("button", { name: "Add comment to selected lines" })).toBeVisible();
});

for (const before of [[], [2]]) {
  test(`a refresh during a drag keeps it, with ${before.length} lines selected before`, async ({
    page,
  }) => {
    await mountDiff(page, ["select"]);
    for (const line of before) await number(page, line).click();
    await number(page, 3).hover();
    await page.mouse.down();
    await number(page, 5).hover();
    await update(page, {
      lineAnnotations: [{ side: "additions", lineNumber: 9, metadata: { id: "new" } }],
    });
    await expect(page.getByText("A new comment")).toBeVisible();
    await page.mouse.up();
    await expect.poll(() => marked(page)).toEqual([3, 4, 5]);
    expect((await calls(page)).selected).toEqual([...before.map((line) => [line, line]), [3, 5]]);
  });
}

for (const [change, next] of [
  ["a switch of view", { viewMode: "unified" }],
  ["turning selecting off", { enableLineSelection: false }],
] as const) {
  test(`${change} ends a drag`, async ({ page }) => {
    await mountDiff(page, ["select"]);
    await update(page, { viewMode: "split" });
    const old = (line: number) =>
      diff(page).locator(`[data-deletions] [data-column-number='${line}']`);
    await old(3).hover();
    await page.mouse.down();
    await old(5).hover();
    await expect.poll(() => marked(page)).toContain(5);
    await update(page, next);
    await expect.poll(() => marked(page)).toEqual([]);
    await page.mouse.up();
    await expect.poll(() => marked(page)).toEqual([]);
    expect((await calls(page)).selected.filter((range) => range !== null)).toEqual([]);
  });
}

test("the app hears when a switch of view or of selecting drops the selection", async ({
  page,
}) => {
  await mountDiff(page, ["select"]);
  await number(page, 3).click();
  await expect.poll(() => marked(page)).toEqual([3]);
  await update(page, { viewMode: "split" });
  await expect(diff(page).locator("pre[data-diff-type='split']")).toBeVisible();
  await expect.poll(async () => (await calls(page)).selected).toEqual([[3, 3], null]);

  await number(page, 4).last().click();
  await expect.poll(() => marked(page)).toContain(4);
  await update(page, { enableLineSelection: false });
  await expect.poll(() => marked(page)).toEqual([]);
  expect((await calls(page)).selected).toEqual([[3, 3], null, [4, 4], null]);
});

for (const callbacks of [["add"], ["select", "add"]] as const) {
  test(`the + button works from the keyboard with ${callbacks.join(" and ")} callbacks`, async ({
    page,
  }) => {
    await mountDiff(page, [...callbacks]);
    const line = (n: number) => page.getByRole("button", { name: `Select new line ${n}` });
    await line(3).first().focus();
    await page.keyboard.press("Enter");
    await expect.poll(() => marked(page)).toEqual([3]);
    await line(5).first().focus();
    await page.keyboard.press("Shift+Enter");
    await expect.poll(() => marked(page)).toEqual([3, 4, 5]);

    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Add comment to selected lines" })).toBeFocused();
    await page.keyboard.press("Enter");
    expect((await calls(page)).added).toEqual([[3, 5]]);
  });
}

for (const viewMode of ["unified", "split"] as const) {
  test(`an added and a removed line say so in the ${viewMode} view`, async ({ page }) => {
    await mountDiff(page, []);
    await update(page, { viewMode });
    await expect(diff(page).locator(`pre[data-diff-type]`)).toHaveAttribute(
      "data-diff-type",
      viewMode === "split" ? "split" : "single",
    );
    await expect(diff(page).getByRole("insertion")).toHaveText("const after = 0;");
    await expect(diff(page).getByRole("deletion")).toHaveText("const before = 0;");
  });
}

test.describe("touch", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 600 } });

  test("a swipe over the line numbers scrolls, and a tap selects", async ({ page }) => {
    await mountDiff(page, ["select"]);
    await number(page, 2).tap();
    await expect.poll(() => marked(page)).toEqual([2]);

    const start = (await number(page, 20).boundingBox())!;
    const x = start.x + start.width / 2;
    const y = start.y + start.height / 2;
    const client = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", at?: number) =>
      client.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: at === undefined ? [] : [{ x, y: at }],
      });
    const swipe = async () => {
      await touch("touchStart", y);
      for (let step = 1; step <= 10; step++) await touch("touchMove", y - step * 20);
      await touch("touchEnd");
      // Past the redraws that follow the touch.
      await page.evaluate(
        () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
      );
    };
    await swipe();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
    await expect.poll(() => marked(page)).toEqual([2]);
    expect((await calls(page)).selected).toEqual([[2, 2]]);

    // The app's own ranges stay marked as well.
    await update(page, { selectedRanges: [{ start: 40, end: 41, side: "additions" }] });
    await expect.poll(() => marked(page)).toEqual([2, 40, 41]);
    await page.evaluate(() => window.scrollTo(0, 0));
    await swipe();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
    await expect.poll(() => marked(page)).toEqual([2, 40, 41]);
  });
});

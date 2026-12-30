import { expect, test, type Page } from "@playwright/test";
import { gotoPage } from "./helpers.js";

// The row of the inline composer (`transientLineAnnotation`) in a diff whose
// longest line is far wider than the pane.

declare global {
  interface Window {
    __comments?: import("./fixtures/mount-commented-diff.js").CommentedDiff;
  }
}

const WIDTH = 700;
const patch = [
  "--- a/a.txt",
  "+++ b/a.txt",
  "@@ -1,6 +1,7 @@",
  " one",
  " two",
  "-three",
  `+${"x".repeat(300)}`,
  "+extra",
  " four",
  " five",
  " six",
  "",
].join("\n");

const comment = (id: string, side: "additions" | "deletions" = "additions") => ({
  side,
  lineNumber: 2,
  metadata: { id },
});

async function mountDiff(page: Page, props: object): Promise<void> {
  await gotoPage(page, "pierre-file-diff");
  await page.evaluate(
    async ({ props, patch, width }) => {
      const { mountCommentedDiff } =
        await import("/tests/browser/fixtures/mount-commented-diff.ts");
      window.__comments = mountCommentedDiff(
        { file: { path: "a.txt", patch }, workerPool: null, ...props },
        width,
      );
    },
    { props, patch, width: WIDTH },
  );
  await expect(page.locator("diffs-container [data-line]").first()).toBeVisible();
}

const openComposer = (page: Page) =>
  page.evaluate(
    (annotation) => window.__comments!.update({ transientLineAnnotation: annotation }),
    comment("composer"),
  );

/** How far the composer's Save button reaches into the pane. */
const saveEnd = (page: Page) =>
  page.getByRole("button", { name: "Save composer" }).evaluate((button) => {
    const pane = button.closest("diffs-container")!.getBoundingClientRect();
    return button.getBoundingClientRect().right - pane.left;
  });

/** The height of the unchanged line "five" in each column. */
const fives = (page: Page) =>
  page
    .locator("diffs-container [data-content] [data-line]")
    .filter({ hasText: /^five$/ })
    .evaluateAll((lines) => lines.map((line) => Math.round(line.getBoundingClientRect().top)));

for (const viewMode of ["unified", "split"] as const) {
  test(`the composer fits the pane in ${viewMode} view`, async ({ page }) => {
    await mountDiff(page, { viewMode });
    await openComposer(page);
    await expect.poll(() => saveEnd(page)).toBeLessThanOrEqual(WIDTH);
  });
}

test("the composer keeps the split columns level as it grows and closes", async ({ page }) => {
  await mountDiff(page, { viewMode: "split" });
  const before = await fives(page);
  await openComposer(page);
  const level = async () => {
    const [left, right] = await fives(page);
    return left! > before[0]! && left === right;
  };
  await expect.poll(level).toBe(true);

  const field = page.getByRole("textbox", { name: "composer" });
  await field.evaluate((el) => (el.style.height = "150px"));
  await expect.poll(async () => (await fives(page))[1]! - before[1]!).toBeGreaterThan(149);
  await expect.poll(level).toBe(true);

  await page.evaluate(() => window.__comments!.update({ transientLineAnnotation: null }));
  await expect.poll(() => fives(page)).toEqual(before);
});

// The other side shows one filler across from all the added or removed lines.
for (const wordWrap of [false, true]) {
  for (const side of ["additions", "deletions"] as const) {
    test(`a composer among several ${side} keeps the columns level${wordWrap ? " with wrapped lines" : ""}`, async ({
      page,
    }) => {
      const mark = side === "additions" ? "+" : "-";
      const changed = ["A", "B", "C", "D"].map((text) => `${mark}${text}`);
      const counts = side === "additions" ? "-1,4 +1,8" : "-1,8 +1,4";
      const lines = ["--- a/a.txt", "+++ b/a.txt", `@@ ${counts} @@`, " one", " two", ...changed];
      await mountDiff(page, {
        viewMode: "split",
        wordWrap,
        file: { path: "a.txt", patch: [...lines, " five", " six", ""].join("\n") },
      });
      const before = await fives(page);
      expect(before[0]).toBe(before[1]);

      for (const lineNumber of [3, 4, 5, 6, 7]) {
        await page.evaluate(
          (annotation) => {
            window.__comments!.update({ transientLineAnnotation: annotation });
          },
          { side, lineNumber, metadata: { id: `line ${lineNumber}` } },
        );
        await expect(page.getByRole("textbox", { name: `line ${lineNumber}` })).toBeVisible();
        // Below the composer for each added line, above it for "five" itself.
        await expect
          .poll(async () => {
            const [left, right] = await fives(page);
            return left === right && left! > before[0]! === lineNumber < 7;
          }, `line ${lineNumber}`)
          .toBe(true);
      }

      await page.evaluate(() => window.__comments!.update({ transientLineAnnotation: null }));
      await expect.poll(() => fives(page)).toEqual(before);
    });
  }
}

test("a composer across from a saved comment keeps the columns level", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await mountDiff(page, { viewMode: "split", lineAnnotations: [comment("saved", "deletions")] });
  await openComposer(page);
  await expect(page.getByRole("textbox", { name: "composer" })).toBeVisible();
  await expect
    .poll(async () => {
      const [left, right] = await fives(page);
      return left === right;
    })
    .toBe(true);
  expect(await saveEnd(page)).toBeLessThanOrEqual(WIDTH);
  expect(errors).toEqual([]);
});

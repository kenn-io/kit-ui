import { expect, test, type Page } from "@playwright/test";
import { gotoPage } from "./helpers.js";

/** The text and name of the element with focus inside the diff. */
const focused = (page: Page) =>
  page.evaluate(() => {
    const active = document.querySelector("diffs-container")?.shadowRoot?.activeElement;
    return active ? (active.getAttribute("aria-label") ?? active.textContent.trim()) : null;
  });

async function mountGaps(page: Page): Promise<void> {
  await gotoPage(page, "pierre-file-diff");
  await page.evaluate(async () => {
    const { mount } = await import("/node_modules/.vite/deps/svelte.js");
    const { default: Fixture } =
      await import("/tests/browser/fixtures/PierreFileDiffContextFixture.svelte");
    document.body.replaceChildren();
    mount(Fixture, { target: document.body });
  });
  await expect(page.locator("diffs-container [data-expand-button]").first()).toBeVisible();
}

for (const key of ["Enter", "Space"]) {
  test(`${key} shows hidden lines and moves focus to the number of the first`, async ({ page }) => {
    await mountGaps(page);
    const diff = page.locator("diffs-container");
    await page.getByRole("button", { name: "Toggle loader" }).focus();
    await page.keyboard.press("Tab");
    await expect.poll(() => focused(page)).toBe("Show more lines before the change below");
    await expect(diff).not.toContainText("// commit-a-line-1");

    await page.keyboard.press(key);
    await expect(diff).toContainText("// commit-a-line-1");
    await expect.poll(() => focused(page)).toBe("1");

    await page.keyboard.press("Tab");
    await expect.poll(() => focused(page)).toBe("Show unmodified lines");
    await expect(diff).not.toContainText("gap-line-7");
    await page.keyboard.press(key);
    await expect(diff).toContainText("gap-line-7");
    await expect.poll(() => focused(page)).toBe("7");
  });
}

test("a long gap keeps focus on the button that shows more of it", async ({ page }) => {
  await gotoPage(page, "pierre-file-diff");
  await page.evaluate(async () => {
    const { mount } = await import("/node_modules/.vite/deps/svelte.js");
    const { default: PierreFileDiff } = await import("/src/lib/components/PierreFileDiff.svelte");
    const lines = (last: string) =>
      [...Array.from({ length: 500 }, (_, i) => `line ${i + 1}`), last, ""].join("\n");
    document.body.replaceChildren();
    mount(PierreFileDiff, {
      target: document.body,
      props: {
        file: {
          path: "long.txt",
          patch: ["@@ -500,2 +500,2 @@", " line 500", "-old", "+new", ""].join("\n"),
        },
        disableSyntaxHighlighting: true,
        expandLabel: (direction) => `Mehr Zeilen (${direction})`,
        loadFileContext: async () => ({ oldText: lines("old"), newText: lines("new") }),
      },
    });
  });
  const shown = page.locator("diffs-container [data-line-type='context-expanded'][data-line]");
  await page.locator("diffs-container [data-expand-button]:visible").first().focus();
  await page.keyboard.press("Enter");
  await expect(shown.first()).toBeVisible();
  const first = await shown.count();
  await expect.poll(() => focused(page)).toBe("Mehr Zeilen (down)");
  await page.keyboard.press("Enter");
  await expect.poll(() => shown.count()).toBeGreaterThan(first);
  await expect.poll(() => focused(page)).toBe("Mehr Zeilen (down)");
});

test("focus lands on the line number when lines can be selected, and stays there", async ({
  page,
}) => {
  await gotoPage(page, "pierre-file-diff");
  const diff = page.locator("diffs-container").first();
  await diff.locator("[data-expand-button]:visible").first().focus();
  await page.keyboard.press("Enter");
  await expect(diff).toContainText("export interface Task");
  await expect.poll(() => focused(page)).toBe("Select new line 1");
  // Highlighted lines replace the plain ones.
  await expect(diff.locator("[data-line][data-diff-new-line='1'] span").first()).toBeVisible();
  await expect.poll(() => focused(page)).toBe("Select new line 1");
});

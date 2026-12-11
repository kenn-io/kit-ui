import { expect, test } from "@playwright/test";
import { gotoPage, setTheme } from "./helpers.js";

test.describe("pierre-dom helpers", () => {
  test("identifies rendered code columns and sides", async ({ page }) => {
    await gotoPage(page, "pierre-file-diff");
    const result = await page.evaluate(async () => {
      const { renderedCodeColumns, renderedCodeSide } =
        await import("/src/lib/utils/pierre-dom.ts");

      const explicitPre = document.createElement("pre");
      const left = document.createElement("code");
      left.setAttribute("data-deletions", "");
      const right = document.createElement("code");
      right.setAttribute("data-additions", "");
      const sep = document.createElement("div");
      explicitPre.append(left, sep, right);

      const positionalPre = document.createElement("pre");
      const first = document.createElement("code");
      const second = document.createElement("code");
      positionalPre.append(first, second);

      return {
        columnCount: renderedCodeColumns(explicitPre).length,
        explicitLeft: renderedCodeSide(left),
        explicitRight: renderedCodeSide(right),
        positionalFirst: renderedCodeSide(first),
        positionalSecond: renderedCodeSide(second),
      };
    });

    expect(result).toEqual({
      columnCount: 2,
      explicitLeft: "deletions",
      explicitRight: "additions",
      positionalFirst: "deletions",
      positionalSecond: "additions",
    });
  });
});

test.describe("PierreFileDiff component", () => {
  test.beforeEach(async ({ page }) => gotoPage(page, "pierre-file-diff"));

  test("renders unified and split code diffs, expands context on demand, and supports keyboard line selection", async ({
    page,
  }) => {
    const demo = page.getByTestId("pierre-file-diff-demo");
    const container = demo.locator("diffs-container");

    // Wait for Pierre shadow DOM to render the unified diff with line target attributes.
    const unifiedPre = container.locator('pre[data-diff][data-diff-type="single"]');
    await expect(unifiedPre).toBeVisible();
    await expect(
      container.locator('[data-diff-path="src/scheduler.ts"][data-diff-new-line="10"]').first(),
    ).toBeVisible();

    // Keyboard line selection updates the active range and reports selection state.
    const lineTarget = container
      .locator('[data-column-number][data-diff-new-line="10"] [data-kit-diff-line-number]')
      .first();
    await lineTarget.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByText("Lines 10–10")).toBeVisible();
    await expect(
      container.locator('[data-kit-diff-active-range-line][data-diff-new-line="10"]').first(),
    ).toBeVisible();

    // Clicking an expand separator fetches full context and renders expanded lines.
    const expandButton = container.locator("[data-expand-button]").first();
    await expect(expandButton).toBeVisible();
    await expandButton.click();
    await expect(container.locator('[data-line-type="context-expanded"]').first()).toBeVisible();
    await expect(container).toContainText("export interface Task");

    // Switching to split view renders two side-by-side code columns.
    await page.getByRole("radio", { name: "Split" }).click();
    const splitPre = container.locator('pre[data-diff][data-diff-type="split"]');
    await expect(splitPre).toBeVisible();
    expect(await container.locator("pre[data-diff] > code").count()).toBe(2);

    // Theme switching updates Pierre's rendered surface background color.
    await setTheme(page, { dark: false });
    const lightBg = await splitPre.evaluate((el) => getComputedStyle(el).backgroundColor);
    await setTheme(page, { dark: true });
    const darkBg = await splitPre.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(lightBg).not.toBe(darkBg);
  });
});

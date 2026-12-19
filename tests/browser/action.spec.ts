import { expect, test } from "@playwright/test";
import { gotoPage } from "./helpers.js";

test.describe("Action and ActionBar", () => {
  test("Action renders text buttons and accessible symbolic icon buttons", async ({ page }) => {
    await gotoPage(page, "action");

    const addRule = page.getByRole("button", { name: "Add rule" });
    await expect(addRule).toBeVisible();
    await expect(addRule).toHaveClass(/kit-button/);
    await addRule.click();
    await expect(page.getByTestId("action-last-clicked")).toContainText("Add rule");

    const removeItem = page.getByRole("button", { name: "Remove item" });
    await expect(removeItem).toBeVisible();
    await expect(removeItem).toHaveClass(/kit-icon-button/);
    await expect(removeItem).toHaveAttribute("title", "Remove item");
    await removeItem.click();
    await expect(page.getByTestId("action-last-clicked")).toContainText("Remove item");
  });

  test("ActionBar separates status from end-aligned controls and wraps without overflow", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 960, height: 800 });
    await gotoPage(page, "action");

    const endBar = page.getByTestId("actionbar-end");
    const statusBox = await endBar.getByText("Saved 2m ago").boundingBox();
    const saveBox = await endBar.getByRole("button", { name: "Save" }).boundingBox();
    expect(statusBox).not.toBeNull();
    expect(saveBox).not.toBeNull();
    expect(saveBox!.x).toBeGreaterThan(statusBox!.x + statusBox!.width + 20);

    const betweenBar = page.getByTestId("actionbar-between");
    const resetBox = await betweenBar.getByRole("button", { name: "Reset" }).boundingBox();
    const applyBox = await betweenBar.getByRole("button", { name: "Apply" }).boundingBox();
    expect(resetBox).not.toBeNull();
    expect(applyBox).not.toBeNull();
    expect(applyBox!.x).toBeGreaterThan(resetBox!.x + resetBox!.width + 20);

    await page.setViewportSize({ width: 320, height: 800 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

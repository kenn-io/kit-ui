import { expect, test } from "@playwright/test";
import { gotoPage } from "./helpers.js";

test.describe("ListEditor and SettingsRow", () => {
  test("ListEditor adds rows, removes rows, and restores focus cleanly", async ({ page }) => {
    await gotoPage(page, "list-editor");

    const demo = page.getByTestId("list-editor-demo");
    await expect(demo.getByRole("textbox")).toHaveCount(2);

    await demo.getByRole("button", { name: "Add argument" }).click();
    await expect(demo.getByRole("textbox")).toHaveCount(3);
    await expect(demo.getByRole("textbox", { name: "Argument 3" })).toBeFocused();

    // Remove the third row -> focus restores to Argument 2
    await demo.getByRole("button", { name: "Remove argument 3" }).click();
    await expect(demo.getByRole("textbox")).toHaveCount(2);
    await expect(demo.getByRole("textbox", { name: "Argument 2" })).toBeFocused();

    // Remove remaining rows -> focus falls back to Add argument
    await demo.getByRole("button", { name: "Remove argument 2" }).click();
    await demo.getByRole("button", { name: "Remove argument 1" }).click();
    await expect(demo.getByRole("textbox")).toHaveCount(0);
    await expect(demo.getByRole("button", { name: "Add argument" })).toBeFocused();
  });

  test("SettingsRow associates label with input and stacks below 640px", async ({ page }) => {
    await page.setViewportSize({ width: 960, height: 800 });
    await gotoPage(page, "settings-row");

    const demo = page.getByTestId("settings-row-demo");
    const label = demo.locator('label[for="demo-branch-prefix"]');
    const input = demo.getByRole("textbox", { name: "Branch prefix" });
    await expect(label).toBeVisible();
    await label.click();
    await expect(input).toBeFocused();

    const wideLabelBox = await label.boundingBox();
    const wideInputBox = await input.boundingBox();
    expect(wideLabelBox).not.toBeNull();
    expect(wideInputBox).not.toBeNull();
    expect(wideInputBox!.x).toBeGreaterThan(wideLabelBox!.x + wideLabelBox!.width);

    await page.setViewportSize({ width: 480, height: 800 });
    const narrowLabelBox = await label.boundingBox();
    const narrowInputBox = await input.boundingBox();
    expect(narrowLabelBox).not.toBeNull();
    expect(narrowInputBox).not.toBeNull();
    expect(narrowInputBox!.y).toBeGreaterThan(narrowLabelBox!.y);
  });
});

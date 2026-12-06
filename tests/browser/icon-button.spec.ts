import { expect, test } from "@playwright/test";
import { gotoPage } from "./helpers.js";

test("aria-disabled buttons stay focusable and suppress activation", async ({ page }) => {
  await gotoPage(page, "icon-button");

  const action = page.getByRole("button", { name: "Unavailable action" });
  await expect.soft(action).toHaveAttribute("aria-disabled", "true");
  await action.focus();
  await expect(action).toBeFocused();
  await action.press("Enter");
  await expect(page.getByTestId("activation-count")).toHaveText("0");
});

test("outlined row actions retain their edge when the menu opens", async ({ page }) => {
  await gotoPage(page, "icon-button");
  const start = page.getByRole("button", { name: "Start", exact: true });
  const menu = page.getByRole("button", { name: "App actions" });
  const box = await start.boundingBox();
  expect([box!.width, box!.height]).toEqual([28, 28]);
  const shadow = await menu.evaluate((element) => getComputedStyle(element).boxShadow);
  expect(shadow).toContain("1px inset");
  await menu.click();
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  expect(await menu.evaluate((element) => getComputedStyle(element).boxShadow)).toContain(shadow);
});

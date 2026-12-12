import { expect, test, type Page } from "@playwright/test";
import { gotoPage, reloadPage } from "./helpers.js";

const shown = (page: Page) => page.getByTestId("saved-settings-shown");
const pick = (page: Page, size: string) =>
  page.getByRole("radiogroup", { name: "Size" }).getByRole("radio", { name: size }).click();

test("the choice survives a reload", async ({ page }) => {
  await gotoPage(page, "saved-settings");
  await expect(shown(page)).toHaveText("medium");
  await pick(page, "Large");
  await expect(shown(page)).toHaveText("large");
  await reloadPage(page);
  await expect(shown(page)).toHaveText("large");
});

test("a wrong stored value shows the default without an error", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await gotoPage(page, "saved-settings");
  await pick(page, "Small");
  await page.getByRole("button", { name: "Store a wrong value" }).click();
  await expect(page.getByTestId("saved-settings-stored")).toHaveText('"huge"');
  await reloadPage(page);
  await expect(shown(page)).toHaveText("medium");
  expect(errors).toEqual([]);
});

test("blocked storage keeps the choice for the visit", async ({ page }) => {
  await page.addInitScript(() => {
    const blocked = () => {
      throw new DOMException("blocked", "SecurityError");
    };
    Object.defineProperty(window, "localStorage", { get: blocked });
  });
  await gotoPage(page, "saved-settings");
  await expect(shown(page)).toHaveText("medium");
  await pick(page, "Small");
  await expect(shown(page)).toHaveText("small");
});

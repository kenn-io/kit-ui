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
  for (const action of [start, menu]) {
    const box = await action.boundingBox();
    expect([box!.width, box!.height]).toEqual([28, 28]);
    await expect(action).toHaveCSS("border-style", "solid");
    await expect(action).toHaveCSS("border-width", "1px");
  }
  await expect(start).toHaveCSS("border-radius", "50%");
  expect(await menu.evaluate((element) => getComputedStyle(element).borderRadius)).not.toBe("50%");
  const row = page.locator(".row-actions");
  expect(
    await row
      .locator("button, input")
      .evaluateAll((elements) => elements.map((el) => el.getAttribute("aria-label"))),
  ).toEqual(["Start", "App actions", "Enable app"]);
  await menu.evaluate((element: HTMLElement) =>
    element.style.setProperty("--shadow-sunken", "none"),
  );
  await expect(menu).toHaveCSS("border-style", "solid");
  await expect(menu).toHaveCSS("border-width", "1px");
  await menu.click();
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await expect(menu).toHaveCSS("border-width", "1px");
  await expect(menu).toHaveCSS("box-shadow", "none");
});

test("outlined row actions keep a visible border in forced colors", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await gotoPage(page, "icon-button");
  const start = page.getByRole("button", { name: "Start", exact: true });
  await expect(start).toHaveCSS("border-style", "solid");
  await expect(start).toHaveCSS("border-width", "1px");
  const colors = await start.evaluate((element) => {
    const style = getComputedStyle(element);
    return [style.borderColor, style.backgroundColor];
  });
  expect(colors[0]).not.toBe(colors[1]);
});

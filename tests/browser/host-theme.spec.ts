import { expect, test, type Page } from "@playwright/test";
import { gotoPage } from "./helpers.js";

// An embedding host picks a named theme by defining
// globalThis.__KIT_UI_HOST_THEME__ before the app runs. The theme store
// applies it only while the app has no named theme of its own.

async function hostTheme(page: Page, name: string): Promise<void> {
  await page.addInitScript((value) => {
    (globalThis as { __KIT_UI_HOST_THEME__?: string }).__KIT_UI_HOST_THEME__ = value;
  }, name);
}

const root = (page: Page) => page.locator("html");

test("without a host theme the default pair stays unthemed", async ({ page }) => {
  await gotoPage(page, "chip");
  await expect(root(page)).not.toHaveAttribute("data-kit-theme");
});

test("the host theme applies and survives mode changes", async ({ page }) => {
  await hostTheme(page, "quiet");
  await gotoPage(page, "chip");
  await expect(root(page)).toHaveAttribute("data-kit-theme", "quiet");

  // Changing the mode reapplies the root classes; the host theme stays.
  await page.getByRole("radio", { name: "Dark" }).click();
  await expect(root(page)).toHaveClass(/\bdark\b/);
  await expect(root(page)).toHaveAttribute("data-kit-theme", "quiet");
  await page.getByRole("radio", { name: "Light" }).click();
  await expect(root(page)).not.toHaveClass(/\bdark\b/);
  await expect(root(page)).toHaveAttribute("data-kit-theme", "quiet");
});

test("the app's own theme wins over the host theme until it clears it", async ({ page }) => {
  await hostTheme(page, "quiet");
  await gotoPage(page, "chip");

  await page.evaluate(() => localStorage.setItem("kit-ui-theme-name", "gallery"));
  await page.reload();
  await expect(root(page)).toHaveAttribute("data-kit-theme", "gallery");

  await page.evaluate(() => localStorage.removeItem("kit-ui-theme-name"));
  await page.reload();
  await expect(root(page)).toHaveAttribute("data-kit-theme", "quiet");
});

test("a blank host theme is ignored", async ({ page }) => {
  await page.addInitScript(() => {
    (globalThis as { __KIT_UI_HOST_THEME__?: unknown }).__KIT_UI_HOST_THEME__ = "";
  });
  await gotoPage(page, "chip");
  await expect(root(page)).not.toHaveAttribute("data-kit-theme");
});

import { expect, test, type Page } from "@playwright/test";
import { gotoPage, resolvedStyle, useTheme } from "./helpers.js";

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

test("a persisted unknown theme keeps the default dark chrome", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("kit-ui-theme", "dark");
    localStorage.setItem("kit-ui-theme-name", "retired-theme");
  });
  await page.goto("/?app-sidebar-frame=reports/overview");
  await page.locator(".frame__main").waitFor();

  await expect(root(page)).toHaveAttribute("data-kit-theme", "retired-theme");
  await expect(page.locator(".kit-app-sidebar")).toHaveCSS("background-color", "rgb(12, 13, 16)");
  await expect(page.getByRole("link", { name: "Reports", exact: true })).toHaveCSS(
    "background-color",
    "rgb(29, 31, 40)",
  );

  await page.goto("/#table");
  await page.locator(".content__heading").waitFor();
  await expect(root(page)).toHaveAttribute("data-kit-theme", "retired-theme");
  await expect(page.locator(".content__body .kit-th").first()).toHaveCSS(
    "background-color",
    "rgb(24, 26, 32)",
  );

  await useTheme(page, "control-room");
  await expect(root(page)).toHaveAttribute("data-kit-theme", "control-room");
  expect(await resolvedStyle(page, "background-color", "var(--bg-primary)")).toBe(
    "rgb(10, 15, 22)",
  );
  await expect(page.locator(".content__body .kit-th").first()).toHaveCSS(
    "background-color",
    await resolvedStyle(page, "background-color", "var(--bg-inset)"),
  );
});

test("a blank host theme is ignored", async ({ page }) => {
  await page.addInitScript(() => {
    (globalThis as { __KIT_UI_HOST_THEME__?: unknown }).__KIT_UI_HOST_THEME__ = "";
  });
  await gotoPage(page, "chip");
  await expect(root(page)).not.toHaveAttribute("data-kit-theme");
});

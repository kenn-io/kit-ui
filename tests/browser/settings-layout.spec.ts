import { expect, test } from "@playwright/test";
import { gotoPage, resolvedStyle, setTheme, useTheme } from "./helpers";

test("the current settings category reads in primary ink, not the accent", async ({ page }) => {
  await gotoPage(page, "settings-layout");
  const current = page.locator('.kit-settings__nav-item[aria-current="true"]').first();
  await expect(current).toBeVisible();

  for (const dark of [false, true]) {
    await setTheme(page, { dark });
    // The theme switch starts color transitions; read the settled styles.
    await page.evaluate(() => {
      for (const a of document.getAnimations()) if (a instanceof CSSTransition) a.finish();
    });
    const primary = await resolvedStyle(page, "color", "var(--text-primary)");
    const accent = await resolvedStyle(page, "color", "var(--accent-blue)");
    await expect(current).toHaveCSS("color", primary);
    await current.hover();
    await expect(current).toHaveCSS("color", primary);
    expect(primary).not.toBe(accent);
  }
});

test("the current settings category keeps each theme's list fill", async ({ page }) => {
  await gotoPage(page, "settings-layout");
  const current = page.locator('.kit-settings__nav-item[aria-current="true"]').first();
  await expect(current).toBeVisible();

  for (const [theme, dark, fill] of [
    [null, false, "var(--bg-inset)"],
    ["slate", true, "var(--bg-surface-hover)"],
    [null, true, "var(--selected-list-bg)"],
    ["quiet", true, "var(--bg-surface-hover)"],
    ["default", true, "var(--selected-list-bg)"],
  ] as const) {
    const label = `${theme ?? "default"} ${dark ? "dark" : "light"}`;
    await useTheme(page, theme);
    await setTheme(page, { dark });
    await page.evaluate(() => {
      for (const a of document.getAnimations()) if (a instanceof CSSTransition) a.finish();
    });
    const expected = await resolvedStyle(page, "background-color", fill);
    await expect(current, label).toHaveCSS("background-color", expected);
    await current.hover();
    await expect(current, label).toHaveCSS("background-color", expected);
    await page.mouse.move(0, 0);
  }
});

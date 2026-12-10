import { expect, test, type Locator, type Page } from "@playwright/test";
import { gotoPage, reloadPage, resolvedStyle } from "./helpers.js";

const root = (page: Page) => page.locator("html");
const picker = (page: Page) => page.getByRole("radiogroup", { name: "Theme", exact: true });
const card = (group: Locator, label: string) =>
  group.locator("label").filter({ has: group.page().getByRole("radio", { name: label }) });

test("choosing a theme applies it, and the choice survives a reload", async ({ page }) => {
  await gotoPage(page, "theme-picker");
  await expect(picker(page).getByRole("radio", { name: "Default" })).toBeChecked();

  await picker(page).getByRole("radio", { name: "Manila" }).check();
  await expect(root(page)).toHaveAttribute("data-kit-theme", "manila");

  await reloadPage(page);
  await expect(root(page)).toHaveAttribute("data-kit-theme", "manila");
  await expect(picker(page).getByRole("radio", { name: "Manila" })).toBeChecked();

  await picker(page).getByRole("radio", { name: "Default" }).check();
  await expect(root(page)).not.toHaveAttribute("data-kit-theme");
});

// A card's preview comes from the theme's metadata, the page's colors from
// its stylesheet. The two must agree, in whichever mode the page is in.
for (const label of ["Default", "Quiet", "Slate", "Manila", "Evergreen"]) {
  for (const mode of ["Light", "Dark"]) {
    test(`the ${label} card previews the colors the theme applies (${mode})`, async ({ page }) => {
      await gotoPage(page, "theme-picker");
      await page.getByRole("radio", { name: mode, exact: true }).click();
      await picker(page).getByRole("radio", { name: label }).check();

      const chosen = card(picker(page), label);
      const background = (locator: Locator) =>
        locator.evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(await background(chosen.locator(".kit-theme-picker__swatch")), "canvas").toBe(
        await resolvedStyle(page, "background-color", "var(--bg-primary)"),
      );
      expect(await background(chosen.locator(".kit-theme-picker__sheet")), "surface").toBe(
        await resolvedStyle(page, "background-color", "var(--bg-surface)"),
      );
      expect(await background(chosen.locator(".kit-theme-picker__accent")), "accent").toBe(
        await resolvedStyle(page, "background-color", "var(--accent-blue)"),
      );
      expect(
        await chosen.locator(".kit-theme-picker__ink").evaluate((el) => getComputedStyle(el).color),
        "ink",
      ).toBe(await resolvedStyle(page, "color", "var(--text-primary)"));
    });
  }
}

test("a picker given a value reports the choice and leaves the page's theme alone", async ({
  page,
}) => {
  await gotoPage(page, "theme-picker");
  const owned = page.getByRole("radiogroup", { name: "Host theme" });
  await expect(owned.getByRole("radio", { name: "Slate" })).toBeChecked();

  await owned.getByRole("radio", { name: "Evergreen" }).check();
  await expect(page.getByTestId("owned-choice")).toHaveText("evergreen");
  await expect(root(page)).not.toHaveAttribute("data-kit-theme");

  // Nothing was written to the theme store, so a reload starts unthemed.
  await reloadPage(page);
  await expect(picker(page).getByRole("radio", { name: "Default" })).toBeChecked();
  await expect(root(page)).not.toHaveAttribute("data-kit-theme");
});

// The browser moves the checked radio on a click whether or not the owner
// accepts the choice, so the picker has to move it back.
test("a picker whose owner keeps its value stays on that value", async ({ page }) => {
  await gotoPage(page, "theme-picker");
  const owned = page.getByRole("radiogroup", { name: "Host theme" });
  await page.getByRole("switch", { name: "Host declines requests" }).click();

  await owned.getByRole("radio", { name: "Evergreen" }).click();
  await expect(page.getByTestId("owned-request")).toHaveText("evergreen");
  await expect(owned.getByRole("radio", { name: "Slate" })).toBeChecked();
  await expect(owned.getByRole("radio", { name: "Evergreen" })).not.toBeChecked();

  // Arrow keys move the choice from the focused card the same way.
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByTestId("owned-request")).toHaveText("manila");
  await expect(owned.getByRole("radio", { name: "Slate" })).toBeChecked();
  await expect(owned.getByRole("radio", { name: "Manila" })).not.toBeChecked();
});

test("forced colors keep the chosen theme distinct", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await gotoPage(page, "theme-picker");
  await picker(page).getByRole("radio", { name: "Quiet" }).check();
  const chosen = card(picker(page), "Quiet");
  const other = card(picker(page), "Default");
  const selected = await resolvedStyle(page, "background-color", "Highlight");
  await expect(chosen).toHaveCSS("background-color", selected);
  await expect(chosen.locator(".kit-theme-picker__label")).toHaveCSS(
    "color",
    await resolvedStyle(page, "color", "HighlightText"),
  );
  expect(await other.evaluate((element) => getComputedStyle(element).backgroundColor)).not.toBe(
    selected,
  );
});

test("selected card fill uses the default and host colors", async ({ page }) => {
  await gotoPage(page, "theme-picker");
  const normal = card(picker(page), "Default");
  const owned = card(page.getByRole("radiogroup", { name: "Host theme" }), "Slate");
  await page.getByRole("radio", { name: "Light", exact: true }).click();
  await expect(normal).toHaveCSS(
    "background-color",
    await resolvedStyle(
      page,
      "background-color",
      "color-mix(in srgb, var(--accent-blue) 8%, var(--bg-surface))",
    ),
  );
  await page.getByRole("radio", { name: "Dark", exact: true }).click();
  await expect(owned).toHaveCSS(
    "background-color",
    await resolvedStyle(
      page,
      "background-color",
      "color-mix(in srgb, var(--accent-blue) 16%, var(--bg-surface))",
    ),
  );
  const sheetBorder = await owned
    .locator(".kit-theme-picker__sheet")
    .evaluate((element) => getComputedStyle(element).borderTopColor);
  await expect(owned.locator(".kit-theme-picker__swatch")).toHaveCSS(
    "border-top-color",
    sheetBorder,
  );
});

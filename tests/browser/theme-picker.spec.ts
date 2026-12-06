import { expect, test, type Locator, type Page } from "@playwright/test";
import { gotoPage, resolvedStyle } from "./helpers.js";

const root = (page: Page) => page.locator("html");
const picker = (page: Page) => page.getByRole("radiogroup", { name: "Theme", exact: true });
const card = (group: Locator, label: string) =>
  group.locator("label").filter({ has: group.page().getByRole("radio", { name: label }) });

test("choosing a theme applies it, and the choice survives a reload", async ({ page }) => {
  await gotoPage(page, "theme-picker");
  await expect(picker(page).getByRole("radio", { name: "Default" })).toBeChecked();

  await picker(page).getByRole("radio", { name: "Manila" }).check();
  await expect(root(page)).toHaveAttribute("data-kit-theme", "manila");

  await page.reload();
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
  await page.reload();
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

test("keyboard selection keeps cards aligned", async ({ page }) => {
  await gotoPage(page, "theme-picker");
  const first = picker(page).getByRole("radio", { name: "Default" });
  const next = picker(page).getByRole("radio", { name: "Quiet" });
  const chosen = card(picker(page), "Quiet");
  const before = await chosen.boundingBox();
  const unselectedBorder = await chosen.evaluate(
    (element) => getComputedStyle(element).borderColor,
  );
  await first.focus();
  await page.keyboard.press("ArrowRight");
  await expect(next).toBeChecked();
  const after = await chosen.boundingBox();
  await expect(chosen).not.toHaveCSS("border-color", unselectedBorder);
  await expect(chosen).not.toHaveCSS("box-shadow", "none");
  expect(after).toEqual(before);
  const left = await card(picker(page), "Default").boundingBox();
  expect(after!.x - left!.x - left!.width).toBe(8);
});

test("forced colors keep the chosen theme distinct after focus leaves", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await gotoPage(page, "theme-picker");
  const first = picker(page).getByRole("radio", { name: "Default" });
  const next = picker(page).getByRole("radio", { name: "Quiet" });
  await first.focus();
  await page.keyboard.press("ArrowRight");
  await expect(next).toBeChecked();
  await page.getByRole("switch", { name: "Host declines requests" }).focus();
  const chosen = card(picker(page), "Quiet");
  const other = card(picker(page), "Default");
  const selected = await resolvedStyle(page, "background-color", "SelectedItem");
  await expect(chosen).toHaveCSS("background-color", selected);
  await expect(chosen.locator(".kit-theme-picker__label")).toHaveCSS(
    "color",
    await resolvedStyle(page, "color", "CanvasText"),
  );
  await expect(chosen.locator(".kit-theme-picker__label")).toHaveCSS(
    "background-color",
    await resolvedStyle(page, "background-color", "Canvas"),
  );
  expect(
    await chosen
      .locator(".kit-theme-picker__swatch")
      .evaluate((el) => getComputedStyle(el).backgroundColor),
  ).toBe(
    await other
      .locator(".kit-theme-picker__swatch")
      .evaluate((el) => getComputedStyle(el).backgroundColor),
  );
  expect(await other.evaluate((element) => getComputedStyle(element).backgroundColor)).not.toBe(
    selected,
  );
});

test("a host can strengthen the selected card fill in dark mode", async ({ page }) => {
  await gotoPage(page, "theme-picker");
  await page.getByRole("radio", { name: "Dark", exact: true }).click();
  const normal = card(picker(page), "Default");
  const owned = card(page.getByRole("radiogroup", { name: "Host theme" }), "Slate");
  expect(await owned.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe(
    await normal.evaluate((el) => getComputedStyle(el).backgroundColor),
  );
});

test("theme cards leave eight pixels around their contents", async ({ page }) => {
  await gotoPage(page, "theme-picker");
  await expect(card(picker(page), "Default")).toHaveCSS("padding", "8px");
});

test("theme preview frames use the shared border color", async ({ page }) => {
  await gotoPage(page, "theme-picker");
  await expect(card(picker(page), "Default").locator(".kit-theme-picker__swatch")).toHaveCSS(
    "border-top-color",
    await resolvedStyle(page, "border-top-color", "var(--border-default)"),
  );
});

test("the selected card keeps the default light tint", async ({ page }) => {
  await gotoPage(page, "theme-picker");
  await page.getByRole("radio", { name: "Light", exact: true }).click();
  await expect(card(picker(page), "Default")).toHaveCSS(
    "background-color",
    await resolvedStyle(
      page,
      "background-color",
      "color-mix(in srgb, var(--accent-blue) 8%, var(--bg-surface))",
    ),
  );
});

test("forced colors keep the selected preview frame borders visible", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await gotoPage(page, "theme-picker");
  await picker(page).getByRole("radio", { name: "Quiet" }).check();
  const chosen = card(picker(page), "Quiet");
  const border = await resolvedStyle(page, "border-top-color", "CanvasText");
  const fill = await resolvedStyle(page, "background-color", "Canvas");
  expect(border).not.toBe(fill);
  for (const selector of [".kit-theme-picker__swatch", ".kit-theme-picker__sheet"]) {
    const frame = chosen.locator(selector);
    await expect(frame).toHaveCSS("background-color", fill);
    await expect(frame).toHaveCSS("border-top-color", border);
  }
});

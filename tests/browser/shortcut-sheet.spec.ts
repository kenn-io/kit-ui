import { expect, test } from "@playwright/test";
import { gotoPage } from "./helpers.js";

test("the sheet lists groups in two columns", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await gotoPage(page, "shortcut-sheet");
  await page.getByRole("button", { name: "Show shortcuts" }).click();
  const dialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(dialog.getByRole("searchbox", { name: "Search shortcuts" })).toBeFocused();
  const lefts = await dialog
    .getByRole("heading")
    .evaluateAll((headings) => [
      ...new Set(headings.map((heading) => Math.round(heading.getBoundingClientRect().left))),
    ]);
  expect(lefts).toHaveLength(2);
  const alternate = dialog.locator(".kit-shortcut-sheet__row").filter({ hasText: "Next message" });
  await expect(alternate).toMatchAriaSnapshot("- text: Next message j or Arrow down");
  const single = dialog.locator(".kit-shortcut-sheet__row").filter({ hasText: "Next user prompt" });
  await expect(single).toMatchAriaSnapshot("- text: Next user prompt Shift J");
});

test("typing narrows the list to matching actions and keys", async ({ page }) => {
  await gotoPage(page, "shortcut-sheet");
  await page.getByRole("button", { name: "Show shortcuts" }).click();
  const dialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  const search = dialog.getByRole("searchbox", { name: "Search shortcuts" });
  await search.fill("pal");
  await expect(dialog.getByText("Open command palette")).toBeVisible();
  await expect(dialog.getByText("Next message")).toHaveCount(0);
  await expect(dialog.getByRole("heading")).toHaveText(["Navigation"]);
  await search.fill("shift");
  await expect(dialog.getByText("Next user prompt")).toBeVisible();
  await expect(dialog.getByText("Open command palette")).toHaveCount(0);
  await search.fill("zzz");
  await expect(dialog.getByText("No shortcuts match")).toBeVisible();
});

test("the columns stack on a phone and the keys stay visible", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await gotoPage(page, "shortcut-sheet");
  await page.getByRole("button", { name: "Show shortcuts" }).click();
  const dialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  const lefts = await dialog
    .getByRole("heading")
    .evaluateAll((headings) => [
      ...new Set(headings.map((heading) => Math.round(heading.getBoundingClientRect().left))),
    ]);
  expect(lefts).toHaveLength(1);
  await expect(dialog.locator(".kit-kbd-badge").first()).toBeVisible();
});

test("a lone group fills the dialog width", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await gotoPage(page, "shortcut-sheet");
  await page.getByRole("button", { name: "Show shortcuts" }).click();
  const dialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  const search = dialog.getByRole("searchbox", { name: "Search shortcuts" });
  await search.fill("message");
  await expect(dialog.getByRole("heading")).toHaveText(["Messages"]);
  const row = dialog.locator(".kit-shortcut-sheet__row").first();
  const [rowBox, dialogBox] = await Promise.all([row.boundingBox(), dialog.boundingBox()]);
  expect(rowBox!.width).toBeGreaterThan(dialogBox!.width * 0.8);
});

test("groups and actions that share a name each render", async ({ page }) => {
  await gotoPage(page, "shortcut-sheet");
  await page.getByRole("button", { name: "Show repeated names" }).click();
  const dialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(dialog.getByRole("heading", { name: "List" })).toHaveCount(2);
  await expect(dialog.getByText("Open", { exact: true })).toHaveCount(3);
});

test("the close and clear controls take localized labels", async ({ page }) => {
  await gotoPage(page, "shortcut-sheet");
  await page.getByRole("button", { name: "Show localized labels" }).click();
  const dialog = page.getByRole("dialog", { name: "Raccourcis clavier" });
  const row = dialog.locator(".kit-shortcut-sheet__row").filter({ hasText: "Next message" });
  await expect(row).toMatchAriaSnapshot("- text: Next message j ou Arrow down");
  await dialog.getByRole("searchbox", { name: "Rechercher" }).fill("pal");
  await expect(dialog.getByRole("button", { name: "Effacer la recherche" })).toBeVisible();
  await dialog.getByRole("button", { name: "Fermer" }).click();
  await expect(dialog).toHaveCount(0);
});

test("Escape clears a search first and closes the sheet on the next press", async ({ page }) => {
  await gotoPage(page, "shortcut-sheet");
  await page.getByRole("button", { name: "Show shortcuts" }).click();
  const dialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  const search = dialog.getByRole("searchbox", { name: "Search shortcuts" });
  await search.fill("pal");
  await page.keyboard.press("Escape");
  await expect(search).toHaveValue("");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

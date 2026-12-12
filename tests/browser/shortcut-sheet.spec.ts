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

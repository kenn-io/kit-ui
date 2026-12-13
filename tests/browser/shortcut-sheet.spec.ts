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
  const before = await search.boundingBox();
  await search.fill("pal");
  await expect(dialog.getByText("Open command palette")).toBeVisible();
  await expect(dialog.getByText("Next message")).toHaveCount(0);
  await expect(dialog.getByRole("heading")).toHaveText(["Navigation"]);
  await search.fill("shift");
  await expect(dialog.getByText("Next user prompt")).toBeVisible();
  await expect(dialog.getByText("Open command palette")).toHaveCount(0);
  await search.fill("zzz");
  await expect(dialog.getByText("No shortcuts match")).toBeVisible();
  const after = await search.boundingBox();
  expect([after!.x, after!.y]).toEqual([before!.x, before!.y]);
  // "?" opens the sheet but is also a listed key, so the search box takes it.
  await search.fill("");
  await search.press("?");
  await expect(search).toHaveValue("?");
  await expect(dialog.getByText("Show shortcuts")).toBeVisible();
});

test("a long list scrolls under the search box and fades where it continues", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 });
  await gotoPage(page, "shortcut-sheet");
  await page.getByRole("button", { name: "Show shortcuts" }).click();
  const dialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  const search = dialog.getByRole("searchbox", { name: "Search shortcuts" });
  const list = dialog.getByRole("region", { name: "Keyboard shortcuts" });
  const last = dialog.getByText("Show shortcuts");
  await expect(list).toHaveAttribute("data-kit-scroll-fade-bottom", "");
  await expect(list).not.toHaveAttribute("data-kit-scroll-fade-top");
  await expect(last).not.toBeInViewport();
  const before = await search.boundingBox();

  await list.hover();
  await page.mouse.wheel(0, 2000);
  await expect(last).toBeInViewport();
  await expect(list).toHaveAttribute("data-kit-scroll-fade-top", "");
  await expect(list).not.toHaveAttribute("data-kit-scroll-fade-bottom");
  await expect(search).toBeInViewport();
  expect(await search.boundingBox()).toEqual(before);

  await search.fill("pal");
  await expect(list).not.toHaveAttribute("data-kit-scroll-fade-top");
  await expect(list).not.toHaveAttribute("data-kit-scroll-fade-bottom");
});

test("app shortcuts pause while the sheet is open", async ({ page }) => {
  await gotoPage(page, "shortcut-sheet");
  const fired = await page.evaluateHandle(async () => {
    const { appShortcuts, initShortcuts } = await import("/src/lib/utils/shortcuts.ts");
    const count = { value: 0 };
    initShortcuts();
    appShortcuts.register("ctrl+k", () => (count.value += 1));
    return count;
  });
  const fires = () => fired.evaluate((count) => count.value);

  await page.getByRole("button", { name: "Show shortcuts" }).click();
  const dialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await dialog.getByRole("searchbox", { name: "Search shortcuts" }).press("Control+k");
  expect(await fires()).toBe(0);

  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await page.keyboard.press("Control+k");
  expect(await fires()).toBe(1);
});

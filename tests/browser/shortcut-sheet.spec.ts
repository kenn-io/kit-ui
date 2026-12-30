import { expect, test } from "@playwright/test";
import { gotoPage } from "./helpers.js";

test("the sheet lists groups in two columns and narrows them as you type", async ({ page }) => {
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
  const search = dialog.getByRole("searchbox", { name: "Search shortcuts" });
  const before = await search.boundingBox();
  await search.fill("pal");
  await expect(dialog.getByText("Open command palette")).toBeVisible();
  await expect(dialog.getByText("Next message")).toHaveCount(0);
  await search.fill("zzz");
  await expect(dialog.getByText("No shortcuts match")).toBeVisible();
  const after = await search.boundingBox();
  expect([after!.x, after!.y]).toEqual([before!.x, before!.y]);
});

test("a long list scrolls under the search box", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 });
  await gotoPage(page, "shortcut-sheet");
  await page.getByRole("button", { name: "Show shortcuts" }).click();
  const dialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  const search = dialog.getByRole("searchbox", { name: "Search shortcuts" });
  const list = dialog.getByRole("region", { name: "Keyboard shortcuts" });
  const last = dialog.getByText("Show shortcuts");
  await expect(last).not.toBeInViewport();
  const before = await search.boundingBox();

  await list.hover();
  await page.mouse.wheel(0, 2000);
  await expect(last).toBeInViewport();
  expect(await search.boundingBox()).toEqual(before);

  // "o" still matches enough to scroll, so the old offset would hide the top.
  await search.fill("o");
  await expect(dialog.getByText("Open command palette")).toBeInViewport();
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

test("shortcuts of a page part that appears with the sheet pause too", async ({ page }) => {
  await gotoPage(page, "shortcut-sheet");
  const fired = await page.evaluateHandle(async () => {
    const [{ appShortcuts, initShortcuts }, { mountReactive }, { default: Fixture }] =
      await Promise.all([
        import("/src/lib/utils/shortcuts.ts"),
        import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
        import("/tests/browser/fixtures/SheetWithPage.svelte"),
      ]);
    const count = { value: 0 };
    initShortcuts();
    appShortcuts.register("ctrl+e", () => (count.value += 1), { scope: "item" });
    mountReactive(Fixture, document.body, {});
    return count;
  });
  await page.getByRole("searchbox", { name: "Search shortcuts" }).press("Control+e");
  expect(await fired.evaluate((count) => count.value)).toBe(0);
});

test.describe("on a phone", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test("opening the sheet leaves the search box unfocused", async ({ page }) => {
    await gotoPage(page, "shortcut-sheet");
    await page.getByRole("button", { name: "Show shortcuts" }).tap();
    const dialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("searchbox", { name: "Search shortcuts" })).not.toBeFocused();
  });
});

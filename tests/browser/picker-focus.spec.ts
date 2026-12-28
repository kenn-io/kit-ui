import { expect, test, type Page } from "@playwright/test";
import { gotoPage } from "./helpers.js";

declare global {
  interface Window {
    __removeItem?: (name: string) => void;
  }
}

test.beforeEach(async ({ page }) => {
  await gotoPage(page, "menu");
  await page.evaluate(async () => {
    const { mount } = await import("/node_modules/.vite/deps/svelte.js");
    const { default: Fixture } = await import("/tests/browser/fixtures/FocusAfterPick.svelte");
    document.body.replaceChildren();
    const { removeItem } = mount(Fixture, { target: document.body }) as {
      removeItem: (name: string) => void;
    };
    window.__removeItem = removeItem;
  });
});

const item = (page: Page, name: string) => page.getByRole("menuitem", { name });
const removeItem = (page: Page, name: string) =>
  page.evaluate((name) => window.__removeItem!(name), name);

for (const { name, open } of [
  {
    name: "a radio item that closes its menu",
    open: (page: Page) => page.getByRole("button", { name: "Delivery" }),
  },
  { name: "DatePicker", open: (page: Page) => page.getByRole("button", { name: /Due date/ }) },
  { name: "SelectDropdown", open: (page: Page) => page.getByRole("combobox") },
]) {
  test(`${name} leaves focus where onchange moves it`, async ({ page }) => {
    await open(page).focus();
    await page.keyboard.press("Enter");
    await expect(open(page)).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(open(page)).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByRole("textbox", { name: "Note" })).toBeFocused();
  });
}

test("removing the focused menu item moves focus to the item in its place", async ({ page }) => {
  await page.getByRole("button", { name: "Actions" }).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowDown");
  await expect(item(page, "Label")).toBeFocused();
  await removeItem(page, "Label");
  await expect(item(page, "Archive")).toBeFocused();
  await removeItem(page, "Archive");
  await expect(item(page, "Assign")).toBeFocused();
  // The menu's own keys still work with nothing left in it.
  await removeItem(page, "Assign");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("menu")).toBeHidden();
  await expect(page.getByRole("button", { name: "After the menu" })).toBeFocused();
});

test("Tab out of a menu skips a button in a disabled fieldset", async ({ page }) => {
  await page.getByRole("button", { name: "Actions" }).focus();
  await page.keyboard.press("Enter");
  await expect(item(page, "Assign")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "After the menu" })).toBeFocused();
});

test("a scroll that closes a context menu returns focus without scrolling back", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Row" }).click({ button: "right" });
  await expect(item(page, "Open")).toBeFocused();
  const scroller = page.getByTestId("scroller");
  await scroller.evaluate((el) => (el.scrollTop = 120));
  await expect(page.getByRole("menu")).toBeHidden();
  await expect(page.getByRole("button", { name: "Row" })).toBeFocused();
  await expect(scroller).toHaveJSProperty("scrollTop", 120);
});

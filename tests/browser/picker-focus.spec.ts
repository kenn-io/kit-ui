import { expect, test, type Page } from "@playwright/test";
import { gotoPage } from "./helpers.js";

declare global {
  interface Window {
    __setItems?: (names: string[]) => void;
    __removeDraft?: () => void;
  }
}

test.beforeEach(async ({ page }) => {
  await gotoPage(page, "menu");
  await page.evaluate(async () => {
    const { mount } = await import("/node_modules/.vite/deps/svelte.js");
    const { default: Fixture } = await import("/tests/browser/fixtures/FocusAfterPick.svelte");
    document.body.replaceChildren();
    const { setItems, removeDraft } = mount(Fixture, { target: document.body }) as {
      setItems: (names: string[]) => void;
      removeDraft: () => void;
    };
    window.__setItems = setItems;
    window.__removeDraft = removeDraft;
  });
});

const item = (page: Page, name: string) => page.getByRole("menuitem", { name });
const setItems = (page: Page, names: string[]) =>
  page.evaluate((names) => window.__setItems!(names), names);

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

test("a menu that closes on a radio choice reports the close after the choice", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Delivery" }).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("saved")).toHaveText("email");
});

test("removing the focused menu item leaves focus in the menu and runs nothing", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Actions" }).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowDown");
  await expect(item(page, "Assign")).toBeFocused();
  // An item that keeps its place keeps focus.
  await setItems(page, ["Open", "Assign", "Copy", "Delete"]);
  await expect(item(page, "Assign")).toBeFocused();

  await setItems(page, ["Open", "Copy", "Delete"]);
  const menu = page.getByRole("menu", { name: "Actions" });
  await expect(menu).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("ran")).toHaveText("nothing");
  await page.keyboard.press("ArrowDown");
  await expect(item(page, "Open")).toBeFocused();

  // Tab still leaves a menu with nothing left in it.
  await setItems(page, []);
  await expect(menu).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(menu).toBeHidden();
  await expect(page.getByRole("button", { name: "After the menu" })).toBeFocused();
});

test("an open menu can go away with what it belongs to", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.getByRole("button", { name: "Draft" }).focus();
  await page.keyboard.press("Enter");
  await expect(item(page, "Send")).toBeFocused();
  await page.evaluate(() => window.__removeDraft!());
  await expect(page.getByRole("menu")).toBeHidden();
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
  expect(errors).toEqual([]);
});

test("Tab out of a menu skips a button in a disabled fieldset", async ({ page }) => {
  await page.getByRole("button", { name: "Actions" }).focus();
  await page.keyboard.press("Enter");
  await expect(item(page, "Open")).toBeFocused();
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

import { expect, test, type Page } from "@playwright/test";
import { gotoPage } from "./helpers.js";

async function mountLists(page: Page) {
  await gotoPage(page, "menu");
  await page.evaluate(async () => {
    const [{ mountReactive }, { default: Fixture }] = await Promise.all([
      import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
      import("/tests/browser/fixtures/HeldKeyLists.svelte"),
    ]);
    document.body.replaceChildren();
    mountReactive(Fixture, document.body, {});
  });
}

/** Holds a key: each down after the first is a repeat. */
async function hold(page: Page, key: string) {
  for (let press = 0; press < 4; press += 1) {
    await page.keyboard.down(key);
    // Let the list open and take focus, as it does between real repeats.
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
  }
  await page.keyboard.up(key);
}

for (const { name, trigger, popup, picks } of [
  { name: "Menu", trigger: /Actions/, popup: "menu", picks: "archive" },
  { name: "Typeahead", trigger: /Assignee/, popup: "listbox", picks: "ada" },
  { name: "DatePicker", trigger: /Due date/, popup: "dialog", picks: "2026-07-14" },
  { name: "CommandPalette", trigger: /Commands/, popup: "dialog", picks: "reload" },
] as const) {
  test(`holding Enter opens ${name} and picks nothing until the next press`, async ({ page }) => {
    await mountLists(page);
    await page.getByRole("button", { name: trigger }).focus();
    await hold(page, "Enter");
    await expect(page.getByRole(popup)).toBeVisible();
    await expect(page.getByTestId("picked")).toHaveText("");

    await page.keyboard.press("Enter");
    await expect(page.getByTestId("picked")).toHaveText(picks);
  });
}

for (const name of [/Last 7 days/, /Filters/]) {
  test(`holding Enter leaves the ${name.source} panel open`, async ({ page }) => {
    await mountLists(page);
    const trigger = page.getByTestId("lists").getByRole("button", { name }).first();
    await trigger.focus();
    await hold(page, "Enter");
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByTestId("picked")).toHaveText("");
  });
}

for (const key of ["Enter", "Space"]) {
  test(`holding ${key} opens SelectDropdown and keeps it open`, async ({ page }) => {
    await mountLists(page);
    const select = page.getByRole("combobox", { name: /Priority/ });
    await select.focus();
    await hold(page, key);
    await expect(select).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press(key);
    await expect(page.getByTestId("picked")).toHaveText("high");
  });
}

test("holding Enter on a menu item does not go on in the field it leads to", async ({ page }) => {
  await mountLists(page);
  await page.getByRole("button", { name: /Actions/ }).press("ArrowUp");
  await expect(page.getByRole("menuitem", { name: "Reply" })).toBeFocused();
  await hold(page, "Enter");
  await expect(page.getByRole("textbox", { name: "Reply" })).toBeFocused();
  await expect(page.getByTestId("picked")).toHaveText("");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("picked")).toHaveText("reply");
});

test("holding Enter toggles a menu item that stays open once", async ({ page }) => {
  await mountLists(page);
  await page.getByRole("button", { name: /Actions/ }).press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  const mute = page.getByRole("menuitemcheckbox", { name: "Mute" });
  await expect(mute).toBeFocused();
  await hold(page, "Enter");
  await expect(mute).toBeChecked();
  await page.keyboard.press("Enter");
  await expect(mute).not.toBeChecked();
});

test("holding Enter on a calendar's next-month button keeps paging", async ({ page }) => {
  await mountLists(page);
  await page.getByRole("button", { name: /Due date/ }).click();
  await page.getByRole("button", { name: "Next month" }).focus();
  await hold(page, "Enter");
  await expect(page.getByRole("grid", { name: "November 2026" })).toBeVisible();
});

test("holding Enter in a text area inside a panel adds lines", async ({ page }) => {
  await mountLists(page);
  await page
    .getByTestId("lists")
    .getByRole("button", { name: /Filters/ })
    .click();
  await page.getByRole("button", { name: /Words/ }).click();
  const words = page.getByRole("textbox", { name: "One word per line" });
  await words.focus();
  await hold(page, "Enter");
  await expect(words).toHaveValue("\n".repeat(4));
});

test("Ctrl+Enter on a closed SelectDropdown is left to the app", async ({ page }) => {
  await mountLists(page);
  const select = page.getByRole("combobox", { name: /Priority/ });
  await select.focus();
  await page.keyboard.press("Control+Enter");
  await expect(page.getByTestId("sent")).toHaveText("1");
  await expect(select).toHaveAttribute("aria-expanded", "false");
});

test("a double-click opens one folder", async ({ page }) => {
  await gotoPage(page, "folder-browser");
  const demo = page.getByTestId("folder-browser-demo");
  const row = demo.getByRole("button", { name: "code", exact: true });
  const box = (await row.boundingBox())!;
  const spot = [box.x + 40, box.y + box.height / 2] as const;
  await page.mouse.click(...spot, { clickCount: 1 });
  await expect(demo.getByRole("button", { name: "kata", exact: true })).toBeVisible();
  // The second click of the pair, over the row that is there now.
  const under = await page.evaluate(
    ([x, y]) => document.elementFromPoint(x, y)?.closest("button")?.textContent.trim(),
    spot,
  );
  expect(under).toBeTruthy();
  await page.mouse.down({ clickCount: 2 });
  await page.mouse.up({ clickCount: 2 });
  await expect(demo.getByRole("textbox", { name: "Folder path" })).toHaveValue(/\/code$/);
});

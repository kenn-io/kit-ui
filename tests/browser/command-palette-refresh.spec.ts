import { expect, test, type Page } from "@playwright/test";
import { gotoPage } from "./helpers.js";

// What the open palette keeps while the app updates it or the user presses
// beside the search field.

declare global {
  interface Window {
    __palette?: { ran: string[]; setCommands: (ids: string[]) => void };
  }
}

const search = (page: Page) => page.getByRole("combobox", { name: "Command palette" });
const highlighted = (page: Page) => page.locator('[role="option"][aria-selected="true"]');
const ran = (page: Page) => page.evaluate(() => window.__palette!.ran);
const setCommands = (page: Page, ids: string[]) =>
  page.evaluate((next) => window.__palette!.setCommands(next), ids);

/** Opens a palette with one command per id, labelled with that id. */
async function openPalette(page: Page, ids: string[], recentIds: string[] = []): Promise<void> {
  await gotoPage(page, "command-palette");
  await page.evaluate(
    async ({ ids, recentIds }) => {
      const { mountCommandPalette } =
        await import("/tests/browser/fixtures/mount-command-palette.svelte.ts");
      const toCommands = (list: string[]) =>
        list.map((id) => ({ id, label: id, section: "Actions" }));
      const ran: string[] = [];
      const { update } = mountCommandPalette({
        open: true,
        commands: toCommands(ids),
        recentIds,
        onrun: (command) => void ran.push(command.id),
      });
      window.__palette = { ran, setCommands: (next) => update({ commands: toCommands(next) }) };
    },
    { ids, recentIds },
  );
  await expect(search(page)).toBeFocused();
}

test("Enter runs the command the user moved to after the app rebuilds its list", async ({
  page,
}) => {
  await openPalette(page, ["Archive all", "Copy link", "Export report"]);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(highlighted(page)).toHaveText("Export report");

  await setCommands(page, ["Add note", "Archive all", "Copy link", "Export report"]);
  await expect(page.getByRole("option", { name: "Add note" })).toBeVisible();
  await expect(highlighted(page)).toHaveText("Export report");
  await page.keyboard.press("Enter");
  expect(await ran(page)).toEqual(["Export report"]);
});

test("Enter runs nothing once the command the user moved to is gone", async ({ page }) => {
  await openPalette(page, ["Archive all", "Copy link"]);
  await page.keyboard.press("ArrowDown");
  await setCommands(page, ["Archive all"]);
  await expect(page.getByRole("option")).toHaveCount(1);
  await expect(highlighted(page)).toHaveCount(0);
  await page.keyboard.press("Enter");
  expect(await ran(page)).toEqual([]);

  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  expect(await ran(page)).toEqual(["Archive all"]);
});

test("typing starts over from the first match", async ({ page }) => {
  await openPalette(page, ["Archive all", "Copy link", "Copy title"]);
  await page.keyboard.press("ArrowUp");
  await expect(highlighted(page)).toHaveText("Copy title");
  await page.keyboard.type("copy");
  await expect(highlighted(page)).toHaveText("Copy link");
});

test("a command listed twice in recentIds shows once", async ({ page }) => {
  await openPalette(page, ["Archive all", "Copy link"], ["Copy link", "Copy link"]);
  await expect(page.getByRole("option")).toHaveText(["Copy link", "Archive all"]);
});

for (const [place, selector] of [
  ["a section heading", ".kit-command-palette__section"],
  ["the footer", ".kit-command-palette__footer"],
  ["the search icon", ".kit-command-palette__search svg"],
] as const) {
  test(`typing goes on in the search field after a click on ${place}`, async ({ page }) => {
    await openPalette(page, ["Archive all", "Settings"]);
    await page.locator(selector).first().click();
    await page.keyboard.type("set");
    await expect(search(page)).toHaveValue("set");
  });
}

test("pointing at an earlier command keeps those an update brought into the list", async ({
  page,
}) => {
  const ids = (name: string, count: number) =>
    Array.from({ length: count }, (_, i) => `${name} ${i + 1}`);
  await openPalette(page, ids("Command", 150));
  await page.keyboard.press("ArrowDown");
  await setCommands(page, [...ids("New", 200), ...ids("Command", 150)]);
  const options = page.getByRole("option");
  await expect(highlighted(page)).toHaveText("Command 2");
  await expect(options).toHaveCount(300);

  await page.locator(".kit-command-palette__list").evaluate((el) => (el.scrollTop = 0));
  await options.nth(1).hover();
  await expect(highlighted(page)).toHaveText("New 2");
  await expect(options).toHaveCount(300);
});

test("ArrowUp out of a batch an update filled keeps the commands below", async ({ page }) => {
  const ids = (name: string, count: number) =>
    Array.from({ length: count }, (_, i) => `${name} ${i + 1}`);
  await openPalette(page, ids("Command", 150));
  await page.keyboard.press("ArrowDown");
  // The highlight becomes the first command of the third batch.
  await setCommands(page, [...ids("New", 199), ...ids("Command", 150)]);
  const options = page.getByRole("option");
  await expect(options).toHaveCount(300);

  // Counting rows is not enough: a list that shrank could fill up again.
  const last = await options.last().elementHandle();
  await page.keyboard.press("ArrowUp");
  await expect(highlighted(page)).toHaveText("Command 1");
  expect(await last!.evaluate((row) => row.isConnected)).toBe(true);
});

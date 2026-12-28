import { expect, test, type Page } from "@playwright/test";
import { gotoPage } from "./helpers.js";

async function openDialog(page: Page, kind: "modal" | "drawer") {
  await gotoPage(page, "modal");
  await page.evaluate(async (kind) => {
    const [{ mountReactive }, { default: Fixture }] = await Promise.all([
      import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
      import("/tests/browser/fixtures/DropdownDialog.svelte"),
    ]);
    const host = document.createElement("div");
    host.style.cssText = "position: fixed; left: 4px; top: 4px; z-index: 5";
    document.body.append(host);
    mountReactive(Fixture, host, { kind });
  }, kind);
  await page.getByRole("button", { name: "New issue" }).click();
  const dialog = page.getByRole("dialog", { name: "New issue" });
  await expect(dialog).toBeVisible();
  return dialog;
}

const lists = {
  select: (page: Page) => page.getByRole("combobox", { name: /Priority/ }).click(),
  typeahead: (page: Page) => page.getByRole("button", { name: /Assignee/ }).click(),
  mention: (page: Page) =>
    page.getByRole("textbox", { name: "Description" }).pressSequentially("#a"),
};

for (const kind of ["modal", "drawer"] as const) {
  for (const [name, openList] of Object.entries(lists)) {
    test(`a click outside a ${kind} closes its open ${name} list first`, async ({ page }) => {
      const dialog = await openDialog(page, kind);
      const title = dialog.getByRole("textbox", { name: "Title" });
      await title.fill("Crash on start");
      await openList(page);
      const list = page.getByRole("listbox");
      await expect(list).toBeVisible();

      await page.mouse.click(10, 400);
      await expect(list).toBeHidden();
      await expect(title).toHaveValue("Crash on start");

      // With nothing open over it, the dialog takes the next click.
      await page.mouse.click(10, 300);
      await expect(dialog).toBeHidden();
    });
  }

  test(`a double-click on its button opens a ${kind} and leaves it open`, async ({ page }) => {
    const dialog = await openDialog(page, kind);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    await page.getByRole("button", { name: "New issue" }).dblclick();
    await expect(dialog).toBeVisible();
    await page.mouse.click(10, 300);
    await expect(dialog).toBeHidden();
  });
}

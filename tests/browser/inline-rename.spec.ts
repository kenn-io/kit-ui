import { expect, test, type Page } from "@playwright/test";
import { gotoPage } from "./helpers.js";

async function startViewRename(page: Page) {
  const row = page.locator('[data-demo="view"]');
  const menu = row.getByRole("button", { name: "View actions" });
  await menu.click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  const input = row.getByRole("textbox", { name: "Rename Unread this week" });
  await expect(input).toBeFocused();
  return { row, menu, input, saves: page.locator('[data-demo="saves"]') };
}

async function startTagRename(page: Page) {
  await page.getByRole("button", { name: "Edit tags" }).click();
  const dialog = page.getByRole("dialog", { name: "Tags" });
  const button = dialog.getByRole("button", { name: "Rename tag" });
  await button.click();
  const input = dialog.getByRole("textbox", { name: "Rename tag" });
  await expect(input).toBeFocused();
  return { dialog, button, input };
}

test.beforeEach(async ({ page }) => {
  await gotoPage(page, "inline-rename");
});

test("Enter saves the trimmed name once and returns focus", async ({ page }) => {
  const { row, menu, input, saves } = await startViewRename(page);
  // The old name starts selected, so typing replaces it.
  await page.keyboard.type("  Later ");
  await page.keyboard.press("Enter");
  await expect(input).toHaveAttribute("readonly", "");
  // A second Enter does not save again.
  await page.keyboard.press("Enter");
  await expect(row.getByText("Later", { exact: true })).toBeVisible();
  await expect(menu).toBeFocused();
  await expect(saves).toHaveText("1");
});

test("Escape restores the old name without saving on the blur that follows", async ({ page }) => {
  const { row, menu, saves } = await startViewRename(page);
  await page.keyboard.type("Discarded");
  await page.keyboard.press("Escape");
  await expect(row.getByText("Unread this week", { exact: true })).toBeVisible();
  await expect(menu).toBeFocused();
  await expect(saves).toHaveText("0");
});

test("leaving the field saves, and focus stays where the user went", async ({ page }) => {
  const { row, saves } = await startViewRename(page);
  await page.keyboard.type("Later");
  const elsewhere = page.getByRole("button", { name: "Edit tags" });
  await elsewhere.focus();
  await expect(row.getByText("Later", { exact: true })).toBeVisible();
  await expect(elsewhere).toBeFocused();
  await expect(saves).toHaveText("1");
});

test("coming back to the field during a save returns focus afterwards", async ({ page }) => {
  const { menu, input, saves } = await startViewRename(page);
  await page.keyboard.type("Later");
  await page.getByRole("button", { name: "Edit tags" }).focus();
  await input.focus();
  await expect(menu).toBeFocused();
  await expect(saves).toHaveText("1");
});

test("an unchanged name closes without a save", async ({ page }) => {
  const first = await startViewRename(page);
  await page.keyboard.press("Enter");
  await expect(first.menu).toBeFocused();
  const second = await startViewRename(page);
  await second.input.blur();
  await expect(second.input).toBeHidden();
  await expect(second.saves).toHaveText("0");
});

test("a refused name keeps the typed text, says why, and can be retried", async ({ page }) => {
  const { row, input } = await startViewRename(page);
  await page.keyboard.type("Archive");
  await page.keyboard.press("Enter");
  await expect(input).toHaveAttribute("readonly", "");
  // Escape does not cancel a save under way, which would hide its failure.
  await page.keyboard.press("Escape");
  await expect(row.getByRole("alert")).toHaveText("Another view has this name.");
  await expect(input).toHaveValue("Archive");
  await expect(input).toHaveAccessibleDescription("Another view has this name.");
  await expect(input).toBeFocused();
  await expect(input).toBeEditable();

  await input.fill(" ");
  await page.keyboard.press("Enter");
  await expect(row.getByRole("alert")).toHaveText("Enter a name.");

  await input.fill("Later");
  await page.keyboard.press("Enter");
  await expect(row.getByText("Later", { exact: true })).toBeVisible();
});

test("a save that throws shows the reason and keeps the text", async ({ page }) => {
  const { row, input } = await startViewRename(page);
  await page.keyboard.type("Offline");
  await page.keyboard.press("Enter");
  await expect(row.getByRole("alert")).toHaveText("The server did not answer.");
  await expect(input).toHaveValue("Offline");
  await expect(input).toBeEditable();
});

test("clicking empty space during a save leaves focus alone", async ({ page }) => {
  const { row, input } = await startViewRename(page);
  await page.keyboard.type("Later");
  await page.keyboard.press("Enter");
  await expect(input).toHaveAttribute("readonly", "");
  await page.getByText("Saves sent:").click();
  await expect(input).not.toBeFocused();
  await expect(row.getByText("Later", { exact: true })).toBeVisible();
  await expect(page.locator("body")).toBeFocused();
});

test("Escape from another control ends the rename and keeps focus there", async ({ page }) => {
  const { dialog, input } = await startTagRename(page);
  const close = dialog.getByRole("button", { name: "Close" });
  await close.focus();
  await page.keyboard.press("Escape");
  await expect(input).toBeHidden();
  await expect(close).toBeFocused();
  await expect(dialog).toBeVisible();
});

for (const action of ["Save name", "Cancel rename"]) {
  test(`holding Enter on "${action}" does not open the field again`, async ({ page }) => {
    const { dialog, button, input } = await startTagRename(page);
    await input.fill("receipts");
    await dialog.getByRole("button", { name: action }).focus();
    await page.keyboard.down("Enter");
    await expect(button).toBeFocused();
    await page.keyboard.down("Enter");
    await page.keyboard.up("Enter");
    await expect(button).toBeFocused();
    await expect(input).toBeHidden();
  });
}

test("a save that fails after the user left does not take focus back", async ({ page }) => {
  const { row } = await startViewRename(page);
  await page.keyboard.type("Archive");
  const elsewhere = page.getByRole("button", { name: "Edit tags" });
  await elsewhere.focus();
  await expect(row.getByRole("alert")).toBeVisible();
  await expect(elsewhere).toBeFocused();
});

for (const from of ["field", "Cancel button"]) {
  test(`in a dialog, one held Escape from the ${from} ends only the rename`, async ({ page }) => {
    const { dialog, button, input } = await startTagRename(page);
    await input.fill("discarded");
    if (from === "Cancel button") {
      await dialog.getByRole("button", { name: "Cancel rename" }).focus();
      await expect(input).toBeVisible();
    }
    // Without a key up in between, the second press is a held key's repeat.
    await page.keyboard.down("Escape");
    await page.keyboard.down("Escape");
    await page.keyboard.up("Escape");
    await expect(input).toBeHidden();
    await expect(dialog.getByText("invoices", { exact: true })).toBeVisible();
    await expect(button).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });
}

test("the Save and Cancel buttons end the rename", async ({ page }) => {
  const { dialog, button, input } = await startTagRename(page);
  await input.fill("receipts");
  await dialog.getByRole("button", { name: "Cancel rename" }).click();
  await expect(dialog.getByText("invoices", { exact: true })).toBeVisible();
  await expect(button).toBeFocused();

  await button.click();
  await input.fill("receipts");
  await dialog.getByRole("button", { name: "Save name" }).click();
  await expect(dialog.getByText("receipts", { exact: true })).toBeVisible();
  await expect(button).toBeFocused();
});

// Safari does not focus a clicked button, so the press would count as leaving.
test("pressing a button leaves focus in the field", async ({ page }) => {
  const { dialog, input } = await startTagRename(page);
  await dialog.getByRole("button", { name: "Cancel rename" }).hover();
  await page.mouse.down();
  await expect(input).toBeFocused();
  await page.mouse.up();
  await expect(input).toBeHidden();
});

test("Enter held while a save ends does not press the control that gets focus", async ({
  page,
}) => {
  const { menu, input, saves } = await startViewRename(page);
  await page.keyboard.type("Later");
  await page.keyboard.press("Enter");
  await expect(input).toHaveAttribute("readonly", "");
  await page.keyboard.down("Enter");
  await expect(menu).toBeFocused();
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(saves).toHaveText("1");
});

test("holding Enter opens the field without closing it again", async ({ page }) => {
  const { button, input } = await startTagRename(page);
  await page.keyboard.press("Escape");
  await expect(button).toBeFocused();
  await page.keyboard.down("Enter");
  await expect(input).toBeFocused();
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await expect(input).toBeFocused();
});

for (const signal of ["isComposing", "keyCode229"]) {
  test(`keys of an input method neither save nor cancel (${signal})`, async ({ page }) => {
    const { dialog, input } = await startTagRename(page);
    await input.fill("にほん");
    for (const key of ["Enter", "Escape"]) {
      await input.evaluate(
        (node, { key, signal }) => {
          const event = new KeyboardEvent("keydown", {
            key,
            bubbles: true,
            cancelable: true,
            isComposing: signal === "isComposing",
          });
          if (signal === "keyCode229") Object.defineProperty(event, "keyCode", { value: 229 });
          node.dispatchEvent(event);
        },
        { key, signal },
      );
      await expect(input).toHaveValue("にほん");
      await expect(input).toBeFocused();
    }
    await expect(dialog).toBeVisible();
  });
}

// Moving an element drops its focus, as removing it does. That must not look
// like the user leaving, or like the user staying after they left.
for (const change of ["removes", "moves"] as const) {
  for (const { user, focused } of [
    { user: "stays", focused: "Renamed row" },
    { user: "leaves and comes back", focused: "Renamed row" },
    { user: "leaves", focused: "Elsewhere" },
  ]) {
    test(`focus is right when the app ${change} the field and the user ${user}`, async ({
      page,
    }) => {
      await page.evaluate(async (change) => {
        const [{ mount, unmount }, { default: InlineRename }] = await Promise.all([
          import("/node_modules/.vite/deps/svelte.js"),
          import("/src/lib/components/InlineRename.svelte"),
        ]);
        const target = document.createElement("div");
        const button = (text: string): HTMLButtonElement => {
          const node = document.createElement("button");
          node.textContent = text;
          return node;
        };
        const next = button("Renamed row");
        document.body.append(target, next, button("Elsewhere"));
        const field: Record<string, unknown> = mount(InlineRename, {
          target,
          props: {
            name: "Old",
            ariaLabel: "Row name",
            saveOnBlur: true,
            onsave: async () => {
              await new Promise((resolve) => document.addEventListener("finish-save", resolve));
              if (change === "moves") document.body.append(target);
              else await unmount(field);
            },
            onclose: () => target.remove(),
            returnFocus: () => next,
          },
        });
      }, change);
      const input = page.getByRole("textbox", { name: "Row name" });
      await input.fill("New");
      if (user === "stays") await page.keyboard.press("Enter");
      else await page.getByRole("button", { name: "Elsewhere" }).focus();
      await expect(input).toHaveAttribute("readonly", "");
      if (user === "leaves and comes back") await input.focus();
      await page.evaluate(() => document.dispatchEvent(new Event("finish-save")));
      await expect(input).toBeHidden();
      await expect(page.getByRole("button", { name: focused })).toBeFocused();
    });
  }
}

import { expect, test } from "@playwright/test";
import type { PendingMention } from "./fixtures/mount-mention-textarea.js";
import { gotoPage } from "./helpers.js";

declare global {
  interface Window {
    __pending?: PendingMention;
  }
}

// MentionTextarea acceptance (docs/components/mention-textarea.md): trigger
// detection at word boundaries, async search states, the keyboard protocol,
// insert-on-select with caret placement, and custom trigger/row rendering.

test("# at a word boundary opens the menu and Enter inserts the reference", async ({ page }) => {
  await gotoPage(page, "mention-textarea");
  const textarea = page.getByRole("textbox", { name: "Task description" });

  await textarea.pressSequentially("see #");
  const menu = page.locator(".kit-mention__menu");
  await expect(menu).toBeVisible();
  await expect(menu.locator(".kit-mention__option")).toHaveCount(5);

  await textarea.pressSequentially("ry");
  const options = menu.locator(".kit-mention__option");
  await expect(options).toHaveCount(1);
  await expect(options.first()).toContainText("#ry18");
  await page.keyboard.press("Enter");

  await expect(menu).not.toBeVisible();
  await expect(page.locator('[data-demo="mention-value"]')).toHaveText("see #ry18 ");
  // Caret sits right after the inserted reference.
  expect(await textarea.evaluate((el) => (el as HTMLTextAreaElement).selectionStart)).toBe(
    "see #ry18 ".length,
  );
});

test("keyboard protocol: arrows cycle, Tab inserts, Escape dismisses", async ({ page }) => {
  await gotoPage(page, "mention-textarea");
  const textarea = page.getByRole("textbox", { name: "Task description" });

  await textarea.pressSequentially("#");
  const options = page.locator(".kit-mention__option");
  await expect(options).toHaveCount(5);
  await expect(options.nth(0)).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowDown");
  await expect(options.nth(1)).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  // Cycles: ArrowUp from the top wraps to the last row.
  await expect(options.nth(4)).toHaveAttribute("aria-selected", "true");

  await page.keyboard.press("Escape");
  await expect(page.locator(".kit-mention__menu")).not.toBeVisible();

  // "y1" matches #y1v0 and #ry18; the first (and highlighted) row is y1v0.
  await textarea.pressSequentially("y1");
  await expect(page.locator(".kit-mention__option")).toHaveCount(2);
  await expect(page.locator(".kit-mention__option").first()).toContainText("#y1v0");
  await page.keyboard.press("Tab");
  await expect(page.locator('[data-demo="mention-value"]')).toHaveText("#y1v0 ");
});

test("vertical caret movement keeps the menu in sync in multiline text", async ({ page }) => {
  await gotoPage(page, "mention-textarea");
  const textarea = page.getByRole("textbox", { name: "Task description" });
  const menu = page.locator(".kit-mention__menu");

  // Line 1 holds a mention query; Escape dismisses the menu so Enter can type
  // a newline and leave the caret on a plain second line.
  await textarea.pressSequentially("#ry");
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await textarea.pressSequentially("\nplain");
  await expect(menu).not.toBeVisible();

  // ArrowUp moves the caret to the end of "#ry": the menu must reopen there.
  await page.keyboard.press("ArrowUp");
  await expect(menu).toBeVisible();
  await expect(menu.locator(".kit-mention__option")).toContainText(["#ry18"]);

  // With no matches the menu doesn't consume ArrowUp, so the caret leaves the
  // query line and the popup must close instead of tracking a dead position.
  await page.keyboard.press("Escape");
  await textarea.fill("");
  await textarea.pressSequentially("x\n#zz");
  await expect(menu.locator(".kit-mention__status")).toHaveText("No matches");
  await page.keyboard.press("ArrowUp");
  await expect(menu).not.toBeVisible();
});

test("Tab inserts nothing once the caret has left the mention", async ({ page }) => {
  await gotoPage(page, "mention-textarea");
  const textarea = page.getByRole("textbox", { name: "Task description" });
  const value = page.locator('[data-demo="mention-value"]');
  const options = page.locator(".kit-mention__option");

  // Everything selected, as by Ctrl+A or Cmd+A. The key is dispatched in the
  // same task, before the browser reports the new selection.
  const leaveAndTab = (start: number, end: number) =>
    textarea.evaluate(
      (el, range) => {
        (el as HTMLTextAreaElement).setSelectionRange(range.start, range.end);
        const key = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
        return el.dispatchEvent(key);
      },
      { start, end },
    );

  await textarea.pressSequentially("Review #ry");
  await expect(options).toHaveCount(1);
  expect(await leaveAndTab(0, 10)).toBe(true);
  await expect(value).toHaveText("Review #ry");
  await expect(options).toHaveCount(0);

  // The caret at the start of the line, as by Ctrl+A on a Mac.
  await textarea.fill("");
  await textarea.pressSequentially("Review #ry");
  await expect(options).toHaveCount(1);
  expect(await leaveAndTab(0, 0)).toBe(true);
  await expect(value).toHaveText("Review #ry");
  await expect(options).toHaveCount(0);

  // A bare trigger has an empty query, which matches nothing to its left.
  await textarea.fill("");
  await textarea.pressSequentially("Review #");
  await expect(options).toHaveCount(5);
  expect(await leaveAndTab(0, 0)).toBe(true);
  await expect(value).toHaveText("Review #");
  await expect(options).toHaveCount(0);
});

test("the menu closes when a shortcut selects the text", async ({ page }) => {
  await gotoPage(page, "mention-textarea");
  const textarea = page.getByRole("textbox", { name: "Task description" });

  await textarea.pressSequentially("Review #ry");
  await expect(page.locator(".kit-mention__option")).toHaveCount(1);
  await page.keyboard.press("ControlOrMeta+a");
  await expect(page.locator(".kit-mention__menu")).toHaveCount(0);
  await page.keyboard.press("Tab");
  await expect(textarea).not.toBeFocused();
  await expect(page.locator('[data-demo="mention-value"]')).toHaveText("Review #ry");
});

test("Shift+Tab goes back and leaves the text alone", async ({ page }) => {
  await gotoPage(page, "mention-textarea");
  const comment = page.getByRole("textbox", { name: "Comment" });

  await comment.pressSequentially("@ma");
  await expect(page.locator(".kit-mention__option")).toHaveCount(1);
  await page.keyboard.press("Shift+Tab");

  await expect(comment).not.toBeFocused();
  await expect(comment).toHaveValue("@ma");
  await expect(page.locator(".kit-mention__menu")).toHaveCount(0);
});

test("a trigger inside a word does not open the menu", async ({ page }) => {
  await gotoPage(page, "mention-textarea");
  const textarea = page.getByRole("textbox", { name: "Task description" });

  await textarea.pressSequentially("issue#12");
  await expect(page.locator(".kit-mention__menu")).toHaveCount(0);
});

test("a pending search cannot insert a stale option", async ({ page }) => {
  await gotoPage(page, "mention-textarea");
  const textarea = page.getByRole("textbox", { name: "Task description" });

  // Load results for "#", then change the query. The previous results must be
  // dropped up front so a fast Enter during the (150ms) pending window can't
  // insert a reference from the prior query.
  await textarea.pressSequentially("#");
  await expect(page.locator(".kit-mention__option")).toHaveCount(5);
  await page.keyboard.type("zzz");
  await expect(page.locator(".kit-mention__status")).toHaveText("Searching…");
  await expect(page.locator(".kit-mention__option")).toHaveCount(0);
  await page.keyboard.press("Enter");

  const value = page.locator('[data-demo="mention-value"]');
  await expect(value).toContainText("#zzz");
  // No stale reference from the "#" query was inserted (Enter fell through to
  // the textarea instead, since there was nothing to select).
  await expect(value).not.toContainText("j9cr");
});

test("a right click inserts nothing, and a click with no press inserts", async ({ page }) => {
  await gotoPage(page, "mention-textarea");
  const textarea = page.getByRole("textbox", { name: "Task description" });
  const option = page.locator(".kit-mention__option");

  await textarea.pressSequentially("#ry");
  await option.click({ button: "right" });
  await expect(textarea).toBeFocused();
  await expect(option).toBeVisible();
  await expect(textarea).toHaveValue("#ry");

  // Assistive tools activate an element with a click and no mouse press.
  await option.evaluate((el) => (el as HTMLElement).click());
  await expect(textarea).toHaveValue("#ry18 ");
  await expect(textarea).toBeFocused();
});

test("custom trigger and row snippet", async ({ page }) => {
  await gotoPage(page, "mention-textarea");
  const textarea = page.getByRole("textbox", { name: "Comment" });

  await textarea.pressSequentially("@ma");
  const option = page.locator(".kit-mention__option");
  await expect(option).toHaveCount(1);
  await expect(option).toContainText("@marius");
  await expect(option).toContainText("Marius van Niekerk");
  await page.keyboard.press("Enter");
  await expect(page.locator('[data-demo="user-mention-value"]')).toHaveText("@marius ");
});

test("slash commands open anywhere in the message", async ({ page }) => {
  await gotoPage(page, "mention-textarea");
  const textarea = page.getByRole("textbox", { name: "Message" });
  const options = page.locator(".kit-mention__option");

  // A path matches no command, so no menu interrupts typing.
  await textarea.pressSequentially("look at /tmp then ");
  await expect(page.locator(".kit-mention__menu")).toHaveCount(0);

  await textarea.pressSequentially("/p");
  await expect(options).toHaveCount(1);
  await expect(options).toContainText("/plan");
  await page.keyboard.press("Enter");

  await expect(page.locator('[data-demo="command-value"]')).toHaveText("look at /tmp then /plan ");
  // Inserting a command counts as an edit, like typing.
  await expect(page.locator('[data-demo="command-edits"]')).not.toHaveText("0");
  await expect(textarea).toHaveAttribute("aria-describedby", "composer-help");
});

test("one field offers commands and fuzzy file references", async ({ page }) => {
  await gotoPage(page, "mention-textarea");
  const textarea = page.getByRole("textbox", { name: "Message" });
  const files = page.getByRole("listbox", { name: "Files" });

  // Letters in order anywhere in the path match; the file name ranks first.
  await textarea.pressSequentially("check @txtarea.sv");
  await expect(files.locator(".kit-mention__option").first()).toContainText(
    "@src/lib/components/MentionTextarea.svelte",
  );
  // The "/" inside a file query does not switch to the command menu.
  await textarea.fill("");
  await textarea.pressSequentially("@src/lib/components/bu");
  await expect(files).toBeVisible();
  await expect(page.getByRole("listbox", { name: "Commands" })).toHaveCount(0);
  await page.keyboard.press("Enter");
  await textarea.pressSequentially("then /re");
  await expect(page.getByRole("listbox", { name: "Commands" })).toContainText("/review");
  // placement="top" keeps the menu above the field, clear of a composer toolbar.
  const menuBox = await page.getByRole("listbox", { name: "Commands" }).boundingBox();
  const fieldBox = await textarea.boundingBox();
  expect(menuBox!.y + menuBox!.height).toBeLessThanOrEqual(fieldBox!.y);
  await page.keyboard.press("Tab");

  await expect(page.locator('[data-demo="command-value"]')).toHaveText(
    "@src/lib/components/Button.svelte then /review ",
  );
});

test("hideEmpty keeps the menu closed and leaves keys to the field", async ({ page }) => {
  await gotoPage(page, "mention-textarea");
  const textarea = page.getByRole("textbox", { name: "Message" });

  await textarea.pressSequentially("/zz");
  await expect(page.locator(".kit-mention__menu")).toHaveCount(0);
  await expect(textarea).not.toHaveAttribute("aria-controls");
  // Enter is not consumed by a hidden menu: it reaches the textarea.
  await page.keyboard.press("Enter");
  await expect(page.locator('[data-demo="command-value"]')).toHaveText("/zz\n");
});

test("Escape during a hidden pending search closes the query and reaches the field", async ({
  page,
}) => {
  await gotoPage(page, "mention-textarea");
  await page.evaluate(async () => {
    const { mountPendingMention } =
      await import("/tests/browser/fixtures/mount-mention-textarea.ts");
    window.__pending = mountPendingMention("Pending");
  });
  const textarea = page.getByRole("textbox", { name: "Pending" });

  await textarea.pressSequentially("/rev");
  await expect(page.locator(".kit-mention__menu")).toHaveCount(0);
  await page.keyboard.press("Escape");
  // Matches that arrive after Escape must not reopen the dismissed menu.
  await page.evaluate(() =>
    window.__pending?.resolve([{ id: "review", insert: "review", label: "Review" }]),
  );
  await page.waitForTimeout(100);
  await expect(page.locator(".kit-mention__menu")).toHaveCount(0);
  expect(await page.evaluate(() => window.__pending?.keys)).toContain("Escape");
});

test("embedded field drops its frame, grows with content, and exposes the textarea", async ({
  page,
}) => {
  await gotoPage(page, "mention-textarea");
  const textarea = page.getByRole("textbox", { name: "Message" });

  const style = await textarea.evaluate((el) => {
    const computed = getComputedStyle(el);
    return {
      border: computed.borderTopWidth,
      resize: computed.resize,
      padding: computed.paddingTop,
    };
  });
  expect(style).toEqual({ border: "0px", resize: "none", padding: "8px" });
  const before = await textarea.evaluate((el) => el.getBoundingClientRect().height);
  await textarea.fill("one\ntwo\nthree\nfour\nfive");
  const after = await textarea.evaluate((el) => el.getBoundingClientRect().height);
  expect(after).toBeGreaterThan(before);

  await page.getByRole("button", { name: "Focus the composer" }).click();
  await expect(textarea).toBeFocused();

  await textarea.evaluate((el) => {
    const data = new DataTransfer();
    data.items.add(new File(["x"], "shot.png", { type: "image/png" }));
    el.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }),
    );
  });
  await expect(page.locator('[data-demo="command-pastes"]')).toHaveText("1");
});

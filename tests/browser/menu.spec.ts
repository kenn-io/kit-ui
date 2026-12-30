import { expect, test, type Page } from "@playwright/test";
import { gotoPage, resolvedStyle } from "./helpers";

test("action menu manages focus, disabled items, selection, and dismissal", async ({ page }) => {
  await gotoPage(page, "menu");

  const trigger = page.getByRole("button", { name: "Task actions" });
  await expect(trigger).toHaveClass(/task-actions-trigger/);
  await trigger.click();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");

  const move = page.getByRole("menuitem", { name: "Move issue" });
  const archive = page.getByRole("menuitem", { name: "Archive issue" });
  const remove = page.getByRole("menuitem", { name: "Delete issue" });
  await expect(move).toBeFocused();

  await page.keyboard.press("ArrowDown");
  await expect(archive).toBeFocused();
  await expect(archive).toHaveCSS("cursor", "not-allowed");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu", { name: "Task actions" })).toBeVisible();
  await expect(page.getByTestId("menu-last-action")).toHaveText("last action: none");

  await page.keyboard.press("End");
  await expect(remove).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu", { name: "Task actions" })).toBeHidden();
  await expect(page.getByTestId("menu-last-action")).toHaveText("last action: delete");
  await expect(trigger).toBeFocused();

  await page.keyboard.press("ArrowUp");
  await expect(remove).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();

  await page.keyboard.press("ArrowDown");
  await page.keyboard.type("move i");
  await expect(move).toBeFocused();
  await expect(page.getByRole("menu", { name: "Task actions" })).toBeVisible();
  await page.keyboard.press("Home");
  await expect(move).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("menu", { name: "Task actions" })).toBeHidden();
  await expect(page.locator("summary").first()).toBeFocused();
});

test("menu typing ignores accents and locale and cycles repeated keys", async ({ page }) => {
  // Headless Chromium keeps lowercasing the English way under a tr-TR locale,
  // so make the no-argument call behave as it does in a Turkish browser.
  await page.addInitScript(() => {
    String.prototype.toLocaleLowerCase = function () {
      return String(this).replaceAll("I", "ı").toLowerCase();
    };
  });
  await gotoPage(page, "menu");
  await page.evaluate(async () => {
    const { mount } = await import("/node_modules/.vite/deps/svelte.js");
    const { default: AccentMenu } = await import("/tests/browser/fixtures/AccentMenu.svelte");
    document.body.replaceChildren();
    mount(AccentMenu, { target: document.body });
  });
  const trigger = page.getByRole("button", { name: "People" });
  await trigger.click();
  await expect(page.getByRole("menuitem", { name: "Adams" })).toBeFocused();
  await page.keyboard.type("muller");
  await expect(page.getByRole("menuitem", { name: "Müller" })).toBeFocused();

  await page.keyboard.press("Escape");
  await trigger.click();
  await page.keyboard.press("Shift+I");
  await expect(page.getByRole("menuitem", { name: "Istanbul" })).toBeFocused();

  await page.keyboard.press("Escape");
  await trigger.click();
  // Playwright's keyboard sends no keydown for ß.
  await page.locator(":focus").dispatchEvent("keydown", { key: "ß" });
  await expect(page.getByRole("menuitem", { name: "SS Bremen" })).toBeFocused();
  await page.locator(":focus").dispatchEvent("keydown", { key: "ß" });
  await expect(page.getByRole("menuitem", { name: "SS Hamburg" })).toBeFocused();
});

test("a letter typed with AltGr finds its item, and a shortcut is left to the app", async ({
  page,
}) => {
  await gotoPage(page, "menu");
  await page.evaluate(async () => {
    const { mount } = await import("/node_modules/.vite/deps/svelte.js");
    const { default: AccentMenu } = await import("/tests/browser/fixtures/AccentMenu.svelte");
    document.body.replaceChildren();
    mount(AccentMenu, { target: document.body });
  });
  await page.getByRole("button", { name: "People" }).click();
  await expect(page.getByRole("menuitem", { name: "Adams" })).toBeFocused();
  // As Windows may report AltGr: Ctrl and Alt held together.
  const press = (modifierAltGraph: boolean) =>
    page.locator(":focus").evaluate(
      (el, altGraph) =>
        el.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "ł",
            ctrlKey: true,
            altKey: true,
            modifierAltGraph: altGraph,
            bubbles: true,
            cancelable: true,
          }),
        ),
      modifierAltGraph,
    );
  expect(await press(false)).toBe(true);
  await expect(page.getByRole("menuitem", { name: "Adams" })).toBeFocused();
  expect(await press(true)).toBe(false);
  await expect(page.getByRole("menuitem", { name: "Łódź" })).toBeFocused();
});

test("an aria-disabled child trigger does not open its menu", async ({ page }) => {
  await gotoPage(page, "menu");
  const trigger = page.getByRole("button", { name: "Task actions" });
  await trigger.evaluate((el) => el.setAttribute("aria-disabled", "true"));
  await trigger.click({ force: true });
  await trigger.focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  await expect(page.getByRole("menuitem", { name: "Move issue" })).toHaveCount(0);
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
});

test("radio menu exposes and updates a single checked item", async ({ page }) => {
  await gotoPage(page, "menu");

  const trigger = page.getByRole("button", { name: "Switch daemon: local" });
  await trigger.click();
  const local = page.getByRole("menuitemradio", { name: "Local daemon" });
  const remote = page.getByRole("menuitemradio", { name: "Remote daemon" });
  await expect(local).toHaveAttribute("aria-checked", "true");

  await remote.click();
  await expect(page.getByTestId("menu-daemon")).toHaveText("selected: remote");
  await expect(page.getByRole("menu", { name: "Configured daemons" })).toBeHidden();
  await expect(page.getByRole("button", { name: "Switch daemon: remote" })).toBeFocused();
});

// A plain item kept its tick slot only once a radio was checked, so before
// anything was chosen its label started left of the radio labels.
test("radios with nothing chosen and a plain item share one label column", async ({ page }) => {
  await gotoPage(page, "menu");
  await page.getByRole("button", { name: "Base branch" }).click();
  const menu = page.getByRole("menu", { name: "Base branch" });
  await expect(menu.getByRole("menuitemradio", { checked: true })).toHaveCount(0);
  const lefts = await menu
    .locator(":is([role=menuitem], [role=menuitemradio])")
    .evaluateAll((items) =>
      items.map((item) => {
        const walker = document.createTreeWalker(item, NodeFilter.SHOW_TEXT);
        let text = walker.nextNode();
        while (text && !text.textContent?.trim()) text = walker.nextNode();
        const range = document.createRange();
        range.selectNodeContents(text!);
        return Math.round(range.getBoundingClientRect().left);
      }),
    );
  expect(lefts).toHaveLength(3);
  expect(new Set(lefts).size).toBe(1);
});

// A radio tick was 12px wide and an item icon 16px, so beside an icon action
// the radio labels started 4px further left.
test("radio items and an icon action share one label edge", async ({ page }) => {
  await gotoPage(page, "menu");
  await page.getByRole("button", { name: "Sort branches" }).click();
  const lefts = await page
    .getByRole("menu", { name: "Sort branches" })
    .locator(":is([role=menuitem], [role=menuitemradio])")
    .evaluateAll((items) =>
      items.map((item) => {
        const walker = document.createTreeWalker(item, NodeFilter.SHOW_TEXT);
        let text = walker.nextNode();
        while (text && !text.textContent?.trim()) text = walker.nextNode();
        const range = document.createRange();
        range.selectNodeContents(text!);
        return Math.round(range.getBoundingClientRect().left);
      }),
    );
  expect(lefts).toHaveLength(3);
  expect(new Set(lefts).size).toBe(1);
});

async function labelGeometry(page: Page, menuName: string) {
  await page.getByRole("button", { name: menuName }).click();
  const items = page.getByRole("menu", { name: menuName }).getByRole("menuitem");
  return items.evaluateAll((elements) =>
    elements.map((element) => {
      const text = [...element.childNodes].find(
        (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
      );
      if (!text) throw new Error("Missing menu label");
      const range = document.createRange();
      range.selectNodeContents(text);
      return {
        labelLeft: range.getBoundingClientRect().left,
        itemLeft: element.getBoundingClientRect().left,
        paddingLeft: parseFloat(getComputedStyle(element).paddingLeft),
      };
    }),
  );
}

test("one icon indents every label in the menu", async ({ page }) => {
  await gotoPage(page, "menu");
  const [first, ...rest] = await labelGeometry(page, "Task actions");
  expect(first!.labelLeft - first!.itemLeft).toBeGreaterThan(first!.paddingLeft);
  for (const item of rest) expect(item.labelLeft).toBe(first!.labelLeft);
});

test("a menu without icons starts labels at the item padding", async ({ page }) => {
  await gotoPage(page, "menu");
  const geometry = await labelGeometry(page, "Photo actions");
  for (const item of geometry) expect(item.labelLeft - item.itemLeft).toBe(item.paddingLeft);
});

/** Scroll the context target into place and let the scroll event settle, so
 * it cannot land after the menu opens and dismiss it. */
async function placeContextTarget(page: Page, block: ScrollLogicalPosition) {
  const target = page.getByTestId("menu-context-target");
  await target.evaluate(async (el, position) => {
    el.scrollIntoView({ block: position, inline: "end" });
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }, block);
  const box = await target.boundingBox();
  if (!box) throw new Error("Missing context target");
  return { target, box };
}

test("context menu opens at the pointer and returns focus to its target", async ({ page }) => {
  await gotoPage(page, "menu");
  const { target, box } = await placeContextTarget(page, "start");
  const menu = page.getByRole("menu", { name: "File actions" });

  await page.mouse.click(box.x + 20, box.y + 30, { button: "right" });
  const menuBox = await menu.boundingBox();
  if (!menuBox) throw new Error("Missing menu");
  // clientX/clientY are whole pixels; the target box may sit on a fraction.
  expect(Math.abs(menuBox.x - (box.x + 20))).toBeLessThanOrEqual(1);
  expect(Math.abs(menuBox.y - (box.y + 30))).toBeLessThanOrEqual(1);
  await expect(page.getByRole("menuitem", { name: /Rename/ })).toBeFocused();
  // A right-click inside the menu must not open the browser's own menu over it.
  const nativeMenuAllowed = await menu.evaluate((el) =>
    el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true })),
  );
  expect(nativeMenuAllowed).toBe(false);

  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: "Copy path" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(target).toBeFocused();

  await page.mouse.click(box.x + 20, box.y + 30, { button: "right" });
  await page.keyboard.type("c");
  await page.keyboard.press("Enter");
  await expect(menu).toBeHidden();
  await expect(page.getByTestId("menu-last-action")).toHaveText("last action: copy");
  await expect(target).toBeFocused();
});

test("a second right-click moves an open context menu to the new pointer", async ({ page }) => {
  await gotoPage(page, "menu");
  const { box } = await placeContextTarget(page, "start");
  const menu = page.getByRole("menu", { name: "File actions" });
  await page.mouse.click(box.x + 20, box.y + 30, { button: "right" });
  await expect(menu).toBeVisible();

  await page.mouse.click(box.x + 6, box.y + 8, { button: "right" });
  await expect(menu).toBeVisible();
  await expect
    .poll(async () => {
      const menuBox = await menu.boundingBox();
      if (!menuBox) return false;
      return Math.abs(menuBox.x - (box.x + 6)) <= 1 && Math.abs(menuBox.y - (box.y + 8)) <= 1;
    })
    .toBe(true);
  await expect(page.getByRole("menuitem", { name: /Rename/ })).toBeFocused();
});

test("an item that moves focus keeps it after the menu closes", async ({ page }) => {
  await gotoPage(page, "menu");
  const { box } = await placeContextTarget(page, "start");
  await page.mouse.click(box.x + 20, box.y + 30, { button: "right" });
  await page.getByRole("menuitem", { name: /Rename/ }).click();
  await expect(page.getByRole("menu", { name: "File actions" })).toBeHidden();
  await expect(page.getByRole("textbox", { name: "File name" })).toBeFocused();
});

test("context menu shows trailing text at the item's right edge", async ({ page }) => {
  await gotoPage(page, "menu");
  const { box } = await placeContextTarget(page, "start");
  await page.mouse.click(box.x + 20, box.y + 30, { button: "right" });
  const rename = page.getByRole("menuitem", { name: /Rename/ });
  const item = await rename.boundingBox();
  const trailing = await rename.getByText("F2").boundingBox();
  const paddingRight = await rename.evaluate((el) => parseFloat(getComputedStyle(el).paddingRight));
  if (!item || !trailing) throw new Error("Missing menu geometry");
  expect(
    Math.abs(trailing.x + trailing.width - (item.x + item.width - paddingRight)),
  ).toBeLessThanOrEqual(1);
});

test("a shortcut hint is announced as a key shortcut, not as part of the item's name", async ({
  page,
}) => {
  await gotoPage(page, "menu");
  const { box } = await placeContextTarget(page, "start");
  await page.mouse.click(box.x + 20, box.y + 30, { button: "right" });
  const rename = page.getByRole("menuitem", { name: "Rename", exact: true });
  await expect(rename).toHaveAttribute("aria-keyshortcuts", "F2");
  await expect(rename.getByText("F2")).toBeVisible();
});

test("context menu stays inside the viewport and closes when the page scrolls", async ({
  page,
}) => {
  await gotoPage(page, "menu");
  const viewport = page.viewportSize();
  if (!viewport) throw new Error("Missing viewport");
  const { box } = await placeContextTarget(page, "end");
  await page.mouse.click(box.x + box.width - 2, box.y + box.height - 2, { button: "right" });
  const menu = page.getByRole("menu", { name: "File actions" });
  const menuBox = await menu.boundingBox();
  if (!menuBox) throw new Error("Missing menu");
  expect(menuBox.x + menuBox.width).toBeLessThanOrEqual(viewport.width);
  expect(menuBox.y + menuBox.height).toBeLessThanOrEqual(viewport.height);

  await page.mouse.move(box.x + 4, box.y + 4);
  await page.mouse.wheel(0, -200);
  await expect(menu).toBeHidden();
});

test("a long menu grows to 80% of the viewport before it scrolls", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await gotoPage(page, "menu");
  const menu = page.getByRole("menu", { name: "Workflows" });
  const size = () => menu.evaluate((el) => ({ client: el.clientHeight, scroll: el.scrollHeight }));

  await page.getByRole("button", { name: "Run workflow" }).click();
  const tall = await size();
  expect(tall.client).toBeGreaterThan(360);
  expect(tall.scroll).toBeLessThanOrEqual(tall.client);
  await page.keyboard.press("Escape");

  await page.setViewportSize({ width: 1280, height: 400 });
  await page.getByRole("button", { name: "Run workflow" }).click();
  const short = await size();
  expect(short.client).toBeLessThanOrEqual(400 * 0.8);
  expect(short.scroll).toBeGreaterThan(short.client);
});

test("an app class rule can lift the menu height cap", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 400 });
  await gotoPage(page, "menu");
  await page.evaluate(async () => {
    const { mount } = await import("/node_modules/.vite/deps/svelte.js");
    const { default: DetachedMenu } = await import("/tests/browser/fixtures/DetachedMenu.svelte");
    document.body.replaceChildren();
    mount(DetachedMenu, { target: document.body });
  });
  const menu = page.getByRole("menu", { name: "Detached" });
  await expect(menu.getByRole("menuitem", { name: "Item 30" })).toBeAttached();
  const size = await menu.evaluate((el) => ({ client: el.clientHeight, scroll: el.scrollHeight }));
  expect(size.client).toBeGreaterThan(400);
  expect(size.scroll).toBeLessThanOrEqual(size.client);
});

test("only the focused item is filled when the pointer rests on another", async ({ page }) => {
  await gotoPage(page, "menu");
  await page.getByRole("button", { name: "Task actions" }).click();
  const move = page.getByRole("menuitem", { name: "Move issue" });
  const remove = page.getByRole("menuitem", { name: "Delete issue" });
  await move.hover();
  await expect(move).toBeFocused();
  const fill = await move.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(fill).not.toBe("rgba(0, 0, 0, 0)");

  await page.keyboard.press("End");
  await expect(remove).toBeFocused();
  await expect(remove).toHaveCSS("background-color", fill);
  await expect(move).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
});

test("a disabled menu item stays at full opacity in muted ink", async ({ page }) => {
  await gotoPage(page, "menu");
  await page.getByRole("button", { name: "Task actions" }).click();
  const archive = page.getByRole("menuitem", { name: "Archive issue" });
  const move = page.getByRole("menuitem", { name: "Move issue" });

  await expect(archive).toHaveCSS("opacity", "1");
  await expect(archive).toHaveCSS("color", await resolvedStyle(page, "color", "var(--text-muted)"));
  // Still a step below an enabled item, so it reads as unavailable.
  await page.mouse.move(0, 0);
  await archive.focus();
  const enabledInk = await move.evaluate((el) => getComputedStyle(el).color);
  expect(enabledInk).not.toBe(await archive.evaluate((el) => getComputedStyle(el).color));
});

test("a checked item is a menuitemcheckbox that toggles its state and stays open", async ({
  page,
}) => {
  await gotoPage(page, "menu");
  await page.getByRole("button", { name: "Columns" }).click();
  const author = page.getByRole("menuitemcheckbox", { name: "Author" });
  const labels = page.getByRole("menuitemcheckbox", { name: "Labels" });
  await expect(author).toHaveAttribute("aria-checked", "true");
  await expect(labels).toHaveAttribute("aria-checked", "false");

  await labels.click();
  await expect(labels).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("menu", { name: "Columns" })).toBeVisible();

  // Plain items keep the menuitem role.
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Task actions" }).click();
  await expect(page.getByRole("menuitem", { name: "Move issue" })).toBeVisible();
  await expect(page.getByRole("menuitemcheckbox")).toHaveCount(0);
});

test("opening and closing a menu leaves the page's scroll where it was", async ({ page }) => {
  await gotoPage(page, "menu");
  const body = page.locator(".content__body");
  const trigger = page.getByRole("button", { name: "Task actions" }).first();
  // Room to scroll, and a scroll padding as a sticky header gives a page: the
  // trigger is on screen but inside the padding, where focus() would scroll.
  await body.evaluate((scroller) => {
    const room = document.createElement("div");
    room.style.height = "3000px";
    scroller.append(room);
    scroller.style.scrollPaddingTop = "320px";
  });
  await trigger.evaluate((element) => {
    const scroller = element.closest<HTMLElement>(".content__body")!;
    scroller.scrollTop +=
      element.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 60;
  });
  const before = await body.evaluate((scroller) => scroller.scrollTop);
  expect(before).toBeGreaterThan(0);

  // From the keyboard: Playwright's click scrolls the trigger into view
  // itself, past the scroll padding, before the menu does anything.
  await trigger.evaluate((element) => element.focus({ preventScroll: true }));
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu", { name: "Task actions" })).toBeVisible();
  await expect(page.getByRole("menuitem").first()).toBeFocused();
  expect(await body.evaluate((scroller) => scroller.scrollTop)).toBe(before);

  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu", { name: "Task actions" })).toHaveCount(0);
  await expect(trigger).toBeFocused();
  expect(await body.evaluate((scroller) => scroller.scrollTop)).toBe(before);
});

test("arrow keys keep the focused item in view inside a long menu", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 400 });
  await gotoPage(page, "menu");
  const trigger = page.getByRole("button", { name: "Run workflow" });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const menu = page.getByRole("menu", { name: "Workflows" });
  await expect(menu).toBeVisible();
  await page.keyboard.press("End");
  const last = menu.getByRole("menuitem").last();
  await expect(last).toBeFocused();
  const [item, list] = await Promise.all([last.boundingBox(), menu.boundingBox()]);
  expect(item!.y + item!.height).toBeLessThanOrEqual(list!.y + list!.height + 1);
  expect(item!.y).toBeGreaterThanOrEqual(list!.y - 1);
});

test("one class of the app's own sets or lifts the menu's height limit", async ({ page }) => {
  await gotoPage(page, "menu");
  // First in the document, so only a stronger rule could win, not a later one.
  await page.evaluate(() => {
    const style = document.createElement("style");
    style.textContent = `
      .app-short { max-height: 120px; }
      .app-uncapped { max-height: none; }`;
    document.head.prepend(style);
  });
  const menu = page.getByRole("menu", { name: "Model" });
  for (const [className, limit] of [
    ["", "640px"],
    ["app-short", "120px"],
    ["app-uncapped", "none"],
  ] as const) {
    await page.evaluate(async (className) => {
      const [{ mount }, { default: Fixture }] = await Promise.all([
        import("/node_modules/.vite/deps/svelte.js"),
        import("/tests/browser/fixtures/ZoomedMenu.svelte"),
      ]);
      const host = document.createElement("div");
      document.body.replaceChildren(host);
      const props = { onchange: () => {}, extraModels: 60, class: className };
      mount(Fixture, { target: host, props });
    }, className);
    await page.getByRole("button", { name: /^Model/ }).click();
    await expect(menu).toHaveCSS("max-height", limit);
  }
  // Every row fits without scrolling once the limit is gone.
  expect(await menu.evaluate((node) => node.scrollHeight - node.clientHeight)).toBe(0);
});

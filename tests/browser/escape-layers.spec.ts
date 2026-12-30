import { expect, test, type Page } from "@playwright/test";
import { gotoPage } from "./helpers.js";

// Overlays and popovers share one stack: Escape reaches only the layer that
// opened last, whatever kind it is and wherever it sits in the markup.

async function openDrawer(page: Page) {
  await gotoPage(page, "detail-drawer");
  await page.getByRole("button", { name: "Open stacked drawer" }).click();
  const drawer = page.getByRole("dialog", { name: "Stacked layers" });
  await expect(drawer).toBeVisible();
  return drawer;
}

// An Escape that an input method uses to cancel its candidate list. Chrome
// marks it isComposing; Safari ends composition first and sends it with
// isComposing false and the IME keyCode 229.
async function imeEscape(page: Page, kind: "composing" | "keyCode229") {
  await page.evaluate(async (kind) => {
    const event = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
      isComposing: kind === "composing",
    });
    if (kind === "keyCode229") Object.defineProperty(event, "keyCode", { value: 229 });
    (document.activeElement ?? document.body).dispatchEvent(event);
    // Let a close render before the caller checks the layer is still there.
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }, kind);
}

test("a modal opened over a drawer closes before the drawer", async ({ page }) => {
  const drawer = await openDrawer(page);
  await page.getByRole("button", { name: "Confirm over drawer" }).click();
  const modal = page.getByRole("dialog", { name: "Outer confirm" });
  await expect(modal).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(modal).toBeHidden();
  await expect(drawer).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
});

test("holding Escape closes one layer", async ({ page }) => {
  const drawer = await openDrawer(page);
  await page.getByRole("button", { name: "Confirm over drawer" }).click();
  const modal = page.getByRole("dialog", { name: "Outer confirm" });
  await expect(modal).toBeVisible();

  // A second down without an up is a repeat, as from a held key.
  await page.keyboard.down("Escape");
  await expect(modal).toBeHidden();
  await page.keyboard.down("Escape");
  await page.keyboard.down("Escape");
  await page.keyboard.up("Escape");
  await expect(drawer).toBeVisible();

  // The last layer's repeats do not reach the app's own Escape shortcut, but
  // the next press does.
  await page.evaluate(() => {
    document.body.dataset["escapes"] = "0";
    window.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      document.body.dataset["escapes"] = String(Number(document.body.dataset["escapes"]) + 1);
    });
  });
  await page.keyboard.down("Escape");
  await expect(drawer).toBeHidden();
  await page.keyboard.down("Escape");
  await page.keyboard.up("Escape");
  await expect(page.locator("body")).toHaveAttribute("data-escapes", "0");
  await page.keyboard.press("Escape");
  await expect(page.locator("body")).toHaveAttribute("data-escapes", "1");
});

test("a modal rendered inside a drawer closes on its own", async ({ page }) => {
  const drawer = await openDrawer(page);
  await page.getByRole("button", { name: "Confirm inside drawer" }).click();
  const modal = page.getByRole("dialog", { name: "Inner confirm" });
  await expect(modal).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(modal).toBeHidden();
  await expect(drawer).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
});

test("a modal that mounts with its drawer still closes first", async ({ page }) => {
  // Svelte mounts the modal before the drawer around it.
  await gotoPage(page, "detail-drawer");
  await page.getByRole("button", { name: "Open confirm in a new drawer" }).click();
  const drawer = page.getByRole("dialog", { name: "Stacked layers" });
  const modal = page.getByRole("dialog", { name: "Inner confirm" });
  await expect(modal).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(modal).toBeHidden();
  await expect(drawer).toBeVisible();
});

test("a modal opened over an open menu closes before the menu", async ({ page }) => {
  const drawer = await openDrawer(page);
  await drawer.getByRole("button", { name: "Actions" }).click();
  const menu = page.getByRole("menu", { name: "Drawer actions" });
  await expect(menu).toBeVisible();

  // Opened without a press, as a keyboard shortcut would, so the menu has
  // no outside press to close on.
  await page.getByRole("button", { name: "Confirm over drawer" }).dispatchEvent("click");
  const modal = page.getByRole("dialog", { name: "Outer confirm" });
  await expect(modal).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(modal).toBeHidden();
  await expect(menu).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(drawer).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
});

for (const kind of ["composing", "keyCode229"] as const) {
  test(`an input method's Escape (${kind}) closes no layer`, async ({ page }) => {
    const drawer = await openDrawer(page);
    await drawer.getByRole("button", { name: "Actions" }).click();
    const menu = page.getByRole("menu", { name: "Drawer actions" });
    await expect(menu).toBeVisible();

    await imeEscape(page, kind);
    await expect(menu).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();

    await imeEscape(page, kind);
    await expect(drawer).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
  });
}

test("Escape that clears a SearchInput leaves a native dialog around it open", async ({ page }) => {
  await gotoPage(page, "text-input");
  await page.evaluate(async () => {
    const [{ mount }, { default: SearchInput }] = await Promise.all([
      import("/node_modules/.vite/deps/svelte.js"),
      import("/src/lib/components/SearchInput.svelte"),
    ]);
    const dialog = document.createElement("dialog");
    dialog.setAttribute("aria-label", "Native dialog");
    document.body.append(dialog);
    mount(SearchInput, { target: dialog, props: { value: "", ariaLabel: "Search repos" } });
    dialog.showModal();
  });
  const dialog = page.getByRole("dialog", { name: "Native dialog" });
  const field = page.getByRole("searchbox", { name: "Search repos" });

  await field.fill("kit");
  await page.keyboard.down("Escape");
  await expect(field).toHaveValue("");
  await expect(dialog).toBeVisible();
  // Still held down.
  await page.keyboard.down("Escape");
  await page.keyboard.up("Escape");
  await expect(dialog).toBeVisible();

  await field.press("Escape");
  await expect(dialog).toBeHidden();
});

test("holding Escape to close a dialog keeps the text of the search field behind it", async ({
  page,
}) => {
  await gotoPage(page, "text-input");
  await page.evaluate(async () => {
    const [{ mount }, { default: Fixture }] = await Promise.all([
      import("/node_modules/.vite/deps/svelte.js"),
      import("/tests/browser/fixtures/SearchThenDialog.svelte"),
    ]);
    mount(Fixture, { target: document.body });
  });
  const field = page.getByRole("searchbox", { name: "Search issues" });
  const dialog = page.getByRole("dialog", { name: "Saved searches" });
  await field.fill("crash");
  await field.press("F2");
  await expect(dialog).toBeVisible();

  await page.keyboard.down("Escape");
  await expect(dialog).toBeHidden();
  await expect(field).toBeFocused();
  await page.keyboard.down("Escape");
  await page.keyboard.up("Escape");
  await expect(field).toHaveValue("crash");
  await page.keyboard.press("Escape");
  await expect(field).toHaveValue("");
});

test("holding Escape to close a dialog over the command palette keeps its query", async ({
  page,
}) => {
  await gotoPage(page, "command-palette");
  await page
    .getByRole("button", { name: /Open palette/ })
    .first()
    .click();
  const field = page.locator(".kit-command-palette input");
  await field.fill("theme");
  await page.evaluate(async () => {
    const [{ mountReactive }, { default: Fixture }] = await Promise.all([
      import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
      import("/tests/browser/fixtures/ShortcutDialog.svelte"),
    ]);
    mountReactive(Fixture, document.body, {});
  });
  await field.press("F2");
  const dialog = page.getByRole("dialog", { name: "Shortcut dialog" });
  await expect(dialog).toBeVisible();

  await page.keyboard.down("Escape");
  await expect(dialog).toBeHidden();
  await expect(field).toBeFocused();
  await page.keyboard.down("Escape");
  await page.keyboard.up("Escape");
  await expect(field).toHaveValue("theme");
  await page.keyboard.press("Escape");
  await expect(field).toHaveValue("");
});

for (const kind of ["popover", "menu"] as const) {
  test(`a ${kind} closed while it opens leaves no error and no layer`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await gotoPage(page, "popover");
    const claimed = await page.evaluate(async (kind) => {
      const [{ mountReactive }, { default: Fixture }] = await Promise.all([
        import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
        import("/tests/browser/fixtures/ClosedWhileOpening.svelte"),
      ]);
      const mounted = mountReactive(Fixture, document.body, { kind });
      // The panel is placed a few microtasks after it opens. Close at each one.
      for (let steps = 0; steps < 12; steps++) {
        mounted.update({ open: true });
        for (let i = 0; i < steps; i++) await Promise.resolve();
        mounted.update({ open: false });
        await new Promise((resolve) => setTimeout(resolve));
      }
      const escape = new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      });
      document.body.dispatchEvent(escape);
      return escape.defaultPrevented;
    }, kind);
    expect(errors).toEqual([]);
    expect(claimed).toBe(false);
  });
}

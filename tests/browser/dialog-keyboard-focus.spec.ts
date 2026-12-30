import { expect, test, type Page } from "@playwright/test";
import { gotoPage } from "./helpers.js";

// The keyboard stays in an open dialog: its scroll keys reach the text, and
// focus does not drop to the page when the focused control is replaced.

async function mountDialog(
  page: Page,
  fixture: "StepsDialog" | "LongTextDialog",
  surface: "modal" | "drawer",
): Promise<void> {
  await gotoPage(page, "modal");
  await page.evaluate(
    async ({ fixture, surface }) => {
      const [{ mount }, { default: Fixture }] = await Promise.all([
        import("/node_modules/.vite/deps/svelte.js"),
        fixture === "StepsDialog"
          ? import("/tests/browser/fixtures/StepsDialog.svelte")
          : import("/tests/browser/fixtures/LongTextDialog.svelte"),
      ]);
      const host = document.createElement("div");
      document.querySelector(".content__heading")!.after(host);
      mount(Fixture, { target: host, props: { surface } });
    },
    { fixture, surface },
  );
}

for (const surface of ["modal", "drawer"] as const) {
  test(`${surface}: the scroll keys move a long text without a Tab first`, async ({ page }) => {
    await mountDialog(page, "LongTextDialog", surface);
    await page.getByRole("button", { name: "Open terms" }).press("Enter");
    const dialog = page.getByRole("dialog", { name: "Terms" });
    await expect(dialog.getByText("The long text.")).toBeAttached();
    await expect(dialog).toBeFocused();
    const top = () =>
      dialog.getByText("The long text.").evaluate((text) => text.parentElement!.scrollTop);

    await page.keyboard.press("PageDown");
    await expect.poll(top).toBeGreaterThan(100);
    await page.keyboard.press("Home");
    await expect.poll(top).toBe(0);
    await page.keyboard.press("Space");
    await expect.poll(top).toBeGreaterThan(100);

    // Tab goes on into the text.
    await page.keyboard.press("Tab");
    await expect(dialog.getByRole("link", { name: "summary" })).toBeFocused();
  });

  test(`${surface}: the dialog takes focus when the focused button is replaced`, async ({
    page,
  }) => {
    await mountDialog(page, "StepsDialog", surface);
    await page.getByRole("button", { name: "Open steps" }).press("Enter");
    const dialog = page.getByRole("dialog", { name: "Steps" });
    await dialog.getByRole("button", { name: "Next" }).press("Enter");
    await expect(dialog.getByRole("button", { name: "Finish" })).toBeVisible();
    await expect(dialog).toBeFocused();

    await page.keyboard.press("Tab");
    await expect(dialog.getByRole("button", { name: "Finish" })).toBeFocused();
    await expect(page.locator("[data-kit-focus-guard]")).toHaveCount(2);
  });
}

test("Tab goes on from a row that was removed, in both directions", async ({ page }) => {
  await mountDialog(page, "StepsDialog", "modal");
  await page.getByRole("button", { name: "Open steps" }).press("Enter");
  const dialog = page.getByRole("dialog", { name: "Steps" });
  const remove = (row: string) => dialog.getByRole("button", { name: `Remove ${row}` });

  await remove("two").press("Enter");
  await expect(dialog).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(remove("three")).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(dialog).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(remove("one")).toBeFocused();
});

test("Tab goes on from a removed row when its neighbors leave as well", async ({ page }) => {
  await mountDialog(page, "StepsDialog", "modal");
  await page.getByRole("button", { name: "Open steps" }).press("Enter");
  const dialog = page.getByRole("dialog", { name: "Steps" });
  const remove = (row: string) => dialog.getByRole("button", { name: `Remove ${row}` });

  await remove("two").press("Enter");
  await expect(dialog).toBeFocused();
  await remove("one").evaluate((button) => (button as HTMLButtonElement).click());
  await expect(remove("one")).toHaveCount(0);
  await page.keyboard.press("Tab");
  await expect(remove("three")).toBeFocused();
});

for (const [key, row] of [
  ["Tab", "three"],
  ["Shift+Tab", "one"],
] as const) {
  test(`${key} goes on from a removed row after scrolling`, async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 200 });
    await mountDialog(page, "StepsDialog", "modal");
    await page.getByRole("button", { name: "Open steps" }).press("Enter");
    const dialog = page.getByRole("dialog", { name: "Steps" });
    await dialog.getByRole("button", { name: "Remove two" }).press("Enter");
    await expect(dialog).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(dialog.locator(".kit-modal-body")).toBeFocused();
    await page.keyboard.press(key);
    await expect(dialog.getByRole("button", { name: `Remove ${row}` })).toBeFocused();
  });
}

test("the dialog takes focus when its scrolled part is replaced after a row left", async ({
  page,
}) => {
  await gotoPage(page, "modal");
  await page.evaluate(async () => {
    const { trapFocus } = await import("/src/lib/utils/focus-trap.ts");
    const surface = document.createElement("div");
    surface.tabIndex = -1;
    surface.id = "surface";
    surface.style.cssText = "position: fixed; inset: 0";
    const list = `<div class="list" style="height: 80px; overflow-y: auto">
      <button>One</button><button>Two</button><p style="height: 900px"></p></div>`;
    surface.innerHTML = `<button>Close</button>${list}`;
    document.body.append(surface);
    trapFocus(surface);
    surface.querySelector<HTMLElement>(".list button")!.focus();
    surface.querySelector(".list button")!.remove();
  });
  const surface = page.locator("#surface");
  await expect(surface).toBeFocused();
  await page.keyboard.press("PageDown");
  await expect(surface.locator(".list")).toBeFocused();
  await surface.locator(".list").evaluate((list) => list.replaceWith(list.cloneNode(true)));
  await expect(surface).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(surface.getByRole("button", { name: "Two" })).toBeFocused();
});

test("Tab goes on from a removed row in an overlay that keeps its keys", async ({ page }) => {
  await mountDialog(page, "StepsDialog", "modal");
  await page.getByRole("button", { name: "Open steps" }).press("Enter");
  const dialog = page.getByRole("dialog", { name: "Steps" });
  await page
    .locator(".kit-modal-overlay")
    .evaluate((overlay) => overlay.addEventListener("keydown", (event) => event.stopPropagation()));
  await dialog.getByRole("button", { name: "Remove two" }).focus();
  await page.keyboard.press("Space");
  await expect(dialog).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("button", { name: "Remove three" })).toBeFocused();
});

test("focus that the app moves on a scroll key stays there", async ({ page }) => {
  await gotoPage(page, "modal");
  await page.getByRole("button", { name: "Open tall modal" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeFocused();
  await page.evaluate(() =>
    window.addEventListener("keydown", (event) => {
      if (event.key !== "End") return;
      document.querySelector<HTMLElement>(".kit-modal-footer button")!.focus();
    }),
  );
  await page.keyboard.press("End");
  await expect(dialog.locator(".kit-modal-footer button").first()).toBeFocused();
});

test("Tab starts at the top when the list of the removed row is hidden", async ({ page }) => {
  await mountDialog(page, "StepsDialog", "modal");
  await page.getByRole("button", { name: "Open steps" }).press("Enter");
  const dialog = page.getByRole("dialog", { name: "Steps" });
  await dialog.getByRole("button", { name: "Remove two" }).press("Enter");
  await expect(dialog).toBeFocused();
  await dialog.locator("ul").evaluate((list) => list.setAttribute("hidden", ""));
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("button", { name: "Next" })).toBeFocused();
  await expect(page.locator("[data-kit-focus-guard]")).toHaveCount(2);
});

test("a dialog inside an open drawer keeps the focus, and Escape gives it back", async ({
  page,
}) => {
  await gotoPage(page, "modal");
  await page.evaluate(async () => {
    const [{ mount }, { default: Fixture }, { trapFocus }] = await Promise.all([
      import("/node_modules/.vite/deps/svelte.js"),
      import("/tests/browser/fixtures/StepsDialog.svelte"),
      import("/src/lib/utils/focus-trap.ts"),
    ]);
    const drawer = document.createElement("div");
    drawer.tabIndex = -1;
    document.body.append(drawer);
    trapFocus(drawer);
    mount(Fixture, { target: drawer, props: { surface: "modal" } });
  });
  await page.getByRole("button", { name: "Open steps" }).press("Enter");
  const dialog = page.getByRole("dialog", { name: "Steps" });
  await dialog.getByRole("button", { name: "Next" }).press("Enter");
  await expect(dialog).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Open steps" })).toBeFocused();
});

test("a dialog scrolls although the page around it can scroll", async ({ page }) => {
  await gotoPage(page, "modal");
  await page.getByRole("button", { name: "Open tall modal" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeFocused();
  await page.keyboard.press("PageDown");
  await expect
    .poll(() => dialog.locator(".kit-modal-body").evaluate((body) => body.scrollTop))
    .toBeGreaterThan(0);
});

test("a scroll key does not reach an editor", async ({ page }) => {
  await gotoPage(page, "modal");
  await page.evaluate(async () => {
    const { trapFocus } = await import("/src/lib/utils/focus-trap.ts");
    const surface = document.createElement("div");
    surface.tabIndex = -1;
    surface.id = "surface";
    surface.style.cssText = "position: fixed; inset: 0";
    surface.innerHTML = `<div id="editor" contenteditable="true" style="height: 80px; overflow-y: auto">
      <p style="height: 900px">Draft</p></div>`;
    document.body.append(surface);
    trapFocus(surface);
  });
  await page.keyboard.press("Space");
  await expect(page.locator("#surface")).toBeFocused();
  expect((await page.locator("#editor").textContent())!.trim()).toBe("Draft");
});

test("an app that uses a scroll key itself keeps the focus on the dialog", async ({ page }) => {
  await mountDialog(page, "LongTextDialog", "drawer");
  await page.getByRole("button", { name: "Open terms" }).press("Enter");
  const dialog = page.getByRole("dialog", { name: "Terms" });
  await expect(dialog.getByText("The long text.")).toBeAttached();
  // Added after the dialog opened, as the content of a dialog can do.
  await page.evaluate(() =>
    window.addEventListener("keydown", (event) => {
      if (event.key === "ArrowDown") event.preventDefault();
    }),
  );
  await page.keyboard.press("ArrowDown");
  await expect(dialog).toBeFocused();
});

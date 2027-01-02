import { expect, test, type Page } from "@playwright/test";
import { gotoPage } from "./helpers.js";

type Component = "SelectDropdown" | "Typeahead" | "Menu" | "FilterDropdown";

// Mounts one control alone in a fixed, CSS-zoomed box at the bottom-right
// of the viewport, where an unzoomed-coordinate bug pushes the menu off
// screen.
async function mountZoomed(
  page: Page,
  component: Component,
  zoom: number,
  extraModels = 0,
): Promise<void> {
  await gotoPage(page, "typeahead");
  await page.evaluate(
    async ({ component, zoom, extraModels }) => {
      const { mount } = await import("/node_modules/.vite/deps/svelte.js");
      document.body.replaceChildren();
      const target = document.createElement("div");
      target.id = "zoomed-control";
      target.style.cssText = `position:fixed;right:24px;bottom:24px;width:240px;zoom:${zoom}`;
      document.body.append(target);
      const select = (value: string) => {
        target.dataset["value"] = value;
      };
      if (component === "Menu") {
        const { default: ZoomedMenu } = await import("/tests/browser/fixtures/ZoomedMenu.svelte");
        mount(ZoomedMenu, { target, props: { onchange: select, extraModels } });
      } else if (component === "FilterDropdown") {
        const { default: FilterDropdown } =
          await import("/src/lib/components/FilterDropdown.svelte");
        mount(FilterDropdown, {
          target,
          props: {
            label: "Model",
            sections: [
              {
                items: ["balanced", "deep"].map((value) => ({
                  id: value,
                  label: value === "deep" ? "Deep" : "Balanced",
                  active: value === "balanced",
                  closeOnSelect: true,
                  onSelect: () => select(value),
                })),
              },
            ],
          },
        });
      } else if (component === "SelectDropdown") {
        const { default: SelectDropdown } =
          await import("/src/lib/components/SelectDropdown.svelte");
        mount(SelectDropdown, {
          target,
          props: {
            title: "Model",
            value: "balanced",
            onchange: select,
            options: [
              { value: "balanced", label: "Balanced" },
              { value: "deep", label: "Deep" },
            ],
          },
        });
      } else {
        const { default: Typeahead } = await import("/src/lib/components/Typeahead.svelte");
        mount(Typeahead, {
          target,
          props: {
            value: "balanced",
            onselect: select,
            placeholder: "Model",
            triggerPrefix: "Model:",
            fallbackLabel: "",
            options: [
              { name: "balanced", label: "Balanced" },
              { name: "deep", label: "Deep" },
            ],
          },
        });
      }
    },
    { component, zoom, extraModels },
  );
}

function trigger(page: Page, component: Component) {
  if (component === "SelectDropdown") return page.getByRole("combobox");
  if (component === "Menu") return page.getByRole("button", { name: "Model: balanced" });
  if (component === "FilterDropdown") return page.getByRole("button", { name: "Model" });
  return page.getByRole("button", { name: /Balanced/ });
}

function menu(page: Page, component: Component) {
  if (component === "Typeahead") return page.locator(".kit-typeahead__panel");
  if (component === "Menu") return page.getByRole("menu", { name: "Model" });
  if (component === "FilterDropdown") return page.locator(".kit-filter-dropdown__panel");
  return page.getByRole("listbox");
}

function choice(page: Page, component: Component) {
  if (component === "FilterDropdown")
    return page.getByRole("button", { name: "Deep", exact: true });
  return component === "Menu"
    ? page.getByRole("menuitemradio", { name: "Deep", exact: true })
    : page.getByRole("option", { name: "Deep", exact: true });
}

for (const component of ["SelectDropdown", "Typeahead", "Menu", "FilterDropdown"] as const) {
  for (const zoom of [0.75, 1.3]) {
    test(`${component} stays aligned and selectable at CSS zoom ${zoom}`, async ({ page }) => {
      await mountZoomed(page, component, zoom);
      const control = trigger(page, component);
      const triggerBounds = await control.boundingBox();
      await control.click();
      await expect(menu(page, component)).toBeVisible();
      const menuBounds = await menu(page, component).boundingBox();
      if (!triggerBounds || !menuBounds) throw new Error("Control did not render");
      expect(Math.abs(menuBounds.x - triggerBounds.x)).toBeLessThan(2);
      expect(menuBounds.y).toBeGreaterThanOrEqual(0);
      expect(menuBounds.y + menuBounds.height).toBeLessThanOrEqual(triggerBounds.y + 1);
      expect(menuBounds.x + menuBounds.width).toBeLessThanOrEqual(1280);
      await choice(page, component).click();
      await expect(page.locator("#zoomed-control")).toHaveAttribute("data-value", "deep");
    });
  }

  // WebKit's Linux ports do not implement Element.currentCSSZoom. The menu
  // must still take the trigger's width and position instead of collapsing
  // to its content when the property reads undefined.
  test(`${component} keeps its width and position without currentCSSZoom`, async ({ page }) => {
    await page.addInitScript(() => {
      delete (Element.prototype as { currentCSSZoom?: number }).currentCSSZoom;
    });
    await mountZoomed(page, component, 1);
    expect(await page.evaluate(() => "currentCSSZoom" in Element.prototype)).toBe(false);
    const control = trigger(page, component);
    const triggerBounds = await control.boundingBox();
    await control.click();
    await expect(menu(page, component)).toBeVisible();
    const menuBounds = await menu(page, component).boundingBox();
    if (!triggerBounds || !menuBounds) throw new Error("Control did not render");
    expect(Math.abs(menuBounds.x - triggerBounds.x)).toBeLessThan(2);
    expect(menuBounds.width).toBeGreaterThanOrEqual(triggerBounds.width - 1);
    expect(menuBounds.y + menuBounds.height).toBeLessThanOrEqual(triggerBounds.y + 1);
    await choice(page, component).click();
    await expect(page.locator("#zoomed-control")).toHaveAttribute("data-value", "deep");
  });
}

for (const zoom of [0.75, 1.3]) {
  test(`a long Menu stays inside the viewport at CSS zoom ${zoom}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await mountZoomed(page, "Menu", zoom, 40);
    await trigger(page, "Menu").click();
    const panel = menu(page, "Menu");
    await expect(panel).toBeVisible();
    const bounds = await panel.boundingBox();
    if (!bounds) throw new Error("Menu did not render");
    expect(bounds.y).toBeGreaterThanOrEqual(0);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(800);
    expect(bounds.height).toBeLessThanOrEqual(800 * 0.8 + 1);
    await panel.getByRole("menuitemradio", { name: "model-40" }).click();
    await expect(page.locator("#zoomed-control")).toHaveAttribute("data-value", "model-40");
  });
}

// Keyboard focus scrolls only the menu's own list, which measures in zoomed
// pixels but scrolls in unzoomed ones.
test("a zoomed, overflowing Menu keeps the focused item in view from the keyboard", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 400 });
  await mountZoomed(page, "Menu", 0.75, 40);
  const list = menu(page, "Menu");
  const inView = (item: ReturnType<typeof page.getByRole>) =>
    Promise.all([item.boundingBox(), list.boundingBox()]).then(
      ([box, view]) => box!.y >= view!.y - 1 && box!.y + box!.height <= view!.y + view!.height + 1,
    );
  const items = list.getByRole("menuitemradio");

  await trigger(page, "Menu").focus();
  await page.keyboard.press("Enter");
  await expect(list).toBeVisible();
  expect(await list.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  await page.keyboard.press("End");
  await expect(items.last()).toBeFocused();
  expect(await inView(items.last())).toBe(true);
  await page.keyboard.press("Home");
  await expect(items.first()).toBeFocused();
  expect(await inView(items.first())).toBe(true);

  await page.keyboard.press("Escape");
  await expect(list).toHaveCount(0);
  await page.keyboard.press("ArrowUp");
  await expect(items.last()).toBeFocused();
  expect(await inView(items.last())).toBe(true);
});

test("a Menu scrolled sideways brings the focused item's start back into view", async ({
  page,
}) => {
  await mountZoomed(page, "Menu", 1, 6);
  const list = menu(page, "Menu");
  await trigger(page, "Menu").focus();
  await page.keyboard.press("Enter");
  await expect(list).toBeVisible();
  // A label longer than the menu is wide makes the list scroll sideways.
  await list.evaluate((element) => {
    const label = element.querySelectorAll('[role="menuitemradio"]')[3]!;
    label.append(" with a very long name that runs well past the edge of the menu");
    element.scrollLeft = element.scrollWidth;
  });
  expect(await list.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
  await page.keyboard.press("ArrowDown");
  const focused = list.locator(":focus");
  const [box, view] = await Promise.all([focused.boundingBox(), list.boundingBox()]);
  expect(box!.x).toBeGreaterThanOrEqual(view!.x - 1);
});

for (const kind of ["DatePicker", "DateRangePicker"] as const) {
  test(`${kind} stays inside a 360px window at CSS zoom 1.25`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await gotoPage(page, "typeahead");
    await page.evaluate(async (kind) => {
      const { mount } = await import("/node_modules/.vite/deps/svelte.js");
      document.body.replaceChildren();
      document.documentElement.style.zoom = "1.25";
      const target = document.createElement("div");
      target.style.cssText = "padding:16px";
      document.body.append(target);
      if (kind === "DatePicker") {
        const { default: DatePicker } = await import("/src/lib/components/DatePicker.svelte");
        mount(DatePicker, {
          target,
          props: { value: "2026-06-15", onchange: () => {} },
        });
      } else {
        const { default: DateRangePicker } =
          await import("/src/lib/components/DateRangePicker.svelte");
        mount(DateRangePicker, {
          target,
          props: {
            selection: { mode: "relative", days: 7 },
            onSelect: () => {},
          },
        });
      }
    }, kind);

    const button = page.locator("button").first();
    await button.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    const bounds = await dialog.boundingBox();
    if (!bounds) throw new Error(`${kind} dialog did not render`);
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(360.5);
    expect(bounds.y).toBeGreaterThanOrEqual(0);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(640.5);
  });
}

test("BottomDock resizes by exact steps and pointer drags at CSS zoom 1.25", async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 700 });
  await gotoPage(page, "typeahead");
  await page.evaluate(async () => {
    const { mount } = await import("/node_modules/.vite/deps/svelte.js");
    const { default: BottomDock } = await import("/src/lib/components/BottomDock.svelte");
    document.body.replaceChildren();
    const host = document.createElement("div");
    host.style.cssText =
      "position:fixed;inset:0;display:flex;flex-direction:column;justify-content:flex-end;zoom:1.25";
    document.body.append(host);
    mount(BottomDock, {
      target: host,
      props: {
        open: true,
        onclose: () => {},
        ariaLabel: "Zoomed dock",
        initialHeight: "240px",
        minHeight: "120px",
        maxHeight: "480px",
        keyboardStep: 24,
      },
    });
  });

  const dock = page.locator(".kit-bottom-dock");
  const separator = page.getByRole("separator", { name: "Zoomed dock" });
  await expect(separator).toHaveAttribute("aria-valuenow", "240");

  await separator.focus();
  await page.keyboard.press("ArrowUp");
  await expect
    .poll(() => dock.evaluate((el) => parseFloat((el as HTMLElement).style.height)))
    .toBe(264);
  await expect(separator).toHaveAttribute("aria-valuenow", "264");

  // Dragging upward by 50 visual px at 1.25 zoom adds 40 CSS px.
  const handleBox = await separator.boundingBox();
  if (!handleBox) throw new Error("Handle did not render");
  const cx = handleBox.x + handleBox.width / 2;
  const cy = handleBox.y + handleBox.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx, cy - 50);
  await page.mouse.up();
  await expect
    .poll(() => dock.evaluate((el) => parseFloat((el as HTMLElement).style.height)))
    .toBeCloseTo(304, 0);
});

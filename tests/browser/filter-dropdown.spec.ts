import { expect, test, type Locator, type Page } from "@playwright/test";
import { contrastOf, gotoPage, setTheme } from "./helpers";

test("a submenu row opens a flyout beside the panel and peels one layer per Escape", async ({
  page,
}) => {
  await gotoPage(page, "filter-dropdown");
  await page.getByRole("button", { name: "Filters" }).click();

  const row = page.getByRole("button", { name: /Labels/ });
  await expect(row).toHaveAttribute("aria-haspopup", "dialog");
  await expect(row).toHaveAttribute("aria-expanded", "false");
  await expect(row).toContainText("Any");
  // Option rows expose their state; a submenu row is navigation and has none.
  await expect(row).not.toHaveAttribute("aria-pressed");
  // A submenu row is navigation, not an unselected option, so it is never dimmed.
  await expect(row).toHaveCSS("opacity", "1");

  await row.click();
  const flyout = page.getByRole("dialog", { name: "Labels" });
  await expect(flyout).toBeVisible();
  await expect(row).toHaveAttribute("aria-expanded", "true");
  // The demo picker starts with a hidden input; focus lands on the first visible control.
  await expect(flyout.getByRole("button", { name: "bug" })).toBeFocused();

  const panel = page.locator(".kit-filter-dropdown__panel");
  const panelBox = (await panel.boundingBox())!;
  const flyoutBox = (await flyout.boundingBox())!;
  // The flyout's border overlaps the panel's, and its top lines up with the row.
  expect(flyoutBox.x).toBe(panelBox.x + panelBox.width - 1);
  const rowBox = (await row.boundingBox())!;
  expect(Math.abs(flyoutBox.y - (rowBox.y - 4))).toBeLessThanOrEqual(1);
  // With the pointer away from the row, the open row keeps its fill.
  await page.mouse.move(flyoutBox.x + 20, flyoutBox.y + 40);
  await expect(row).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");

  await flyout.getByRole("button", { name: "docs" }).click();
  await expect(page.getByTestId("filter-submenu-picked")).toHaveText("picked: docs");
  await expect(flyout).toBeVisible();
  await expect(row).toContainText("1 selected");

  // Content that claims Escape first (a search field clearing itself) keeps the flyout open.
  await flyout.getByRole("button", { name: "bug" }).evaluate((el) => {
    el.addEventListener("keydown", (event) => event.preventDefault(), { once: true });
  });
  await flyout.getByRole("button", { name: "bug" }).press("Escape");
  await expect(flyout).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(flyout).toBeHidden();
  await expect(panel).toBeVisible();
  await expect(row).toBeFocused();

  await page.keyboard.press("ArrowRight");
  await expect(flyout).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await expect(flyout).toBeHidden();
  await expect(row).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
});

test("a submenu flyout flips left when the right side is too narrow", async ({ page }) => {
  await gotoPage(page, "filter-dropdown");
  const trigger = page.getByRole("button", { name: "Filters" });
  await trigger.evaluate((el) => {
    const host = el.closest<HTMLElement>(".kit-filter-dropdown")!;
    host.style.position = "fixed";
    host.style.right = "8px";
    host.style.top = "80px";
  });
  await trigger.click();
  await page.getByRole("button", { name: /Labels/ }).click();

  const panelBox = (await page.locator(".kit-filter-dropdown__panel").boundingBox())!;
  const flyoutBox = (await page.getByRole("dialog", { name: "Labels" }).boundingBox())!;
  expect(flyoutBox.x + flyoutBox.width).toBe(panelBox.x + 1);
});

test("a submenu flyout follows the panel when the trigger moves it", async ({ page }) => {
  await gotoPage(page, "filter-dropdown");
  const trigger = page.getByRole("button", { name: "Filters" });
  await trigger.evaluate((el) => {
    const host = el.closest<HTMLElement>(".kit-filter-dropdown")!;
    // Anchored away from both window edges, so moving the panel never
    // changes its width and only its position moves.
    host.style.position = "fixed";
    host.style.right = "500px";
    host.style.top = "80px";
  });
  await trigger.click();
  await page.getByRole("button", { name: /Labels/ }).click();
  const panel = page.locator(".kit-filter-dropdown__panel");
  const flyout = page.getByRole("dialog", { name: "Labels" });
  const gap = async () => {
    const panelBox = (await panel.boundingBox())!;
    const flyoutBox = (await flyout.boundingBox())!;
    return flyoutBox.x - (panelBox.x + panelBox.width - 1);
  };
  // Let the opening position passes finish, so they cannot carry the move below.
  await expect.poll(gap).toBe(0);
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  const before = (await panel.boundingBox())!;

  // Widening the right-anchored trigger moves the panel left without resizing it.
  await trigger.evaluate((el) => {
    el.querySelector(".kit-filter-dropdown__trigger-label")!.textContent =
      "Filters with a much longer name";
  });
  await expect.poll(async () => (await panel.boundingBox())!.x).toBeLessThan(before.x);
  await expect.poll(gap).toBe(0);
});

async function mountSubmenuFixture(page: Page, zoom = 1, flyoutRows = 0): Promise<void> {
  await gotoPage(page, "filter-dropdown");
  await page.evaluate(
    async ({ zoom, flyoutRows }) => {
      const { mount, unmount } = await import("/node_modules/.vite/deps/svelte.js");
      const { default: Fixture } =
        await import("/tests/browser/fixtures/SubmenuFilterDropdown.svelte");
      document.body.replaceChildren();
      const target = document.createElement("div");
      target.style.cssText = `position:fixed;left:40px;top:40px;zoom:${zoom}`;
      document.body.append(target);
      const app = mount(Fixture, { target, props: { flyoutRows } });
      (window as unknown as { unmountFixture: () => void }).unmountFixture = () => unmount(app);
    },
    { zoom, flyoutRows },
  );
}

test("reports open and close, including when removed while open", async ({ page }) => {
  await mountSubmenuFixture(page);
  const reportedOpen = () => page.evaluate(() => document.body.dataset["fixtureOpen"]);
  // Mounting closed is not a change, so nothing is reported.
  expect(await reportedOpen()).toBeUndefined();

  const trigger = page.getByRole("button", { name: "Fixture filters" });
  await trigger.click();
  await expect.poll(reportedOpen).toBe("true");
  await expect(page.getByRole("button", { name: "Alpha" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await page.keyboard.press("Escape");
  await expect.poll(reportedOpen).toBe("false");

  await trigger.click();
  await expect.poll(reportedOpen).toBe("true");
  await page.evaluate(() => (window as unknown as { unmountFixture: () => void }).unmountFixture());
  await expect.poll(reportedOpen).toBe("false");
});

test("Escape closes a popover inside the flyout before the flyout, then the panel", async ({
  page,
}) => {
  await mountSubmenuFixture(page);
  await page.getByRole("button", { name: "Fixture filters" }).click();
  const row = page.getByRole("button", { name: /^Labels/ });
  await row.click();
  const flyout = page.getByRole("dialog", { name: "Labels" });
  const select = flyout.getByRole("combobox", { name: /^Match/ });
  await select.click();
  await expect(select).toHaveAttribute("aria-expanded", "true");

  await page.keyboard.press("Escape");
  await expect(select).toHaveAttribute("aria-expanded", "false");
  await expect(flyout).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(flyout).toBeHidden();
  await expect(row).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(page.locator(".kit-filter-dropdown__panel")).toBeHidden();
});

test("a submenu flyout follows its row when search removes rows above it", async ({ page }) => {
  await mountSubmenuFixture(page);
  await page.getByRole("button", { name: "Fixture filters" }).click();
  const panel = page.locator(".kit-filter-dropdown__panel");
  // Cap the panel well below its content, so filtering never resizes it.
  await panel.evaluate((el) => (el.style.maxHeight = "200px"));
  const row = page.getByRole("button", { name: /^Labels/ });
  await row.click();
  const flyout = page.getByRole("dialog", { name: "Labels" });
  const offset = async () => (await flyout.boundingBox())!.y - ((await row.boundingBox())!.y - 4);
  await expect.poll(offset).toBe(0);
  // Let the opening position passes finish, so they cannot carry the move below.
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  const panelHeight = (await panel.boundingBox())!.height;
  const rowTop = (await row.boundingBox())!.y;

  await panel.getByRole("searchbox").fill("lab");
  await expect.poll(async () => (await row.boundingBox())!.y).toBeLessThan(rowTop);
  expect((await panel.boundingBox())!.height).toBe(panelHeight);
  await expect.poll(offset).toBe(0);
});

test("rebuilding the sections keeps a popover inside the flyout on top for Escape", async ({
  page,
}) => {
  await mountSubmenuFixture(page);
  await page.getByRole("button", { name: "Fixture filters" }).click();
  await page.getByRole("button", { name: /^Labels/ }).click();
  const flyout = page.getByRole("dialog", { name: "Labels" });
  const select = flyout.getByRole("combobox", { name: /^Match/ });
  await select.click();
  await expect(select).toHaveAttribute("aria-expanded", "true");

  // Apps hand over fresh item objects on every filter change.
  await page.evaluate(() =>
    (window as unknown as { rebuildFixtureSections: () => void }).rebuildFixtureSections(),
  );
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));

  await page.keyboard.press("Escape");
  await expect(select).toHaveAttribute("aria-expanded", "false");
  await expect(flyout).toBeVisible();
});

test("a submenu flyout stays attached to its panel under CSS zoom", async ({ page }) => {
  const zoom = 1.5;
  await mountSubmenuFixture(page, zoom);
  await page.getByRole("button", { name: "Fixture filters" }).click();
  const panel = page.locator(".kit-filter-dropdown__panel");
  const row = page.getByRole("button", { name: /^Labels/ });
  await row.click();
  const flyout = page.getByRole("dialog", { name: "Labels" });
  // Rendered pixels: the 1px border overlap and 4px row offset scale with zoom.
  await expect
    .poll(async () => {
      const panelBox = (await panel.boundingBox())!;
      const flyoutBox = (await flyout.boundingBox())!;
      return Math.abs(flyoutBox.x - (panelBox.x + panelBox.width - zoom));
    })
    .toBeLessThan(1);
  await expect
    .poll(async () =>
      Math.abs((await flyout.boundingBox())!.y - ((await row.boundingBox())!.y - 4 * zoom)),
    )
    .toBeLessThan(1);
});

test("a zoomed panel and a tall flyout both fit a small window", async ({ page }) => {
  const viewport = { width: 800, height: 360 };
  await page.setViewportSize(viewport);
  await mountSubmenuFixture(page, 1.5, 30);
  const inside = async (locator: Locator) => {
    const box = (await locator.boundingBox())!;
    return (
      box.x >= 0 &&
      box.y >= 0 &&
      box.x + box.width <= viewport.width &&
      box.y + box.height <= viewport.height
    );
  };

  await page.getByRole("button", { name: "Fixture filters" }).click();
  const panel = page.locator(".kit-filter-dropdown__panel");
  await expect.poll(() => inside(panel)).toBe(true);

  await page.getByRole("button", { name: /^Labels/ }).click();
  const flyout = page.getByRole("dialog", { name: "Labels" });
  await expect.poll(() => inside(flyout)).toBe(true);
  // The flyout scrolls, so its last control stays reachable.
  const last = flyout.getByRole("button", { name: "Flyout row 30" });
  await last.scrollIntoViewIfNeeded();
  await expect.poll(() => inside(last)).toBe(true);
});

for (const { height, cap } of [
  { height: 600, cap: 420 },
  { height: 1400, cap: 700 },
]) {
  test(`a long flyout in a ${height}px window grows to ${cap}px`, async ({ page }) => {
    await page.setViewportSize({ width: 800, height });
    await mountSubmenuFixture(page, 1, 80);
    await page.getByRole("button", { name: "Fixture filters" }).click();
    await page.getByRole("button", { name: /^Labels/ }).click();
    const flyout = page.getByRole("dialog", { name: "Labels" });
    // The taller of 420px and half the window, so tall windows show more rows.
    await expect.poll(async () => (await flyout.boundingBox())!.height).toBe(cap);
  });
}

test("an excluded row shows a cross, is named as excluded, and unchecked rows keep full opacity", async ({
  page,
}) => {
  await gotoPage(page, "filter-dropdown");
  await page.getByRole("button", { name: "Conditions" }).click();

  const row = page.getByRole("button", { name: /^Approved/ });
  await expect(row).toHaveAttribute("aria-pressed", "false");
  await expect(row).toHaveCSS("opacity", "1");
  await expect(row.locator("svg")).toHaveCount(0);
  // A row without a category color shows no dot in any state; the tick or cross marks it.
  const dot = row.locator(".kit-filter-dropdown__dot");
  await expect(dot).toBeHidden();

  await row.click();
  await expect(row).toHaveAttribute("aria-pressed", "true");
  await expect(row).toHaveAccessibleName("Approved");
  await expect(row.locator("svg.lucide-check")).toBeVisible();

  await row.click();
  await expect(row).toHaveAttribute("aria-pressed", "true");
  await expect(row).toHaveAccessibleName("Approved , left out of results");
  await expect(row.locator("svg.lucide-x")).toBeVisible();
  await expect(row.locator("svg.lucide-check")).toHaveCount(0);
  await expect(row).toHaveCSS("opacity", "1");
  await expect(dot).toBeHidden();
  await expect(page.getByTestId("filter-conditions")).toContainText("approved: exclude");

  await row.click();
  await expect(row).toHaveAttribute("aria-pressed", "false");
  await expect(row.locator("svg")).toHaveCount(0);
  await expect(page.getByTestId("filter-conditions")).toContainText("approved: any");
});

test("only a row with a category color shows a dot, and the others align with it", async ({
  page,
}) => {
  await gotoPage(page, "filter-dropdown");
  await page.getByRole("button", { name: "State", exact: true }).click();

  const panel = page.locator(".kit-filter-dropdown__panel");
  const open = panel.getByRole("button", { name: "Open" });
  const draft = panel.getByRole("button", { name: "Draft" });
  // The demo's states are categories with their own colors: lit while active, muted otherwise.
  const openDot = open.locator(".kit-filter-dropdown__dot");
  const draftDot = draft.locator(".kit-filter-dropdown__dot");
  const lit = await openDot.evaluate((el) => getComputedStyle(el).backgroundColor);
  const muted = await draftDot.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(lit).not.toBe(muted);

  // A row without a color paints no dot in either state but keeps the slot,
  // so its label starts where the dotted rows' labels start.
  const hideBots = panel.getByRole("button", { name: "Hide bots" });
  const slot = hideBots.locator(".kit-filter-dropdown__dot");
  const labelLeft = (row: Locator) =>
    row.locator(".kit-filter-dropdown__label").evaluate((el) => el.getBoundingClientRect().left);
  for (const pressed of ["false", "true"]) {
    await expect(hideBots).toHaveAttribute("aria-pressed", pressed);
    await expect(slot).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    expect(await labelLeft(hideBots)).toBe(await labelLeft(open));
    await hideBots.click();
  }

  // A panel where no row has a color has no slot, so labels sit at the row's edge.
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Conditions" }).click();
  const approved = page
    .locator(".kit-filter-dropdown__panel")
    .getByRole("button", { name: /^Approved/ });
  await expect(approved.locator(".kit-filter-dropdown__dot")).toBeHidden();
  const rowLeft = await approved.evaluate(
    (el) => el.getBoundingClientRect().left + parseFloat(getComputedStyle(el).paddingLeft),
  );
  expect(await labelLeft(approved)).toBe(rowLeft);
});

// scrollPositions reads the window's scroll offset and that of every
// scrollable container around the element, where opening could scroll.
function scrollPositions(trigger: Locator): Promise<number[]> {
  return trigger.evaluate((element) => {
    const positions = [window.scrollX, window.scrollY];
    for (let node = element.parentElement; node; node = node.parentElement) {
      if (node.scrollHeight > node.clientHeight || node.scrollWidth > node.clientWidth)
        positions.push(node.scrollLeft, node.scrollTop);
    }
    return positions;
  });
}

test("a searchable dropdown takes typing as soon as it opens", async ({ page }) => {
  await gotoPage(page, "filter-dropdown");
  const trigger = page.getByRole("button", { name: /^Models/ });
  await trigger.scrollIntoViewIfNeeded();
  const before = await scrollPositions(trigger);
  await trigger.click();
  const search = page.locator(".kit-filter-dropdown__search input");
  await expect(search).toBeFocused();
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  expect(await scrollPositions(trigger), "opening and focusing the field scrolls nothing").toEqual(
    before,
  );
  await page.keyboard.type("zzz-no-model");
  await expect(search).toHaveValue("zzz-no-model");
  await expect(page.getByText("No matches")).toBeVisible();
  // Escape first clears the query, then closes the panel.
  await page.keyboard.press("Escape");
  await expect(search).toHaveValue("");
  await expect(search).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(search).toBeHidden();
  await expect(trigger).toBeFocused();
});

/** Mounts a searchable FilterDropdown in a form, with a field after it. */
async function mountInForm(page: Page) {
  await gotoPage(page, "filter-dropdown");
  await page.evaluate(async () => {
    const [{ mount }, { default: FilterDropdown }] = await Promise.all([
      import("/node_modules/.vite/deps/svelte.js"),
      import("/src/lib/components/FilterDropdown.svelte"),
    ]);
    const form = document.createElement("form");
    form.dataset["submits"] = "0";
    form.dataset["testid"] = "filter-form";
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      form.dataset["submits"] = String(Number(form.dataset["submits"]) + 1);
    });
    document.body.append(form);
    const next = document.createElement("input");
    next.setAttribute("aria-label", "Next field");
    mount(FilterDropdown, {
      target: form,
      props: {
        label: "Sort sessions",
        detail: "Cost",
        badgeCount: 2,
        searchable: true,
        sections: [
          {
            items: [
              { id: "cost", label: "By cost", active: true, closeOnSelect: true, onSelect() {} },
              {
                id: "date",
                label: "By date",
                active: false,
                closeOnSelect: true,
                onSelect: () => next.focus(),
              },
            ],
          },
        ],
      },
    });
    // With a submit button, Enter in any of the form's text fields submits.
    const save = document.createElement("button");
    save.textContent = "Save";
    form.append(next, save);
  });
  return {
    form: page.getByTestId("filter-form"),
    trigger: page.getByRole("button", { name: "Sort sessions", exact: true }),
  };
}

async function openSortSearch(page: Page) {
  const { form, trigger } = await mountInForm(page);
  await trigger.click();
  return { form, search: page.getByPlaceholder("Search…") };
}

test("search matches label words in any order", async ({ page }) => {
  const { search } = await openSortSearch(page);
  await search.fill("cost by");
  await expect(page.getByRole("button", { name: "By cost" })).toBeVisible();
  await expect(page.getByRole("button", { name: "By date" })).toBeHidden();
});

test("Enter in the search field does not submit a form around the dropdown", async ({ page }) => {
  const { form, search } = await openSortSearch(page);
  await search.fill("cost");
  await search.press("Enter");
  await expect(form).toHaveAttribute("data-submits", "0");
  await expect(page.getByRole("button", { name: "By cost" })).toBeVisible();
});

test("a closing choice returns focus to the trigger, unless onSelect moved it", async ({
  page,
}) => {
  const { trigger } = await mountInForm(page);
  await trigger.press("Enter");
  await page.getByRole("button", { name: "By cost" }).press("Enter");
  await expect(page.getByRole("button", { name: "By cost" })).toHaveCount(0);
  await expect(trigger).toBeFocused();

  await trigger.press("Enter");
  await page.getByRole("button", { name: "By date" }).press("Enter");
  await expect(page.getByRole("button", { name: "By date" })).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Next field" })).toBeFocused();
});

test("the closed trigger describes its current value and count", async ({ page }) => {
  const { trigger } = await mountInForm(page);
  await expect(trigger).toHaveAccessibleDescription("Cost 2");
});

test("unchecked options clear 4.5:1 contrast in light, dark, and high contrast", async ({
  page,
}) => {
  await gotoPage(page, "filter-dropdown");
  for (const mode of [
    { name: "light", dark: false, highContrast: false },
    { name: "dark", dark: true, highContrast: false },
    { name: "light-hc", dark: false, highContrast: true },
    { name: "dark-hc", dark: true, highContrast: true },
  ]) {
    await setTheme(page, mode);
    await page.getByRole("button", { name: "State", exact: true }).click();
    const draft = page
      .locator(".kit-filter-dropdown__panel")
      .getByRole("button", { name: "Draft" });
    await expect(draft).toHaveAttribute("aria-pressed", "false");
    await expect(draft).toHaveCSS("opacity", "1");
    expect(await contrastOf(draft), `unchecked option in ${mode.name}`).toBeGreaterThanOrEqual(4.5);
    await page.keyboard.press("Escape");
  }
});

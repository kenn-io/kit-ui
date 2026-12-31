import { createRequire } from "node:module";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { gotoPage } from "./helpers.js";

// VirtualTable `grid` (docs/components/virtual-table.md#keyboard-grid): the
// table is one Tab stop that keeps an active row, named by
// aria-activedescendant only while the row is rendered.

const grid = (page: Page) => page.getByRole("grid", { name: "Reviews grid" });
const readout = (page: Page) => page.getByTestId("grid-readout");
const scroller = (table: Locator) => table.locator("xpath=..");

const axePath = createRequire(import.meta.url).resolve("axe-core/axe.min.js");

/** The text of the element aria-activedescendant names, or null when it
 * names none or an element that is not in the DOM. */
async function activeText(table: Locator): Promise<string | null> {
  return table.evaluate((el) => {
    const id = el.getAttribute("aria-activedescendant");
    return id ? (document.getElementById(id)?.textContent?.trim() ?? null) : null;
  });
}

async function focusGrid(page: Page): Promise<Locator> {
  await gotoPage(page, "virtual-table");
  const table = grid(page);
  await table.scrollIntoViewIfNeeded();
  await table.focus();
  await expect(table).toBeFocused();
  return table;
}

test("a grid is one Tab stop: its header buttons and resize handles are not", async ({ page }) => {
  const table = await focusGrid(page);
  await expect(table).toHaveAttribute("tabindex", "0");
  for (const control of await table.locator("thead button").all()) {
    await expect(control).toHaveAttribute("tabindex", "-1");
  }
  await page.keyboard.press("Tab");
  await expect.poll(() => table.evaluate((el) => el.contains(document.activeElement))).toBe(false);
  await page.keyboard.press("Shift+Tab");
  await expect(table).toBeFocused();
});

test("arrow keys move the active row and Enter opens it", async ({ page }) => {
  const table = await focusGrid(page);
  await expect(table).not.toHaveAttribute("aria-activedescendant");
  await page.keyboard.press("ArrowDown");
  await expect(readout(page)).toHaveAttribute("data-active", "0");
  expect(await activeText(table)).toMatch(/^#0(?!\d)/);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  await expect(readout(page)).toHaveAttribute("data-active", "1");
  expect(await activeText(table)).toMatch(/^#1(?!\d)/);
  await page.keyboard.press("Enter");
  await expect(readout(page)).toHaveText("Opened #1");
  // The active row is marked for styling, and only that row.
  await expect(table.locator("tbody tr[data-kit-active]")).toHaveCount(1);
  await expect(table.locator("tbody tr[data-kit-active]")).toContainText("#1");
});

test("End and Home move to the ends of the loaded rows and bring them into view", async ({
  page,
}) => {
  const table = await focusGrid(page);
  await page.keyboard.press("End");
  // Reaching the end loads the next page, which End reaches in turn.
  await expect(readout(page)).toHaveAttribute("data-active", "499");
  const last = table.getByRole("row", { name: /^#499(?!\d)/ });
  await expect(last).toBeInViewport({ ratio: 1 });
  await expect(readout(page)).toHaveAttribute("data-loaded", "1000");
  await page.keyboard.press("End");
  await expect(readout(page)).toHaveAttribute("data-active", "999");
  await expect(table.getByRole("row", { name: /^#999(?!\d)/ })).toBeInViewport({ ratio: 1 });
  // Rows appended below a view scrolled to its very end load one page, not
  // every page: the spacers are not scroll anchors that follow the growth.
  await expect(readout(page)).toHaveAttribute("data-loaded", "1500");
  await page.waitForTimeout(300);
  await expect(readout(page)).toHaveAttribute("data-loaded", "1500");
  await page.keyboard.press("Home");
  await expect(readout(page)).toHaveAttribute("data-active", "0");
  // Row 0 shows whole below the sticky header, not under it.
  const first = table.getByRole("row", { name: /^#0(?!\d)/ });
  await expect(first).toBeInViewport({ ratio: 1 });
  const header = await table.locator("thead").boundingBox();
  const row = await first.boundingBox();
  expect(row!.y).toBeGreaterThanOrEqual(header!.y + header!.height - 1);
});

test("Page Down and Page Up move by the rows that fit in view", async ({ page }) => {
  const table = await focusGrid(page);
  await page.keyboard.press("ArrowDown");
  const view = await scroller(table).evaluate((el) => el.clientHeight);
  const head = await table.locator("thead").evaluate((el) => el.getBoundingClientRect().height);
  const perPage = Math.floor((view - head) / 36);
  await page.keyboard.press("PageDown");
  await expect(readout(page)).toHaveAttribute("data-active", String(perPage));
  await expect(table.getByRole("row", { name: new RegExp(`^#${perPage}(?!\\d)`) })).toBeInViewport({
    ratio: 1,
  });
  await page.keyboard.press("PageUp");
  await expect(readout(page)).toHaveAttribute("data-active", "0");
});

test("pressing a row makes it active and focuses the grid without scrolling", async ({ page }) => {
  await gotoPage(page, "virtual-table");
  const table = grid(page);
  await table.scrollIntoViewIfNeeded();
  const top = await scroller(table).evaluate((el) => el.scrollTop);
  await table.getByRole("row", { name: /^#3(?!\d)/ }).click();
  await expect(table).toBeFocused();
  await expect(readout(page)).toHaveAttribute("data-active", "3");
  expect(await activeText(table)).toMatch(/^#3(?!\d)/);
  expect(await scroller(table).evaluate((el) => el.scrollTop)).toBe(top);
});

test("Up from the first row reaches the header, where Enter sorts and Down returns", async ({
  page,
}) => {
  const table = await focusGrid(page);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  await expect(table.getByRole("button", { name: "ID" })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(table.getByRole("button", { name: "Project" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(table.getByRole("columnheader", { name: "Project" })).toHaveAttribute(
    "aria-sort",
    "ascending",
  );
  await page.keyboard.press("End");
  await expect(table.getByRole("button", { name: "Tokens" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(table).toBeFocused();
  await expect(readout(page)).toHaveAttribute("data-active", "0");
  // Row 0 is now the first row in Project-ascending order ("agentsview").
  expect(await activeText(table)).toContain("agentsview");
});

test("clicking a sortable header keeps header keys and returns to row navigation on Down", async ({
  page,
}) => {
  const table = await focusGrid(page);
  await page.keyboard.press("ArrowDown");
  await expect(readout(page)).toHaveAttribute("data-active", "0");
  const projectBtn = table.getByRole("button", { name: "Project" });
  // Exercise browsers that don't focus a button on press, even in Chromium.
  await projectBtn.evaluate((button) => {
    button.addEventListener("mousedown", (event) => event.preventDefault(), { once: true });
  });
  await projectBtn.click();
  await expect(projectBtn).toBeFocused();
  await expect(table.getByRole("columnheader", { name: "Project" })).toHaveAttribute(
    "aria-sort",
    "ascending",
  );
  // Space toggles the focused sort button instead of running the app's row key.
  await page.keyboard.press("Space");
  await expect(table.getByRole("columnheader", { name: "Project" })).toHaveAttribute(
    "aria-sort",
    "descending",
  );
  await expect(readout(page)).toHaveAttribute("data-marked", "0");
  // Arrow keys move across headers and Down returns to row navigation.
  await page.keyboard.press("ArrowRight");
  await expect(table.getByRole("button", { name: "Tokens" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(table).toBeFocused();
  await expect(readout(page)).toHaveAttribute("data-active", "0");
  await page.keyboard.press("ArrowDown");
  await expect(readout(page)).toHaveAttribute("data-active", "1");
});

test("Shift+Right, Shift+Left, and Shift+Enter resize and fit the focused header's column", async ({
  page,
}) => {
  const table = await focusGrid(page);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  const idBtn = table.getByRole("button", { name: "ID" });
  await expect(idBtn).toBeFocused();
  const id = table.getByRole("columnheader", { name: "ID" });
  const before = (await id.boundingBox())!.width;
  await page.keyboard.press("Shift+ArrowRight");
  await expect.poll(async () => (await id.boundingBox())!.width).toBeCloseTo(before + 24, 0);
  await page.keyboard.press("Shift+ArrowLeft");
  await expect.poll(async () => (await id.boundingBox())!.width).toBeCloseTo(before, 0);
  // Resizing keeps focus on the header control.
  await expect(idBtn).toBeFocused();
  // Shift+Enter fits the column to its content after widening.
  await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press("Shift+ArrowRight");
  await expect.poll(async () => (await id.boundingBox())!.width).toBeCloseTo(before + 48, 0);
  await page.keyboard.press("Shift+Enter");
  await expect.poll(async () => (await id.boundingBox())!.width).toBeLessThan(before + 40);
  // A filling column has no width of its own to resize.
  await page.keyboard.press("ArrowRight");
  const project = table.getByRole("columnheader", { name: "Project" });
  const projectBefore = (await project.boundingBox())!.width;
  await page.keyboard.press("Shift+ArrowRight");
  await page.waitForTimeout(100);
  expect((await project.boundingBox())!.width).toBeCloseTo(projectBefore, 0);
});

test("filling columns share the spare width by their numbers", async ({ page }) => {
  await gotoPage(page, "virtual-table");
  const table = grid(page);
  const width = async (name: string) =>
    (await table.getByRole("columnheader", { name }).boundingBox())!.width;
  await expect
    .poll(async () => (await width("Project")) / (await width("Tokens")))
    .toBeCloseTo(2, 1);
  const before = await width("Project");
  // A narrower box leaves less spare width, shared in the same shares, each
  // column above its minimum.
  await table.locator("xpath=../../..").evaluate((el) => {
    (el as HTMLElement).style.width = "420px";
  });
  await expect.poll(() => width("Project")).toBeLessThan(before);
  const view = await scroller(table).evaluate((el) => el.clientWidth);
  await expect
    .poll(async () => (await width("ID")) + (await width("Project")) + (await width("Tokens")))
    .toBeCloseTo(view, 0);
  expect((await width("Project")) / (await width("Tokens"))).toBeCloseTo(2, 1);
});

test("moving across the header scrolls a column out of view into it", async ({ page }) => {
  const table = await focusGrid(page);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  await expect(table.getByRole("button", { name: "ID" })).toBeFocused();
  // A box a little wider than ID leaves the filling columns, at their 20px
  // minimums, past its right edge, so the table scrolls sideways.
  const id = table.getByRole("columnheader", { name: "ID" });
  const tokens = table.getByRole("columnheader", { name: "Tokens" });
  const idWidth = (await id.boundingBox())!.width;
  await table.locator("xpath=../../..").evaluate(
    (el, w) => {
      (el as HTMLElement).style.width = `${w}px`;
    },
    Math.round(idWidth + 10),
  );
  await expect.poll(async () => (await tokens.boundingBox())!.width).toBeCloseTo(20, 0);
  expect(await scroller(table).evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  await page.keyboard.press("End");
  await expect(table.getByRole("button", { name: "Tokens" })).toBeFocused();
  await expect(tokens).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Home");
  await expect(table.getByRole("button", { name: "ID" })).toBeFocused();
  await expect(id).toBeInViewport({ ratio: 1 });
});

test("in a grid the page scrolls, a key brings the active row into view below the header", async ({
  page,
}) => {
  await gotoPage(page, "virtual-table");
  await page.getByRole("checkbox", { name: "Scroll with the page" }).check();
  const table = grid(page);
  await table.focus();
  await page.keyboard.press("ArrowDown");
  await expect(readout(page)).toHaveAttribute("data-active", "0");
  // The person scrolls the page back up, so the grid is below the view.
  await table.evaluate((el) => {
    let pageScroller: Element | null = el.parentElement;
    while (pageScroller && pageScroller.scrollHeight <= pageScroller.clientHeight)
      pageScroller = pageScroller.parentElement;
    pageScroller!.scrollTop = 0;
  });
  await expect(table.locator("thead")).not.toBeInViewport();
  await page.keyboard.press("Home");
  const first = table.getByRole("row", { name: /^#0(?!\d)/ });
  await expect(first).toBeInViewport({ ratio: 1 });
  const header = await table.locator("thead").boundingBox();
  const row = await first.boundingBox();
  expect(row!.y).toBeGreaterThanOrEqual(header!.y + header!.height - 1);
  // Position the page scroller so thead sits right at the bottom edge of the
  // viewport (visible and unstuck), leaving row 0 clipped below the fold.
  await table.evaluate((el) => {
    let pageScroller: Element | null = el.parentElement;
    while (pageScroller && pageScroller.scrollHeight <= pageScroller.clientHeight)
      pageScroller = pageScroller.parentElement;
    const scrollerBox = pageScroller!.getBoundingClientRect();
    const headBox = (el as HTMLTableElement).tHead!.getBoundingClientRect();
    pageScroller!.scrollTop += headBox.bottom - (scrollerBox.bottom - 4);
  });
  await page.keyboard.press("Home");
  await expect(first).toBeInViewport({ ratio: 1 });
  const headerAfter = await table.locator("thead").boundingBox();
  const rowAfter = await first.boundingBox();
  expect(rowAfter!.y).toBeGreaterThanOrEqual(headerAfter!.y + headerAfter!.height - 1);
});

test("an active row scrolled out of the window is named again when a key brings it back", async ({
  page,
}) => {
  const table = await focusGrid(page);
  await page.keyboard.press("ArrowDown");
  expect(await activeText(table)).toMatch(/^#0(?!\d)/);
  await scroller(table).evaluate((el) => {
    el.scrollTop = 200 * 36;
  });
  await expect(table).not.toHaveAttribute("aria-activedescendant");
  await page.keyboard.press("ArrowDown");
  await expect(readout(page)).toHaveAttribute("data-active", "1");
  await expect.poll(() => activeText(table)).toMatch(/^#1(?!\d)/);
  await expect(table.getByRole("row", { name: /^#1(?!\d)/ })).toBeInViewport({ ratio: 1 });
});

test("rows of a fixed height window exactly and report the rendered range", async ({ page }) => {
  await gotoPage(page, "virtual-table");
  const table = grid(page);
  await table.scrollIntoViewIfNeeded();
  await scroller(table).evaluate((el) => {
    el.scrollTop = 120 * 36;
  });
  await expect
    .poll(async () => (await readout(page).getAttribute("data-range"))?.split("-")[0])
    .not.toBe("0");
  const [start] = (await readout(page).getAttribute("data-range"))!.split("-").map(Number);
  // The top spacer stands in for exactly `start` rows of the fixed height.
  const pad = await table
    .locator("tbody > tr.kit-virtual-table__spacer td")
    .first()
    .evaluate((el) => el.getBoundingClientRect().height);
  expect(pad).toBe(start! * 36);
  const firstRendered = table.locator("tbody > tr:not(.kit-virtual-table__spacer)").first();
  await expect(firstRendered).toHaveAttribute("aria-rowindex", String(start! + 2));
});

test("the active row stays named when the app changes another of the table's attributes", async ({
  page,
}) => {
  const table = await focusGrid(page);
  await page.keyboard.press("ArrowDown");
  expect(await activeText(table)).toMatch(/^#0(?!\d)/);
  // Space marks the row, and the demo passes the count on as data-marked.
  await page.keyboard.press("Space");
  await expect(table).toHaveAttribute("data-marked", "1");
  expect(await activeText(table)).toMatch(/^#0(?!\d)/);
});

test("rowCount names the whole list while only part of it is loaded", async ({ page }) => {
  await gotoPage(page, "virtual-table");
  const table = grid(page);
  await expect(readout(page)).toHaveAttribute("data-loaded", "500");
  await expect(table).toHaveAttribute("aria-rowcount", "10001");
});

test("a grid with an active row and a focused header passes axe", async ({ page }) => {
  const table = await focusGrid(page);
  await page.keyboard.press("ArrowDown");
  await page.addScriptTag({ path: axePath });
  const run = () =>
    page.evaluate(async () => {
      const axe = (window as unknown as { axe: typeof import("axe-core") }).axe;
      const result = await axe.run('[data-testid="virtual-table-grid"]', {
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
      });
      return result.violations.flatMap((v) =>
        v.nodes.map((n) => `${v.id}: ${n.target.join(" ")} — ${n.failureSummary ?? ""}`),
      );
    });
  expect(await run()).toEqual([]);
  await page.keyboard.press("ArrowUp");
  await expect(table.getByRole("button", { name: "ID" })).toBeFocused();
  expect(await run()).toEqual([]);
});

test("the app's onkeydown overrides built-in row keys, while header and row controls keep their own", async ({
  page,
}) => {
  const table = await focusGrid(page);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Space");
  await expect(table.locator("tbody tr[data-marked]")).toHaveCount(1);
  await expect(table.locator("tbody tr[data-marked]")).toContainText("#0");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Space");
  await expect(table.getByRole("columnheader", { name: "Project" })).toHaveAttribute(
    "aria-sort",
    "ascending",
  );
  // Space sorted the column; it did not mark or unmark a row.
  await expect(readout(page)).toHaveAttribute("data-marked", "1");

  // Preventing a built-in row navigation or activation key in onkeydown stops
  // the grid from moving or activating.
  await page.evaluate(async () => {
    const { mount, createRawSnippet } = await import("/node_modules/.vite/deps/svelte.js");
    const { default: VirtualTable } = await import("/src/lib/components/VirtualTable.svelte");
    const host = document.createElement("div");
    host.dataset["testid"] = "override-host";
    host.dataset["down"] = "0";
    host.dataset["enter"] = "0";
    host.dataset["activated"] = "0";
    host.style.cssText =
      "position:fixed;top:16px;left:16px;width:320px;height:240px;display:flex;flex-direction:column;z-index:2000;background:var(--bg-surface)";
    document.body.append(host);
    const items = Array.from({ length: 20 }, (_, i) => ({ id: i }));
    mount(VirtualTable<{ id: number }>, {
      target: host,
      props: {
        items,
        grid: true,
        unsorted: true,
        activeIndex: 0,
        "aria-label": "Override grid",
        onactivate: () => {
          host.dataset["activated"] = String(Number(host.dataset["activated"]) + 1);
        },
        onkeydown: (event: KeyboardEvent) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            host.dataset["down"] = String(Number(host.dataset["down"]) + 1);
          } else if (event.key === "Enter") {
            event.preventDefault();
            host.dataset["enter"] = String(Number(host.dataset["enter"]) + 1);
          }
        },
        header: createRawSnippet(() => ({ render: () => "<th>Row</th>" })),
        row: createRawSnippet((item: () => { id: number }) => ({
          render: () => `<tr><td>#${item().id}</td></tr>`,
        })),
      },
    });
  });
  const overrideHost = page.getByTestId("override-host");
  const overrideTable = page.getByRole("grid", { name: "Override grid" });
  await expect(overrideTable.locator("tbody tr[data-kit-active]")).toContainText("#0");
  await overrideTable.focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(overrideHost).toHaveAttribute("data-down", "1");
  await expect(overrideHost).toHaveAttribute("data-enter", "1");
  await expect(overrideHost).toHaveAttribute("data-activated", "0");
  await expect(overrideTable.locator("tbody tr[data-kit-active]")).toContainText("#0");
  // Unblocked built-in keys still move normally.
  await page.keyboard.press("End");
  await expect(overrideTable.locator("tbody tr[data-kit-active]")).toContainText("#19");
});

test("the bound scroller scrolls the rows", async ({ page }) => {
  await gotoPage(page, "virtual-table");
  const table = grid(page);
  await table.scrollIntoViewIfNeeded();
  await scroller(table).evaluate((el) => {
    el.scrollTop = 80 * 36;
  });
  await page.getByRole("button", { name: "Back to top" }).click();
  await expect.poll(() => scroller(table).evaluate((el) => el.scrollTop)).toBe(0);
});

test("the active row's tint gives way to the app's own row styles", async ({ page }) => {
  const table = await focusGrid(page);
  await page.keyboard.press("ArrowDown");
  const active = table.locator("tbody tr[data-kit-active]");
  const tint = await active.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(tint).not.toBe("rgba(0, 0, 0, 0)");
  // A class of the app's, however specific, wins over the tint.
  await active.evaluate((el) => {
    const style = document.createElement("style");
    style.textContent = ".app-row { background: rgb(1, 2, 3); }";
    document.head.append(style);
    el.classList.add("app-row");
  });
  await expect(active).toHaveCSS("background-color", "rgb(1, 2, 3)");
});

test("pressing text in a table inside a row makes that row active", async ({ page }) => {
  const table = await focusGrid(page);
  await page.keyboard.press("ArrowDown");
  await table
    .getByRole("row", { name: /^#2(?!\d)/ })
    .locator("td")
    .nth(1)
    .evaluate((cell) => {
      cell.innerHTML =
        "<table><tbody><tr><td>Tax 12 <button type='button'>Edit tax</button></td></tr></tbody></table>";
    });
  const row = table.locator("tr", { has: page.getByText("Tax 12") }).first();
  await page.getByRole("button", { name: "Edit tax" }).click();
  await expect(row).not.toHaveAttribute("data-kit-active");
  await page.getByText("Tax 12").click({ position: { x: 4, y: 4 } });
  await expect(row).toHaveAttribute("data-kit-active");
});

test("pressing a control in a row leaves the header and keeps its own keys", async ({ page }) => {
  const table = await focusGrid(page);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  await expect(table.getByRole("button", { name: "ID" })).toBeFocused();
  // A row control that keeps its press to itself, as selection checkboxes do.
  await table
    .getByRole("row", { name: /^#2(?!\d)/ })
    .locator("td")
    .nth(1)
    .evaluate((cell) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Row control";
      button.dataset["clicks"] = "0";
      button.addEventListener("pointerdown", (event) => event.stopPropagation());
      button.addEventListener("click", () => {
        button.dataset["clicks"] = String(Number(button.dataset["clicks"]) + 1);
      });
      cell.append(button);
    });
  const rowControl = table.getByRole("button", { name: "Row control" });
  await rowControl.click();
  await expect(rowControl).toBeFocused();
  // Space on the focused row control activates it without triggering the grid's onkeydown.
  await page.keyboard.press("Space");
  await expect(rowControl).toHaveAttribute("data-clicks", "2");
  await expect(readout(page)).toHaveAttribute("data-marked", "0");
  await table.focus();
  // Space on the table itself reaches the app's key again instead of pressing a sort button.
  await page.keyboard.press("Space");
  await expect(readout(page)).toHaveAttribute("data-marked", "1");
  await expect(table.getByRole("columnheader", { name: "ID" })).toHaveAttribute(
    "aria-sort",
    "ascending",
  );
});

test("rowHeight overrides estimateRowHeight and onrangechange only fires when the range changes", async ({
  page,
}) => {
  await gotoPage(page, "virtual-table");
  const result = await page.evaluate(async () => {
    const { mount, createRawSnippet } = await import("/node_modules/.vite/deps/svelte.js");
    const { default: VirtualTable } = await import("/src/lib/components/VirtualTable.svelte");
    const host = document.createElement("div");
    host.style.cssText =
      "position:fixed;top:16px;left:16px;width:320px;height:240px;display:flex;flex-direction:column;z-index:2000;background:var(--bg-surface)";
    document.body.append(host);
    const ranges: [number, number][] = [];
    const items = Array.from({ length: 500 }, (_, i) => ({ id: i }));
    mount(VirtualTable<{ id: number }>, {
      target: host,
      props: {
        items,
        rowHeight: 36,
        estimateRowHeight: 120,
        unsorted: true,
        "aria-label": "Fixed height grid",
        onrangechange: (start: number, end: number) => {
          ranges.push([start, end]);
        },
        header: createRawSnippet(() => ({ render: () => "<th>Row</th>" })),
        row: createRawSnippet((item: () => { id: number }) => ({
          render: () => `<tr style="height:36px"><td>#${item().id}</td></tr>`,
        })),
      },
    });
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const tableEl = host.querySelector<HTMLTableElement>("table")!;
    const viewportEl = tableEl.parentElement!;
    viewportEl.scrollTop = 120 * 36;
    viewportEl.dispatchEvent(new Event("scroll"));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const afterJump = ranges.length;
    const lastRange = ranges[ranges.length - 1]!;
    const spacerHeight = tableEl
      .querySelector("tbody > tr.kit-virtual-table__spacer td")!
      .getBoundingClientRect().height;
    // Small 1px scrolls within the same row must not re-fire onrangechange.
    viewportEl.scrollTop += 1;
    viewportEl.dispatchEvent(new Event("scroll"));
    viewportEl.scrollTop += 1;
    viewportEl.dispatchEvent(new Event("scroll"));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const afterMicroScrolls = ranges.length;
    host.remove();
    return { lastRange, spacerHeight, afterJump, afterMicroScrolls };
  });
  expect(result.lastRange[0]).toBeGreaterThan(100);
  expect(result.spacerHeight).toBe(result.lastRange[0] * 36);
  expect(result.afterMicroScrolls).toBe(result.afterJump);
});

test("header navigation supports unsortable columns and non-button controls", async ({ page }) => {
  await gotoPage(page, "virtual-table");
  await page.evaluate(async () => {
    const { mount, createRawSnippet } = await import("/node_modules/.vite/deps/svelte.js");
    const { default: VirtualTable } = await import("/src/lib/components/VirtualTable.svelte");
    const host = document.createElement("div");
    host.style.cssText =
      "position:fixed;top:16px;left:16px;width:320px;height:240px;display:flex;flex-direction:column;z-index:2000;background:var(--bg-surface)";
    document.body.append(host);
    const items = Array.from({ length: 10 }, (_, i) => ({ id: i }));
    mount(VirtualTable<{ id: number }>, {
      target: host,
      props: {
        items,
        grid: true,
        unsorted: true,
        "aria-label": "Custom header grid",
        header: createRawSnippet(() => ({
          render: () => "<th>Label</th>",
        })),
        row: createRawSnippet((item: () => { id: number }) => ({
          render: () => `<tr><td>#${item().id}</td><td>ok</td></tr>`,
        })),
      },
    });
    const headerRow = host.querySelector<HTMLTableElement>('table[role="grid"]')!.tHead!.rows[0]!;
    const checkTh = document.createElement("th");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.setAttribute("aria-label", "Select all");
    checkbox.tabIndex = -1;
    checkTh.append(checkbox);
    headerRow.append(checkTh);
  });
  const table = page.getByRole("grid", { name: "Custom header grid" });
  await table.focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  await expect(table.getByRole("columnheader", { name: "Label" })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  const checkbox = table.getByRole("checkbox", { name: "Select all" });
  await expect(checkbox).toBeFocused();
  await page.keyboard.press("Space");
  await expect(checkbox).toBeChecked();
  await page.keyboard.press("ArrowDown");
  await expect(table).toBeFocused();
});

test("disabled header controls leave their columns reachable by arrow keys", async ({ page }) => {
  const table = await focusGrid(page);
  await table.locator("thead tr").evaluate((row) => {
    row.insertAdjacentHTML(
      "afterbegin",
      `<th><button disabled>Action</button></th>
       <th><input type="checkbox" disabled aria-label="Select all"></th>`,
    );
  });
  const headers = table.getByRole("columnheader");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  await expect(headers.nth(0)).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(headers.nth(1)).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(table.getByRole("button", { name: "ID" })).toBeFocused();
});

test("header editors keep their native keys until Escape returns to the column", async ({
  page,
}) => {
  const table = await focusGrid(page);
  await table.locator("thead tr").evaluate((row) => {
    row.insertAdjacentHTML(
      "afterbegin",
      `<th><input tabindex="-1" value="abc"></th>
       <th><textarea tabindex="-1">abc</textarea></th>
       <th><select tabindex="-1" size="2"><option selected>A</option><option>B</option></select></th>`,
    );
  });
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  for (const field of [table.locator("thead input"), table.locator("thead textarea")]) {
    const cell = field.locator("..");
    await expect(cell).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(field).toBeFocused();
    await page.keyboard.press("End");
    await page.keyboard.press("Shift+ArrowLeft");
    await page.keyboard.type("d");
    await expect(field).toHaveValue("abd");
    await page.keyboard.press("Home");
    await page.keyboard.type("x");
    await expect(field).toHaveValue("xabd");
    await page.keyboard.press("ArrowDown");
    await expect(field).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(cell).toBeFocused();
    await page.keyboard.press("ArrowRight");
  }
  const select = table.getByRole("listbox");
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowDown");
  await expect(select).toHaveValue("B");
  await page.keyboard.press("Escape");
  await expect(select).toHaveValue("B");
  await page.keyboard.press("ArrowRight");
  await expect(table.getByRole("button", { name: "ID" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(table).toBeFocused();
});

test("a key that moves to a row not yet rendered keeps it in view once it renders", async ({
  page,
}) => {
  await gotoPage(page, "virtual-table");
  await page.evaluate(async () => {
    const { mount, createRawSnippet } = await import("/node_modules/.vite/deps/svelte.js");
    const { default: VirtualTable } = await import("/src/lib/components/VirtualTable.svelte");
    type Row = { id: number; height: number };
    const host = document.createElement("div");
    host.style.cssText =
      "position:fixed;top:16px;left:16px;width:320px;height:300px;display:flex;flex-direction:column;z-index:2000;background:var(--bg-surface)";
    document.body.append(host);
    // Rows 36, 72, and 108px tall: taller, on average, than the 36px estimate
    // that places rows not yet rendered.
    const items: Row[] = Array.from({ length: 2000 }, (_, i) => ({
      id: i,
      height: 36 * (1 + (i % 3)),
    }));
    mount(VirtualTable<Row>, {
      target: host,
      props: {
        items,
        grid: true,
        unsorted: true,
        "aria-label": "Rows of three heights",
        header: createRawSnippet(() => ({ render: () => "<th>Row</th>" })),
        row: createRawSnippet((item: () => Row, _index: () => number, _active: () => boolean) => ({
          render: () => `<tr style="height:${item().height}px"><td>#${item().id}</td></tr>`,
        })),
      },
    });
  });
  const table = page.getByRole("grid", { name: "Rows of three heights" });
  await table.focus();
  await page.keyboard.press("End");
  const active = table.locator("tbody tr[data-kit-active]");
  await expect(active).toContainText("#1999");
  await expect(active).toBeInViewport({ ratio: 1 });
});

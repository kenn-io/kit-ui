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

async function activeRole(table: Locator): Promise<string | null> {
  return table.evaluate((el) => {
    const id = el.getAttribute("aria-activedescendant");
    const target = id ? document.getElementById(id) : null;
    return target ? target.tagName.toLowerCase() : null;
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
  expect(await activeRole(table)).toBe("th");
  expect(await activeText(table)).toBe("ID");
  await page.keyboard.press("ArrowRight");
  expect(await activeText(table)).toBe("Project");
  await expect(table.locator("thead th[data-kit-active]")).toHaveCount(1);
  // No row is marked while the header is active.
  await expect(table.locator("tbody tr[data-kit-active]")).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(table.getByRole("columnheader", { name: "Project" })).toHaveAttribute(
    "aria-sort",
    "ascending",
  );
  await page.keyboard.press("End");
  expect(await activeText(table)).toBe("Tokens");
  await page.keyboard.press("ArrowDown");
  expect(await activeRole(table)).toBe("tr");
  await expect(readout(page)).toHaveAttribute("data-active", "0");
  await expect(table).toBeFocused();
});

test("Shift+Right and Shift+Left resize the active header's column", async ({ page }) => {
  const table = await focusGrid(page);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  expect(await activeText(table)).toBe("ID");
  const id = table.getByRole("columnheader", { name: "ID" });
  const before = (await id.boundingBox())!.width;
  await page.keyboard.press("Shift+ArrowRight");
  await expect.poll(async () => (await id.boundingBox())!.width).toBeCloseTo(before + 24, 0);
  await page.keyboard.press("Shift+ArrowLeft");
  await expect.poll(async () => (await id.boundingBox())!.width).toBeCloseTo(before, 0);
  // Resizing keeps the header active.
  expect(await activeText(table)).toBe("ID");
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
  const project = table.getByRole("columnheader", { name: "Project" });
  const tokens = table.getByRole("columnheader", { name: "Tokens" });
  await expect
    .poll(async () => (await project.boundingBox())!.width / (await tokens.boundingBox())!.width)
    .toBeCloseTo(2, 1);
  // A narrower box keeps the shares, each column above its minimum.
  await table.locator("xpath=../../..").evaluate((el) => {
    (el as HTMLElement).style.width = "420px";
  });
  await expect
    .poll(async () => (await project.boundingBox())!.width / (await tokens.boundingBox())!.width)
    .toBeCloseTo(2, 1);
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

test("rowCount names the whole list while only part of it is loaded", async ({ page }) => {
  await gotoPage(page, "virtual-table");
  const table = grid(page);
  await expect(readout(page)).toHaveAttribute("data-loaded", "500");
  await expect(table).toHaveAttribute("aria-rowcount", "10001");
});

test("a grid with an active row and an active header passes axe", async ({ page }) => {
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
  expect(await activeRole(table)).toBe("th");
  expect(await run()).toEqual([]);
});

test("the app's keys come first in the rows, the header's while it is active", async ({ page }) => {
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

test("pressing a control in a row leaves the header, even when the control stops the press", async ({
  page,
}) => {
  const table = await focusGrid(page);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  expect(await activeRole(table)).toBe("th");
  // A row control that keeps its press to itself, as selection checkboxes do.
  await table
    .getByRole("row", { name: /^#2(?!\d)/ })
    .locator("td")
    .nth(1)
    .evaluate((cell) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Row control";
      button.addEventListener("pointerdown", (event) => event.stopPropagation());
      cell.append(button);
    });
  await table.getByRole("button", { name: "Row control" }).click();
  await table.focus();
  await expect(table.locator("thead th[data-kit-active]")).toHaveCount(0);
  // Space reaches the app's key again instead of pressing a sort button.
  await page.keyboard.press("Space");
  await expect(readout(page)).toHaveAttribute("data-marked", "1");
  await expect(table.getByRole("columnheader", { name: "ID" })).toHaveAttribute(
    "aria-sort",
    "ascending",
  );
});

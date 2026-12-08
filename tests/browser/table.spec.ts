import { expect, test } from "@playwright/test";
import { contrastBetween, gotoPage, luminanceOf, setTheme } from "./helpers.js";

test.beforeEach(async ({ page }) => {
  await gotoPage(page, "table");
});

const jobs = (page: import("@playwright/test").Page) =>
  page.getByRole("table", { name: "Review jobs" });

async function ids(page: import("@playwright/test").Page): Promise<string[]> {
  return jobs(page).locator("tbody tr td:first-child").allInnerTexts();
}

test("TableSort sorts on header clicks and reports aria-sort", async ({ page }) => {
  const cost = jobs(page).getByRole("columnheader", { name: "Cost" });
  await cost.getByRole("button").click();
  await expect(cost).toHaveAttribute("aria-sort", "descending");
  // The row without a cost stays last.
  expect(await ids(page)).toEqual(["#416", "#412", "#414", "#415", "#413"]);

  await cost.getByRole("button").click();
  await expect(cost).toHaveAttribute("aria-sort", "ascending");
  expect(await ids(page)).toEqual(["#415", "#414", "#412", "#416", "#413"]);
  await expect(jobs(page).getByRole("columnheader", { name: "ID" })).not.toHaveAttribute(
    "aria-sort",
  );
});

// A numeric header reverses its sort button, which once moved the button's
// baseline to the empty arrow slot and dropped the label below the row.
test("numeric and text header labels share a baseline", async ({ page }) => {
  const top = async (name: string) => {
    const header = jobs(page).getByRole("columnheader", { name });
    return header.getByRole("button").evaluate((button) => {
      const label = button.querySelector(".kit-th__label")!;
      const text = [...label.childNodes].find(
        (node) => node.nodeType === Node.TEXT_NODE && node.textContent!.trim() !== "",
      )!;
      const range = document.createRange();
      range.selectNodeContents(text);
      return range.getBoundingClientRect().bottom;
    });
  };
  const repo = await top("Repo");
  expect(Math.abs((await top("Cost")) - repo)).toBeLessThan(1);
  expect(Math.abs((await top("Elapsed")) - repo)).toBeLessThan(1);
});

test("a bare table renders only the table its rows describe", async ({ page }) => {
  const table = page.getByRole("table", { name: "Hosts by region" });
  await expect(table).toHaveClass(/\bregions\b/);
  expect(
    await table.evaluate((element) =>
      [...element.classList].filter((name) => name.startsWith("kit-")),
    ),
  ).toEqual([]);
  expect(
    await table.evaluate((element) =>
      element.parentElement?.classList.contains("kit-table-wrapper"),
    ),
  ).toBe(false);
  expect(await table.evaluate((element) => (element as HTMLTableElement).tBodies.length)).toBe(2);
  await expect(table.getByRole("rowheader", { name: "Frankfurt" })).toBeVisible();
});

// A neutral chip fills with the inset surface, so a stripe of that same color
// hid it. Stripes now tint toward the text color: lighter than the rows in a
// dark theme instead of sinking below them.
test("striped rows tint toward the text and keep neutral chips visible", async ({ page }) => {
  for (const dark of [false, true]) {
    await setTheme(page, { dark });
    const plain = await luminanceOf(jobs(page).getByRole("row", { name: /#412/ }));
    const striped = await luminanceOf(jobs(page).getByRole("row", { name: /#413/ }));
    const chip = await luminanceOf(jobs(page).getByText("queued", { exact: true }));

    const towardText = Math.sign(plain.text - plain.background);
    expect(Math.sign(striped.background - plain.background)).toBe(towardText);
    expect(contrastBetween(chip.background, striped.background)).toBeGreaterThan(1.05);
  }
});

test("a table keeps its width in a box that fits its content", async ({ page }) => {
  const width = await jobs(page).evaluate((table) => {
    const wrapper = table.closest(".kit-table-wrapper") as HTMLElement;
    const box = document.createElement("div");
    box.style.cssText = "position:absolute;top:0;left:0;display:inline-block";
    document.body.append(box);
    box.append(wrapper);
    return {
      wrapper: wrapper.getBoundingClientRect().width,
      table: table.getBoundingClientRect().width,
    };
  });
  expect(width.table).toBeGreaterThan(100);
  expect(width.wrapper).toBeCloseTo(width.table, 0);
});

// Cells once centered as a block, so a cell with a second line pushed its first
// line above the row's buttons. A status right-aligned against the buttons
// moved with their width.
const runnerRows = ["build-linux-01", "build-macos-arm64-runner", "gpu-02"];

/** How far each control row's first text line sits from its button's center. */
async function textOffsets(page: import("@playwright/test").Page): Promise<number[]> {
  return page
    .getByRole("table", { name: "Runners" })
    .locator("tbody tr")
    .filter({ has: page.locator(".kit-button") })
    .evaluateAll((rows) =>
      rows.map((tr) => {
        const text = [...tr.querySelector("td")!.childNodes].find(
          (node) => node.nodeType === Node.TEXT_NODE && node.textContent!.trim() !== "",
        )!;
        const range = document.createRange();
        range.selectNodeContents(text);
        // The first line, in case the label wraps.
        const line = range.getClientRects()[0]!;
        const button = tr.querySelector(".kit-button")!.getBoundingClientRect();
        return line.top + line.height / 2 - (button.top + button.height / 2);
      }),
    );
}

test("a row's text centers on its buttons and statuses start on one edge", async ({ page }) => {
  const runners = page.getByRole("table", { name: "Runners" });
  const offsets = await textOffsets(page);
  expect(offsets).toHaveLength(runnerRows.length);
  for (const offset of offsets) expect(Math.abs(offset)).toBeLessThan(1);
  const starts = await runners
    .locator("tbody tr td:nth-child(2) .kit-chip")
    .evaluateAll((chips) => chips.map((chip) => chip.getBoundingClientRect().left));
  expect(new Set(starts.map(Math.round)).size).toBe(1);
});

test("a table without controls keeps its rows at the plain padding", async ({ page }) => {
  const padding = await jobs(page)
    .locator("tbody td")
    .first()
    .evaluate((cell) => getComputedStyle(cell).paddingTop);
  expect(padding).toBe("6px");
});

// The offset once resolved on :root, so a table under a scoped control height
// kept centering its text on 28px controls.
test("row text follows a scoped control height", async ({ page }) => {
  await page
    .getByRole("table", { name: "Runners" })
    .evaluate((table) => table.style.setProperty("--control-height", "36px"));
  for (const offset of await textOffsets(page)) expect(Math.abs(offset)).toBeLessThan(1);
});

test("row text centers on a large control", async ({ page }) => {
  await page
    .getByRole("table", { name: "Runners" })
    .locator(".kit-button")
    .evaluateAll((buttons) =>
      buttons.forEach((button) => button.classList.replace("kit-button--md", "kit-button--lg")),
    );
  for (const offset of await textOffsets(page)) expect(Math.abs(offset)).toBeLessThan(1);
});

// One button anywhere in the body once padded every text-only row for it.
test("a row without controls keeps the plain padding beside rows with them", async ({ page }) => {
  const padding = await page
    .getByRole("table", { name: "Runners" })
    .getByRole("row", { name: /legacy-01/ })
    .locator("td")
    .first()
    .evaluate((cell) => getComputedStyle(cell).paddingTop);
  expect(padding).toBe("6px");
});

/** Appends a cell holding a small copy of the row's first button and returns
 * how far that button's center sits from the row's first text line. */
async function smallButtonOffset(page: import("@playwright/test").Page): Promise<number> {
  return page
    .getByRole("table", { name: "Runners" })
    .getByRole("row", { name: /build-linux-01/ })
    .evaluate((tr) => {
      const small = tr.querySelector(".kit-button")!.cloneNode(true) as HTMLElement;
      small.classList.replace("kit-button--md", "kit-button--sm");
      small.classList.replace("kit-button--lg", "kit-button--sm");
      const cell = document.createElement("td");
      cell.className = tr.querySelector("td")!.className;
      cell.append(small);
      tr.append(cell);
      const text = [...tr.querySelector("td")!.childNodes].find(
        (node) => node.nodeType === Node.TEXT_NODE && node.textContent!.trim() !== "",
      )!;
      const range = document.createRange();
      range.selectNodeContents(text);
      const line = range.getBoundingClientRect();
      const box = small.getBoundingClientRect();
      return box.top + box.height / 2 - (line.top + line.height / 2);
    });
}

// The small control's drop was fixed at half of 28px minus 24px.
test("a small control centers in a row with a large control", async ({ page }) => {
  await page
    .getByRole("table", { name: "Runners" })
    .getByRole("row", { name: /build-linux-01/ })
    .locator(".kit-button")
    .evaluateAll((buttons) =>
      buttons.forEach((button) => button.classList.replace("kit-button--md", "kit-button--lg")),
    );
  expect(Math.abs(await smallButtonOffset(page))).toBeLessThan(1);
});

test("a small control centers under a scoped control height", async ({ page }) => {
  await page
    .getByRole("table", { name: "Runners" })
    .evaluate((table) => table.style.setProperty("--kit-control-height", "40px"));
  expect(Math.abs(await smallButtonOffset(page))).toBeLessThan(1);
});

// A control two wrappers deep, such as a menu trigger inside an actions
// group, once took the text offset and sat below the row's text.
test("a control two wrappers deep centers on the row's text", async ({ page }) => {
  await page
    .getByRole("table", { name: "Runners" })
    .locator(".actions__row")
    .evaluateAll((rows) =>
      rows.forEach((row) => {
        const wrapper = document.createElement("div");
        row.replaceWith(wrapper);
        wrapper.append(row);
      }),
    );
  for (const offset of await textOffsets(page)) expect(Math.abs(offset)).toBeLessThan(1);
});

// A row's text followed a large control, but a standard control in another
// cell kept the plain padding and sat above it.
test("large and standard controls in one row share a center", async ({ page }) => {
  const offset = await page
    .getByRole("table", { name: "Runners" })
    .getByRole("row", { name: /build-linux-01/ })
    .evaluate((tr) => {
      const buttons = [...tr.querySelectorAll<HTMLElement>(".kit-button")];
      const standard = buttons[0]!.cloneNode(true) as HTMLElement;
      for (const button of buttons) button.classList.replace("kit-button--md", "kit-button--lg");
      const cell = document.createElement("td");
      cell.className = tr.querySelector("td")!.className;
      cell.append(standard);
      tr.append(cell);
      const center = (element: Element) => {
        const box = element.getBoundingClientRect();
        return box.top + box.height / 2;
      };
      return center(standard) - center(buttons[0]!);
    });
  expect(Math.abs(offset)).toBeLessThan(1);
});

// The table didn't count a date range picker as a control.
test("a label beside a date range picker centers on it", async ({ page }) => {
  const offset = await page
    .getByRole("table", { name: "Retention" })
    .locator("tbody tr")
    .first()
    .evaluate((tr) => {
      const range = document.createRange();
      range.selectNodeContents(tr.querySelector("td")!.firstChild!);
      const line = range.getBoundingClientRect();
      const trigger = tr.querySelector(".kit-date-range-picker__trigger")!.getBoundingClientRect();
      return line.top + line.height / 2 - (trigger.top + trigger.height / 2);
    });
  expect(Math.abs(offset)).toBeLessThan(1);
});

// Rows without controls keep the table's middle alignment, as before the
// control geometry.
test("a text-only row keeps one-line cells centered beside a wrapped one", async ({ page }) => {
  const offset = await jobs(page)
    .getByRole("row", { name: /#412/ })
    .evaluate((tr) => {
      const cells = tr.querySelectorAll("td");
      cells[1]!.append(document.createElement("br"), "second line");
      const row = tr.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(cells[0]!.firstChild!);
      const line = range.getBoundingClientRect();
      return line.top + line.height / 2 - (row.top + row.height / 2);
    });
  expect(Math.abs(offset)).toBeLessThan(1);
});

// Control heights were fixed px while text follows the reader's font size, so
// at a larger root size the buttons outgrew the offset the text took.
test("row labels center on their buttons at a 200% root font size", async ({ page }) => {
  await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
  for (const offset of await textOffsets(page)) expect(Math.abs(offset)).toBeLessThan(1);
});

// The first control in a group decided the cell's padding, so a small button
// ahead of a large one pushed the group below the row's text.
test("a small then a large control in one group line up with the label", async ({ page }) => {
  const offset = await page
    .getByRole("table", { name: "Runners" })
    .getByRole("row", { name: /build-linux-01/ })
    .evaluate((tr) => {
      const [small, large] = [...tr.querySelectorAll<HTMLElement>(".kit-button")];
      small!.classList.replace("kit-button--md", "kit-button--sm");
      large!.classList.replace("kit-button--md", "kit-button--lg");
      const range = document.createRange();
      range.selectNodeContents(tr.querySelector("td")!.firstChild!);
      const line = range.getBoundingClientRect();
      const box = large!.getBoundingClientRect();
      return line.top + line.height / 2 - (box.top + box.height / 2);
    });
  expect(Math.abs(offset)).toBeLessThan(1);
});

// Edge roles were resolved on :root, so a border token set on a table's
// wrapper never reached its row dividers.
test("a muted border set on a table's wrapper colors its row dividers", async ({ page }) => {
  const color = await jobs(page).evaluate((table) => {
    (table.closest(".table-host") as HTMLElement).style.setProperty(
      "--border-muted",
      "rgb(255, 0, 0)",
    );
    return getComputedStyle(table.querySelector("tbody td")!).borderBottomColor;
  });
  expect(color).toBe("rgb(255, 0, 0)");
});

// A filter's trigger is a small control, but the table padded it as a
// full-height one, so it sat above its row's label.
test("a label beside a filter dropdown centers on it", async ({ page }) => {
  const offset = await page
    .getByRole("table", { name: "Retention" })
    .getByRole("row", { name: /Sessions shown/ })
    .evaluate((tr) => {
      const range = document.createRange();
      range.selectNodeContents(tr.querySelector("td")!.firstChild!);
      const line = range.getBoundingClientRect();
      const trigger = tr.querySelector(".kit-filter-dropdown__btn")!.getBoundingClientRect();
      return line.top + line.height / 2 - (trigger.top + trigger.height / 2);
    });
  expect(Math.abs(offset)).toBeLessThan(1);
});

/** How far a Retention row's label sits from the center of `selector`. */
async function retentionOffset(
  page: import("@playwright/test").Page,
  row: RegExp,
  selector: string,
): Promise<number> {
  return page
    .getByRole("table", { name: "Retention" })
    .getByRole("row", { name: row })
    .evaluate((tr, target) => {
      const range = document.createRange();
      range.selectNodeContents(tr.querySelector("td")!.firstChild!);
      const line = range.getBoundingClientRect();
      const box = tr.querySelector(target)!.getBoundingClientRect();
      return line.top + line.height / 2 - (box.top + box.height / 2);
    }, selector);
}

// A filter follows a group's local control height, but the table padded it
// as a fixed small control.
test("a filter centers on its label under a local control height", async ({ page }) => {
  await page
    .getByRole("table", { name: "Retention" })
    .evaluate((table) => table.style.setProperty("--kit-control-height", "40px"));
  const offset = await retentionOffset(page, /Sessions shown/, ".kit-filter-dropdown__btn");
  expect(Math.abs(offset)).toBeLessThan(1);
});

// The copy button was a fixed 26px while the table centered text on the
// shared control height.
test("a copy button centers on its label under a scoped control height", async ({ page }) => {
  await page
    .getByRole("table", { name: "Retention" })
    .evaluate((table) => table.style.setProperty("--control-height", "40px"));
  const offset = await retentionOffset(page, /Retention policy ID/, ".kit-copy-btn");
  expect(Math.abs(offset)).toBeLessThan(1);
});

// A marked app control counted only as a cell's direct child.
test("a marked app control inside a wrapper centers on the row's text", async ({ page }) => {
  const offset = await page
    .getByRole("table", { name: "Runners" })
    .getByRole("row", { name: /build-linux-01/ })
    .evaluate((tr) => {
      const control = document.createElement("span");
      control.className = "kit-row-control";
      control.style.cssText = "display:inline-block;width:40px;height:var(--control-height)";
      const wrapper = document.createElement("div");
      wrapper.append(control);
      const cell = document.createElement("td");
      cell.append(wrapper);
      tr.append(cell);
      const range = document.createRange();
      range.selectNodeContents(tr.querySelector("td")!.firstChild!);
      const line = range.getBoundingClientRect();
      const box = control.getBoundingClientRect();
      return line.top + line.height / 2 - (box.top + box.height / 2);
    });
  expect(Math.abs(offset)).toBeLessThan(1);
});

// The header cell's own position outranked a consumer's single-class rule,
// so a pinned header column stopped sticking.
test("a consumer's sticky header class wins and the header rule still draws", async ({ page }) => {
  const style = await jobs(page)
    .getByRole("columnheader", { name: "ID" })
    .evaluate((th) => {
      const sheet = document.createElement("style");
      sheet.textContent = ".pinned-column { position: sticky; left: 0; }";
      document.head.append(sheet);
      th.classList.add("pinned-column");
      const rule = getComputedStyle(th, "::after");
      return { position: getComputedStyle(th).position, rule: rule.height, content: rule.content };
    });
  expect(style).toEqual({ position: "sticky", rule: "1px", content: '""' });
});

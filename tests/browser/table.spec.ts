import { expect, test } from "@playwright/test";
import { contrastBetween, gotoPage, luminanceOf, reloadPage, setTheme } from "./helpers.js";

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

type Page = import("@playwright/test").Page;

/** How far each row's first label line sits from the center of `target` in
 * that row, for the rows of `table` that hold `target` (and match `row`). */
async function labelOffsets(
  page: Page,
  table: string,
  target: string,
  row?: RegExp,
): Promise<number[]> {
  let rows = page
    .getByRole("table", { name: table })
    .locator("tbody tr")
    .filter({
      has: page.locator(target),
    });
  if (row) rows = rows.filter({ hasText: row });
  return rows.evaluateAll(
    (trs, selector) =>
      trs.map((tr) => {
        const text = [...tr.querySelector("td")!.childNodes].find(
          (node) => node.nodeType === Node.TEXT_NODE && node.textContent!.trim() !== "",
        )!;
        const range = document.createRange();
        range.selectNodeContents(text);
        // The first line, in case the label wraps.
        const line = range.getClientRects()[0]!;
        const box = tr.querySelector(selector)!.getBoundingClientRect();
        return line.top + line.height / 2 - (box.top + box.height / 2);
      }),
    target,
  );
}

const runners = (page: Page) => page.getByRole("table", { name: "Runners" });
const linuxRow = (page: Page) => runners(page).getByRole("row", { name: /build-linux-01/ });
const retention = (page: Page) => page.getByRole("table", { name: "Retention" });

/** Restyles the build-linux-01 row's buttons, then appends a cell holding a
 * copy of its first button at `copySize`, taken before the restyle. */
async function resizeLinuxRow(page: Page, sizes: string[], copySize?: string): Promise<void> {
  await linuxRow(page).evaluate(
    (tr, { sizes, copySize }) => {
      const buttons = [...tr.querySelectorAll<HTMLElement>(".kit-button")];
      if (copySize) {
        const copy = buttons[0]!.cloneNode(true) as HTMLElement;
        copy.classList.replace("kit-button--md", `kit-button--${copySize}`);
        const cell = document.createElement("td");
        cell.append(copy);
        tr.append(cell);
      }
      buttons.forEach((button, index) => {
        const size = sizes[Math.min(index, sizes.length - 1)];
        if (size) button.classList.replace("kit-button--md", `kit-button--${size}`);
      });
    },
    { sizes, copySize },
  );
}

/** Gives a Retention row's label a second line, so the row can't center a
 * one-line label by middle alignment alone. */
async function wrapRetentionLabel(page: Page, row: RegExp): Promise<void> {
  await retention(page)
    .getByRole("row", { name: row })
    .evaluate((tr) => tr.querySelector("td")!.append(document.createElement("br"), "second line"));
}

const setVar = (page: Page, table: string, name: string, value: string) =>
  page
    .getByRole("table", { name: table })
    .evaluate((element, [n, v]) => element.style.setProperty(n!, v!), [name, value]);

interface RowCase {
  name: string;
  prepare?: (page: Page) => Promise<unknown>;
  table: string;
  target: string;
  row?: RegExp;
}

// Each case once left a row's label off the center of a control beside it.
const rowCases: RowCase[] = [
  // Cells centered as a block, so a label with a second line rode above.
  { name: "default rows", table: "Runners", target: ".kit-button" },
  {
    name: "a scoped control height",
    prepare: (page) => setVar(page, "Runners", "--control-height", "36px"),
    table: "Runners",
    target: ".kit-button",
  },
  {
    name: "a small control in a row with a large control",
    prepare: (page) => resizeLinuxRow(page, ["lg"], "sm"),
    table: "Runners",
    target: ".kit-button--sm",
  },
  {
    name: "a small control under a scoped control height",
    prepare: async (page) => {
      await setVar(page, "Runners", "--kit-control-height", "40px");
      await resizeLinuxRow(page, [], "sm");
    },
    table: "Runners",
    target: ".kit-button--sm",
  },
  {
    name: "a control two wrappers deep",
    prepare: (page) =>
      runners(page)
        .locator(".actions__row")
        .evaluateAll((rows) =>
          rows.forEach((row) => {
            const wrapper = document.createElement("div");
            row.replaceWith(wrapper);
            wrapper.append(row);
          }),
        ),
    table: "Runners",
    target: ".kit-button",
  },
  {
    name: "large and standard controls in separate cells",
    prepare: (page) => resizeLinuxRow(page, ["lg"], "md"),
    table: "Runners",
    target: ".kit-button--md",
  },
  {
    name: "a date range picker",
    prepare: (page) => wrapRetentionLabel(page, /Keep sessions from/),
    table: "Retention",
    target: ".kit-date-range-picker__trigger",
  },
  {
    name: "a 200% root font size",
    prepare: (page) => page.evaluate(() => (document.documentElement.style.fontSize = "200%")),
    table: "Runners",
    target: ".kit-button",
  },
  {
    name: "a small then a large control in one group",
    prepare: (page) => resizeLinuxRow(page, ["sm", "lg"]),
    table: "Runners",
    target: ".kit-button--lg",
  },
  {
    name: "a filter dropdown",
    prepare: (page) => wrapRetentionLabel(page, /Sessions shown/),
    table: "Retention",
    target: ".kit-filter-dropdown__btn",
  },
  {
    name: "a filter under a local control height",
    prepare: (page) => setVar(page, "Retention", "--kit-control-height", "40px"),
    table: "Retention",
    target: ".kit-filter-dropdown__btn",
  },
  {
    name: "a copy button under a scoped control height",
    prepare: async (page) => {
      await setVar(page, "Retention", "--control-height", "40px");
      await wrapRetentionLabel(page, /Retention policy ID/);
    },
    table: "Retention",
    target: ".kit-copy-btn",
  },
  {
    // A copy button after a small button didn't count as the taller control.
    name: "a small button then a copy button in one group",
    prepare: async (page) => {
      await resizeLinuxRow(page, ["sm"]);
      await page.evaluate(() => {
        const copy = document
          .querySelector('table[aria-label="Retention"] .kit-copy-btn')!
          .cloneNode(true) as HTMLElement;
        const row = [...document.querySelectorAll('table[aria-label="Runners"] tbody tr')].find(
          (tr) => tr.textContent!.includes("build-linux-01"),
        )!;
        const small = row.querySelector(".kit-button--sm")!;
        small.after(copy);
      });
    },
    table: "Runners",
    target: ".kit-copy-btn",
  },
  {
    name: "a marked app control inside a wrapper",
    prepare: (page) =>
      linuxRow(page).evaluate((tr) => {
        const control = document.createElement("span");
        control.className = "kit-row-control";
        control.style.cssText = "display:inline-block;width:40px;height:var(--control-height)";
        const wrapper = document.createElement("div");
        wrapper.append(control);
        const cell = document.createElement("td");
        cell.append(wrapper);
        tr.append(cell);
      }),
    table: "Runners",
    target: ".kit-row-control",
  },
];

test("a row's text centers on its buttons", async ({ page }) => {
  for (const [index, rowCase] of rowCases.entries()) {
    await test.step(rowCase.name, async () => {
      if (index > 0) await reloadPage(page);
      await rowCase.prepare?.(page);
      const offsets = await labelOffsets(page, rowCase.table, rowCase.target, rowCase.row);
      expect(offsets.length, rowCase.name).toBeGreaterThan(0);
      for (const offset of offsets) expect(Math.abs(offset), rowCase.name).toBeLessThan(1);
    });
  }
});

// One button anywhere in the body once padded every text-only row for it, and
// once read every row's cells from the top.
test("a row without controls keeps the plain geometry beside rows with them", async ({ page }) => {
  const legacy = runners(page).getByRole("row", { name: /legacy-01/ });
  const label = legacy.locator("td").first();
  expect(await label.evaluate((cell) => getComputedStyle(cell).paddingTop)).toBe("6px");
  const offset = await legacy.evaluate((tr) => {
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

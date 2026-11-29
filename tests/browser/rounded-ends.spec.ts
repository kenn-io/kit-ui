import { expect, test, type Locator, type Page } from "@playwright/test";
import { gotoPage } from "./helpers.js";

// Round ends take horizontal room from text and push edge icons
// off-center. A label at a round end gets back the curve's average lost
// width, half-height × (1 − π/4) for a full pill; an icon there sits as far
// from the edge as from the top and bottom. Square ends keep plain padding.

const LOST = 1 - Math.PI / 4;

interface Geometry {
  height: number;
  borderStart: number;
  paddingStart: number;
  paddingEnd: number;
  labelStart: number;
  labelEnd: number;
  iconStart: number | null;
  iconEnd: number | null;
  iconTop: number | null;
}

async function geometry(el: Locator): Promise<Geometry> {
  return el.evaluate((node) => {
    const box = node.getBoundingClientRect();
    const style = getComputedStyle(node);
    const label = node.querySelector(".kit-button__label, .kit-chip__label")!;
    const labelBox = label.getBoundingClientRect();
    const icon = node.querySelector(":scope > svg, :scope > .kit-chip__trailing svg");
    const iconBox = icon?.getBoundingClientRect();
    return {
      height: box.height,
      borderStart: parseFloat(style.borderLeftWidth),
      paddingStart: parseFloat(style.paddingLeft),
      paddingEnd: parseFloat(style.paddingRight),
      labelStart: labelBox.left - box.left,
      labelEnd: box.right - labelBox.right,
      iconStart: iconBox ? iconBox.left - box.left : null,
      iconEnd: iconBox ? box.right - iconBox.right : null,
      iconTop: iconBox ? iconBox.top - box.top : null,
    };
  });
}

function rowButton(page: Page, row: string, cls: string): Locator {
  return page.locator(`[data-rounded-ends="${row}"] .${cls}`);
}

test("square button ends keep plain padding", async ({ page }) => {
  await gotoPage(page, "button");
  const label = await geometry(rowButton(page, "square", "rounded-ends__label-only"));
  expect(label.labelStart).toBeCloseTo(label.borderStart + label.paddingStart, 1);
  expect(label.labelEnd).toBeCloseTo(label.borderStart + label.paddingEnd, 1);

  const leading = await geometry(rowButton(page, "square", "rounded-ends__leading"));
  expect(leading.iconStart!).toBeCloseTo(leading.borderStart + leading.paddingStart, 1);
});

test("pill button labels get back the room the round ends take", async ({ page }) => {
  await gotoPage(page, "button");
  for (const cls of ["rounded-ends__label-only", "rounded-ends__leading"]) {
    const g = await geometry(rowButton(page, "pill", cls));
    const inset = (g.height / 2) * LOST;
    expect(g.labelEnd, cls).toBeCloseTo(g.borderStart + g.paddingEnd + inset, 0);
    if (cls === "rounded-ends__label-only") {
      expect(g.labelStart, cls).toBeCloseTo(g.borderStart + g.paddingStart + inset, 0);
    }
  }
});

test("pill button edge icons sit centered in the round end", async ({ page }) => {
  await gotoPage(page, "button");
  for (const cls of ["rounded-ends__leading", "rounded-ends__lg"]) {
    const g = await geometry(rowButton(page, "pill", cls));
    expect(Math.abs(g.iconStart! - g.iconTop!), cls).toBeLessThanOrEqual(0.75);
  }
  const trailing = await geometry(rowButton(page, "pill", "rounded-ends__trailing"));
  expect(Math.abs(trailing.iconEnd! - trailing.iconTop!)).toBeLessThanOrEqual(0.75);
});

test("a flat end set through --kit-button-radius-end keeps plain padding", async ({ page }) => {
  await gotoPage(page, "button");
  const button = rowButton(page, "pill", "rounded-ends__label-only");
  await button.evaluate((node) =>
    (node as HTMLElement).style.setProperty("--kit-button-radius-end", "0px"),
  );
  const g = await geometry(button);
  expect(g.labelEnd).toBeCloseTo(g.borderStart + g.paddingEnd, 1);
  expect(g.labelStart).toBeGreaterThan(g.borderStart + g.paddingStart + 1);
});

test("chip labels get back the room the round ends take", async ({ page }) => {
  await gotoPage(page, "chip");
  const chip = page.getByTestId("chip-trailing");
  const g = await geometry(chip);
  // The label starts the chip; the trailing chevron ends it.
  expect(g.labelStart).toBeCloseTo(g.paddingStart + (g.height / 2) * LOST, 0);
  expect(g.iconEnd!).toBeCloseTo(g.paddingEnd, 1);
});

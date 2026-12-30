import { expect, test, type Locator, type Page } from "@playwright/test";
import { gotoPage } from "./helpers.js";

// Round ends remove horizontal room from text: r²(1 − π/4) / half-height
// (half-height × (1 − π/4) for a full pill). Labels touching a curved end get
// that room back; edge icons pull in by the same amount, clamped at their
// concentric floor so they never sit closer to the side edge than to the top
// and bottom. Square ends keep plain padding.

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
    const label = node.querySelector(
      ".kit-button__label, .kit-filter-dropdown__trigger-label, .kit-select-dropdown__value-box",
    )!;
    const labelBox = label.getBoundingClientRect();
    const icon = node.querySelector(":scope > svg");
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

test("pill button edge icons shift symmetrically and respect their concentric floor", async ({
  page,
}) => {
  await gotoPage(page, "button");

  // md pill (28px, px=14): curve is ~3px, well above the concentric floor (7px).
  const leading = await geometry(rowButton(page, "pill", "rounded-ends__leading"));
  const mdCurve = (leading.height / 2) * LOST;
  expect(leading.iconStart!).toBeCloseTo(leading.borderStart + leading.paddingStart - mdCurve, 0);
  expect(leading.iconStart!).toBeGreaterThanOrEqual(leading.iconTop! - 0.5);

  const trailing = await geometry(rowButton(page, "pill", "rounded-ends__trailing"));
  expect(trailing.iconEnd!).toBeCloseTo(trailing.borderStart + trailing.paddingEnd - mdCurve, 0);
  expect(trailing.iconEnd!).toBeGreaterThanOrEqual(trailing.iconTop! - 0.5);

  // lg pill (36px, px=12): curve (~3.86px) would push past concentric (11px),
  // so it clamps to match the icon's top/bottom gap.
  const lg = await geometry(rowButton(page, "pill", "rounded-ends__lg"));
  expect(Math.abs(lg.iconStart! - lg.iconTop!)).toBeLessThanOrEqual(0.75);
});

test("split buttons flatten only the end whose radius is set to 0", async ({ page }) => {
  await gotoPage(page, "button");
  const endFlat = rowButton(page, "pill", "rounded-ends__label-only");
  await endFlat.evaluate((node) =>
    (node as HTMLElement).style.setProperty("--kit-button-radius-end", "0px"),
  );
  const gEnd = await geometry(endFlat);
  expect(gEnd.labelEnd).toBeCloseTo(gEnd.borderStart + gEnd.paddingEnd, 1);
  expect(gEnd.labelStart).toBeGreaterThan(gEnd.borderStart + gEnd.paddingStart + 1);

  const startFlat = rowButton(page, "pill", "rounded-ends__label-only");
  await startFlat.evaluate((node) => {
    const el = node as HTMLElement;
    el.style.removeProperty("--kit-button-radius-end");
    el.style.setProperty("--kit-button-radius-start", "0px");
  });
  const gStart = await geometry(startFlat);
  expect(gStart.labelStart).toBeCloseTo(gStart.borderStart + gStart.paddingStart, 1);
  expect(gStart.labelEnd).toBeGreaterThan(gStart.borderStart + gStart.paddingEnd + 1);
});

test("trailing text content does not add an end margin onto the label", async ({ page }) => {
  await gotoPage(page, "button");
  const nextBtn = page
    .locator(".demo-section", {
      has: page.locator(".demo-section__title", { hasText: "Icon and trailing content" }),
    })
    .locator(".kit-button")
    .first();
  await nextBtn.evaluate((node) =>
    (node as HTMLElement).style.setProperty("--kit-control-radius", "999px"),
  );
  const marginEnd = await nextBtn
    .locator(".kit-button__label")
    .evaluate((el) => parseFloat(getComputedStyle(el).marginRight));
  expect(marginEnd).toBeCloseTo(0, 1);
});

test("pill action grid balances FilterDropdown, Button, and outer SegmentedControl ends", async ({
  page,
}) => {
  await gotoPage(page, "adaptive-action-grid");
  await page.getByTitle("Item corner radius").click();
  await page.getByRole("option", { name: "Pill" }).click();

  const pane = page.locator(".sizing-pane").first();

  // FilterDropdown: leading icon shifts toward curve, trailing label gets +curve.
  const filter = await geometry(pane.locator(".kit-filter-dropdown__btn").first());
  const filterCurve = (filter.height / 2) * LOST;
  expect(filter.labelEnd).toBeCloseTo(filter.borderStart + filter.paddingEnd + filterCurve, 0);
  expect(filter.iconStart!).toBeGreaterThanOrEqual(filter.iconTop! - 0.75);
  expect(filter.iconStart!).toBeLessThan(filter.borderStart + filter.paddingStart - 1);

  // SegmentedControl (borderless): outer ends get +curve, flat inner edges stay at 10px.
  const segPaddings = await pane.locator(".kit-segmented__btn").evaluateAll((els) =>
    els.map((el) => {
      const s = getComputedStyle(el);
      return {
        height: el.getBoundingClientRect().height,
        left: parseFloat(s.paddingLeft),
        right: parseFloat(s.paddingRight),
      };
    }),
  );
  const segCurve = (segPaddings[0]!.height / 2) * LOST;
  expect(segPaddings[0]!.left).toBeCloseTo(10 + segCurve, 0);
  expect(segPaddings[0]!.right).toBeCloseTo(10, 1);
  expect(segPaddings[1]!.left).toBeCloseTo(10, 1);
  expect(segPaddings[1]!.right).toBeCloseTo(10, 1);
  expect(segPaddings[2]!.left).toBeCloseTo(10, 1);
  expect(segPaddings[2]!.right).toBeCloseTo(10 + segCurve, 0);
});

test("pill SelectDropdown adds curve space to the value and clamps the chevron", async ({
  page,
}) => {
  await gotoPage(page, "select-dropdown");
  const trigger = page.locator(".kit-select-dropdown__trigger").first();
  await trigger.evaluate((node) =>
    (node as HTMLElement).style.setProperty("--kit-control-radius", "999px"),
  );
  const g = await geometry(trigger);
  const curve = (g.height / 2) * LOST;
  expect(g.labelStart).toBeCloseTo(g.borderStart + g.paddingStart + curve, 0);
  expect(Math.abs(g.iconEnd! - g.iconTop!)).toBeLessThanOrEqual(0.75);
});

test("pill MenuTrigger adds curve space to text triggers", async ({ page }) => {
  await gotoPage(page, "menu");
  const trigger = page.locator(".kit-menu__trigger").first();
  await trigger.evaluate((node) =>
    (node as HTMLElement).style.setProperty("--kit-control-radius", "999px"),
  );
  const metrics = await trigger.evaluate((node) => {
    const s = getComputedStyle(node);
    return {
      height: node.getBoundingClientRect().height,
      paddingLeft: parseFloat(s.paddingLeft),
      paddingRight: parseFloat(s.paddingRight),
    };
  });
  const curve = (metrics.height / 2) * LOST;
  expect(metrics.paddingLeft).toBeCloseTo(8 + curve, 0);
  expect(metrics.paddingRight).toBeCloseTo(8 + curve, 0);
});

test("a pill label's own font does not change its rounded-end inset", async ({ page }) => {
  await gotoPage(page, "button");
  const label = rowButton(page, "pill", "rounded-ends__label-only").locator(".kit-button__label");
  const inset = () => label.evaluate((n) => parseFloat(getComputedStyle(n).marginInlineStart));
  const before = await inset();
  await label.evaluate((n) => ((n as HTMLElement).style.fontSize = "24px"));
  expect(await inset()).toBeCloseTo(before, 1);
});

test("a tall FilterDropdown badge floors on the inherited half-height", async ({ page }) => {
  await gotoPage(page, "filter-dropdown");
  await page.evaluate(() =>
    document.documentElement.style.setProperty("--kit-control-height", "40px"),
  );
  const badge = page.locator(".kit-filter-dropdown__badge:last-child").first();
  const end = await badge.evaluate((n) => parseFloat(getComputedStyle(n).marginInlineEnd));
  expect(end).toBeCloseTo(0, 1);
});

test("one class of the app's own sets a button's documented radius", async ({ page }) => {
  await gotoPage(page, "button");
  await page.evaluate(async () => {
    // First in the document, so only a stronger rule could win, not a later one.
    const style = document.createElement("style");
    style.textContent = `
      .app-flat-end { --kit-button-radius-end: 0px; }
      .app-round { --kit-button-radius: 9px; }`;
    document.head.prepend(style);
    const [{ mount }, { default: Button }] = await Promise.all([
      import("/node_modules/.vite/deps/svelte.js"),
      import("/src/lib/components/Button.svelte"),
    ]);
    const host = document.createElement("div");
    document.body.replaceChildren(host);
    for (const size of ["sm", "md"] as const) {
      for (const name of ["app-flat-end", "app-round"]) {
        mount(Button, { target: host, props: { size, class: name, label: `${size} ${name}` } });
      }
    }
  });
  for (const size of ["sm", "md"]) {
    const flat = page.getByRole("button", { name: `${size} app-flat-end` });
    await expect(flat).toHaveCSS("border-top-right-radius", "0px");
    await expect(flat).not.toHaveCSS("border-top-left-radius", "0px");
    const round = page.getByRole("button", { name: `${size} app-round` });
    await expect(round).toHaveCSS("border-radius", "9px");
  }
});

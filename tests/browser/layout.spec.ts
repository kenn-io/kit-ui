import { expect, test } from "@playwright/test";
import { gotoPage } from "./helpers.js";

test.describe("Layout primitives", () => {
  test("VStack applies dividers and shrinks unbreakable text without overflow", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await gotoPage(page, "layout");
    const host = page.getByTestId("vstack-demo");
    await host.evaluate((el) => {
      (el as HTMLElement).style.width = "220px";
    });

    const longChild = page.getByTestId("vstack-long-child");
    const box = await longChild.boundingBox();
    expect(box!.width).toBeLessThanOrEqual(220.5);
    expect(await longChild.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);

    // Adjacent children after the first get a 1px top divider.
    const borders = await host
      .locator(".kit-vstack > *")
      .evaluateAll((nodes) => nodes.map((n) => getComputedStyle(n).borderTopWidth));
    expect(borders).toEqual(["0px", "1px", "1px"]);
  });

  test("HStack wraps items cleanly onto multiple rows in narrow containers", async ({ page }) => {
    await gotoPage(page, "layout");
    const host = page.getByTestId("hstack-demo");
    await host.evaluate((el) => {
      (el as HTMLElement).style.width = "220px";
    });

    const ys = await host
      .locator(".kit-hstack > *")
      .evaluateAll((nodes) => nodes.map((n) => Math.round(n.getBoundingClientRect().top)));
    expect(new Set(ys).size).toBeGreaterThan(1);
    expect(await host.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  });

  test("Spread keeps leading and trailing regions at opposite edges without overflow", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await gotoPage(page, "layout");
    const host = page.getByTestId("spread-demo");
    const spread = host.locator(".kit-spread");
    const start = spread.locator(".kit-spread__start");
    const end = spread.locator(".kit-spread__end");

    const [spreadBox, startBox, endBox] = await Promise.all([
      spread.boundingBox(),
      start.boundingBox(),
      end.boundingBox(),
    ]);
    expect(startBox!.x).toBeCloseTo(spreadBox!.x, 0);
    expect(endBox!.x + endBox!.width).toBeCloseTo(spreadBox!.x + spreadBox!.width, 0);
    expect(endBox!.x).toBeGreaterThan(startBox!.x + startBox!.width);
  });

  test("AutoGrid shows multiple columns wide and collapses to one column with zero overflow when narrow", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await gotoPage(page, "layout");
    const host = page.getByTestId("autogrid-demo");

    const wideTops = await host
      .locator(".kit-auto-grid > *")
      .evaluateAll((nodes) => nodes.map((n) => Math.round(n.getBoundingClientRect().top)));
    // At desktop width, multiple cards sit on the first row.
    expect(wideTops.filter((y) => y === wideTops[0]).length).toBeGreaterThan(1);

    // Narrower than minWidth="sm" (12rem = 192px): collapses to 1 column with no overflow.
    await host.evaluate((el) => {
      (el as HTMLElement).style.width = "160px";
    });
    const narrowLefts = await host
      .locator(".kit-auto-grid > *")
      .evaluateAll((nodes) => nodes.map((n) => Math.round(n.getBoundingClientRect().left)));
    expect(new Set(narrowLefts).size).toBe(1);
    expect(await host.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  });

  test("SplitPane resizes, exposes sideRef, and switches to detail mode on mobile", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await gotoPage(page, "layout");
    const host = page.getByTestId("splitpane-demo");
    const side = host.locator(".kit-split-pane__side");
    const main = host.locator(".kit-split-pane__main");

    await expect(page.getByTestId("split-side-bound")).toHaveText("sideRef bound: yes");

    const [sideBefore, mainBefore] = await Promise.all([side.boundingBox(), main.boundingBox()]);
    expect(Math.round(sideBefore!.width)).toBe(260);
    expect(mainBefore!.x).toBeGreaterThan(sideBefore!.x + sideBefore!.width - 1);

    // Keyboard resize widens the side pane.
    const handle = host.getByRole("separator", { name: "Resize item list" });
    await handle.focus();
    await page.keyboard.press("ArrowRight");
    const sideAfter = await side.boundingBox();
    expect(sideAfter!.width).toBeGreaterThan(sideBefore!.width);

    // Mobile <=760px in detail mode shows side initially, then swaps to main when an item is picked.
    await page.setViewportSize({ width: 640, height: 900 });
    await expect(side).toBeVisible();
    await expect(main).toBeHidden();

    await side.getByRole("button", { name: "Audit token usage across apps" }).click();
    await expect(side).toBeHidden();
    await expect(main).toBeVisible();
    await expect(page.getByTestId("split-selected-title")).toHaveText(
      "Audit token usage across apps",
    );

    await main.getByRole("button", { name: "Back" }).click();
    await expect(side).toBeVisible();
    await expect(main).toBeHidden();
  });

  test("SplitPane with sidePosition right places inspector on the right and stacks on mobile", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await gotoPage(page, "layout");
    const host = page.getByTestId("splitpane-right-demo");
    const side = host.locator(".kit-split-pane__side");
    const main = host.locator(".kit-split-pane__main");

    const [sideWide, mainWide] = await Promise.all([side.boundingBox(), main.boundingBox()]);
    expect(Math.round(sideWide!.width)).toBe(220);
    expect(sideWide!.x).toBeGreaterThanOrEqual(mainWide!.x + mainWide!.width - 1);

    await page.setViewportSize({ width: 640, height: 900 });
    const [sideNarrow, mainNarrow] = await Promise.all([side.boundingBox(), main.boundingBox()]);
    expect(sideNarrow!.y).toBeGreaterThanOrEqual(mainNarrow!.y + mainNarrow!.height - 1);
  });
});

import { expect, test, type Locator, type Page } from "@playwright/test";
import { colorContrast, gotoPage, setTheme } from "./helpers.js";

async function shot(locator: Locator): Promise<Buffer> {
  return locator.screenshot({ animations: "disabled" });
}

async function finishTransitions(page: Page): Promise<void> {
  await page.evaluate(() => {
    for (const anim of document.getAnimations()) {
      if (anim instanceof CSSTransition) anim.finish();
    }
  });
}

test.describe("forced-colors mode", () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ forcedColors: "active" });
  });

  test("Toggle distinguishes on and off states", async ({ page }) => {
    await gotoPage(page, "toggle");
    const toggle = page.locator(".kit-toggle").first();
    const input = toggle.locator('input[role="switch"]');
    const track = toggle.locator(".kit-toggle__track");

    const before = await shot(track);
    const bgBefore = await track.evaluate((el) => getComputedStyle(el).backgroundColor);
    if (await input.isChecked()) await input.uncheck();
    else await input.check();
    const after = await shot(track);
    const bgAfter = await track.evaluate((el) => getComputedStyle(el).backgroundColor);

    expect(bgAfter).not.toBe(bgBefore);
    expect(Buffer.compare(before, after)).not.toBe(0);
  });

  test("RadioGroup distinguishes chosen and unchosen options", async ({ page }) => {
    await gotoPage(page, "radio-group");
    const group = page.locator(".kit-radio-group").first();
    const options = group.locator(".kit-radio-group__option");
    const firstMark = options.nth(0).locator(".kit-radio-group__mark");
    const secondMark = options.nth(1).locator(".kit-radio-group__mark");

    await options.nth(0).click();
    const firstShot = await shot(group);
    const firstCheckedBg = await firstMark.evaluate((el) => getComputedStyle(el).backgroundColor);
    const secondUncheckedBg = await secondMark.evaluate(
      (el) => getComputedStyle(el).backgroundColor,
    );
    expect(firstCheckedBg).not.toBe(secondUncheckedBg);

    await options.nth(1).click();
    const secondShot = await shot(group);
    expect(Buffer.compare(firstShot, secondShot)).not.toBe(0);
  });

  test("SegmentedControl distinguishes the active segment in boxed and borderless variants", async ({
    page,
  }) => {
    await gotoPage(page, "segmented-control");
    for (const selector of [
      ".kit-segmented:not(.kit-segmented--borderless)",
      ".kit-segmented--borderless",
    ]) {
      const control = page.locator(selector).first();
      const buttons = control.locator(".kit-segmented__btn");

      await buttons.nth(0).click();
      const firstShot = await shot(control);
      const firstBg = await buttons.nth(0).evaluate((el) => getComputedStyle(el).backgroundColor);
      const secondBg = await buttons.nth(1).evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(firstBg, selector).not.toBe(secondBg);

      await buttons.nth(1).click();
      const secondShot = await shot(control);
      expect(Buffer.compare(firstShot, secondShot), selector).not.toBe(0);
    }
  });

  test("Tabs distinguishes the selected tab", async ({ page }) => {
    await gotoPage(page, "tabs");
    const list = page.locator(".kit-tabs--underline .kit-tabs__list").first();
    const tabs = list.locator(".kit-tabs__tab");

    await tabs.nth(0).click();
    await page.mouse.move(0, 0);
    const firstShot = await shot(list);
    const selectedBg = await tabs.nth(0).evaluate((el) => getComputedStyle(el).backgroundColor);
    const otherBg = await tabs.nth(1).evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(selectedBg).not.toBe(otherBg);

    await tabs.nth(1).click();
    await page.mouse.move(0, 0);
    const secondShot = await shot(list);
    expect(Buffer.compare(firstShot, secondShot)).not.toBe(0);
  });

  test("IconButton distinguishes pressed and unpressed states, including while hovered", async ({
    page,
  }) => {
    await gotoPage(page, "icon-button");
    const toggle = page.locator(".kit-icon-button[aria-pressed]").first();

    await page.mouse.move(0, 0);
    await finishTransitions(page);
    const before = await shot(toggle);
    const bgBefore = await toggle.evaluate((el) => getComputedStyle(el).backgroundColor);
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await finishTransitions(page);
    const hoveredPressedBg = await toggle.evaluate((el) => getComputedStyle(el).backgroundColor);
    await page.mouse.move(0, 0);
    await finishTransitions(page);
    const after = await shot(toggle);
    const restingPressedBg = await toggle.evaluate((el) => getComputedStyle(el).backgroundColor);

    expect(restingPressedBg).not.toBe(bgBefore);
    expect(hoveredPressedBg).toBe(restingPressedBg);
    expect(Buffer.compare(before, after)).not.toBe(0);
  });

  test("StatusDot distinguishes working, stale, unclean, and quiet", async ({ page }) => {
    await gotoPage(page, "status-dot");
    const working = page.locator(".kit-status-dot--working").first();
    const stale = page.locator(".kit-status-dot--stale").first();
    const unclean = page.locator(".kit-status-dot--unclean").first();
    const quiet = page.locator(".kit-status-dot--quiet").first();

    async function paddedShot(dot: Locator): Promise<Buffer> {
      const box = (await dot.boundingBox())!;
      const cx = Math.round(box.x + box.width / 2);
      const cy = Math.round(box.y + box.height / 2);
      return page.screenshot({
        clip: { x: cx - 6, y: cy - 6, width: 12, height: 12 },
        animations: "disabled",
      });
    }

    const [workingShot, staleShot, uncleanShot, quietShot] = await Promise.all([
      paddedShot(working),
      paddedShot(stale),
      paddedShot(unclean),
      paddedShot(quiet),
    ]);
    expect(Buffer.compare(workingShot, quietShot)).not.toBe(0);
    expect(Buffer.compare(staleShot, quietShot)).not.toBe(0);
    expect(Buffer.compare(uncleanShot, quietShot)).not.toBe(0);
    expect(Buffer.compare(workingShot, staleShot)).not.toBe(0);
    expect(Buffer.compare(workingShot, uncleanShot)).not.toBe(0);
    expect(Buffer.compare(staleShot, uncleanShot)).not.toBe(0);
  });

  test("ColorInput keeps swatch and well colors visible and shows focus on a selected swatch", async ({
    page,
  }) => {
    await gotoPage(page, "color-input");
    const control = page.locator(".kit-color-input:has(.kit-color-input__swatch)").first();
    const well = control.locator(".kit-color-input__well");
    const swatches = control.locator(".kit-color-input__swatch");
    const colors = await swatches.evaluateAll((els) =>
      els.map((el) => getComputedStyle(el).backgroundColor),
    );
    expect(new Set(colors).size).toBeGreaterThan(2);

    const swatch0 = swatches.nth(0);
    const swatch1 = swatches.nth(1);
    await swatch0.click();
    const wellAfter0 = await well.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(wellAfter0).toBe(colors[0]);

    await swatch1.click();
    const wellAfter1 = await well.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(wellAfter1).toBe(colors[1]);
    expect(wellAfter1).not.toBe(wellAfter0);

    // Tabbing onto and away from a selected swatch must visibly change its focus ring.
    await swatch0.focus();
    await page.keyboard.press("Tab");
    await expect(swatch1).toBeFocused();
    const focusedSelected = await shot(control);
    await page.keyboard.press("Tab");
    await expect(swatch1).not.toBeFocused();
    const unfocusedSelected = await shot(control);
    expect(Buffer.compare(focusedSelected, unfocusedSelected)).not.toBe(0);
  });

  test("SearchByMeaningRow keeps progress fill visible", async ({ page }) => {
    await gotoPage(page, "search-by-meaning");
    const row = page.getByTestId("meaning-downloading");
    const progress = row.locator(".kit-search-by-meaning__progress");
    const fill = row.locator(".kit-search-by-meaning__fill");

    const colors = await progress.evaluate((bar) => {
      const inner = bar.querySelector(".kit-search-by-meaning__fill")!;
      return {
        barBg: getComputedStyle(bar).backgroundColor,
        fillBg: getComputedStyle(inner).backgroundColor,
      };
    });
    expect(colors.fillBg).not.toBe(colors.barBg);
    expect(await fill.evaluate((el) => el.getBoundingClientRect().width)).toBeGreaterThan(0);
  });

  test("Calendar keeps activity bars on hover and readable outlined days across themes", async ({
    page,
  }) => {
    await gotoPage(page, "calendar");
    const strip = page.locator(".kit-calendar--strip").first();
    const quietDay = strip.locator(".kit-calendar__day:not([data-activity])").first();
    const step1 = strip.locator('.kit-calendar__day[data-activity="1"]').first();
    const step4 = strip.locator('.kit-calendar__day[data-activity="4"]').first();

    const readBg = (day: Locator) =>
      day.evaluate((el) => {
        const style = getComputedStyle(el);
        return {
          image: style.backgroundImage,
          size: style.backgroundSize,
          color: style.color,
          bg: style.backgroundColor,
        };
      });

    const styles = await Promise.all([quietDay, step1, step4].map(readBg));
    expect(styles[0]!.image).toBe("none");
    expect(styles[1]!.image).not.toBe("none");
    expect(styles[2]!.image).not.toBe("none");
    expect(styles[1]!.size).not.toBe(styles[2]!.size);

    // Outlined quiet strip day and hovered busy strip day keep system contrast even under opposing dark theme.
    await setTheme(page, { dark: true });
    await page.emulateMedia({ forcedColors: "active", colorScheme: "light" });
    await quietDay.click();
    await expect(quietDay).toHaveClass(/\boutlined\b/);
    await finishTransitions(page);
    const outlinedStyle = await readBg(quietDay);
    expect(colorContrast(outlinedStyle.color, outlinedStyle.bg)).toBeGreaterThanOrEqual(4.5);

    await step4.hover();
    await finishTransitions(page);
    const hoveredStripStyle = await readBg(step4);
    expect(hoveredStripStyle.image).not.toBe("none");
    expect(colorContrast(hoveredStripStyle.color, hoveredStripStyle.bg)).toBeGreaterThanOrEqual(
      4.5,
    );

    // Hovering a busy grid day (unselected and selected) keeps its activity bar and step width.
    const activityGrid = page
      .locator(".kit-calendar:not(.kit-calendar--strip):has(.kit-calendar__day[data-activity])")
      .first();
    const busyGridDay = activityGrid
      .locator('.kit-calendar__day[data-activity]:not([aria-disabled="true"])')
      .first();
    const beforeHover = await readBg(busyGridDay);
    await busyGridDay.hover();
    const duringHover = await readBg(busyGridDay);
    expect(duringHover.image).not.toBe("none");
    expect(duringHover.size).toBe(beforeHover.size);

    await busyGridDay.click();
    await busyGridDay.hover();
    const selectedHover = await readBg(busyGridDay);
    expect(selectedHover.image).not.toBe("none");
    expect(selectedHover.size).toBe(beforeHover.size);
  });

  test("TopBar keeps tab indicator dots visible", async ({ page }) => {
    await gotoPage(page, "top-bar");
    const tabWithDot = page.locator(".kit-top-bar__tab:has(.kit-top-bar__tab-dot)").first();
    const dot = tabWithDot.locator(".kit-top-bar__tab-dot");

    const colors = await tabWithDot.evaluate((tab) => {
      const indicator = tab.querySelector(".kit-top-bar__tab-dot")!;
      return {
        tabBg: getComputedStyle(tab).backgroundColor,
        dotBg: getComputedStyle(indicator).backgroundColor,
      };
    });
    expect(colors.dotBg).not.toBe("rgba(0, 0, 0, 0)");
    expect(colors.dotBg).not.toBe(colors.tabBg);
    await expect(dot).toBeVisible();
  });

  test("DayLane distinguishes a selected event and shows keyboard focus on it", async ({
    page,
  }) => {
    await gotoPage(page, "day-lane");
    const lane = page.locator(".kit-day-lane").first();
    const key = await lane
      .locator('.kit-day-lane__item[aria-pressed="false"]')
      .first()
      .getAttribute("data-day-lane-key");
    const item = lane.locator(`[data-day-lane-key="${key}"]`);

    await page.mouse.move(0, 0);
    await finishTransitions(page);
    const bgBefore = await item.evaluate((el) => getComputedStyle(el).backgroundColor);
    const before = await shot(item);
    await item.click();
    await expect(item).toHaveAttribute("aria-pressed", "true");
    await page.mouse.move(0, 0);
    await finishTransitions(page);
    const bgAfter = await item.evaluate((el) => getComputedStyle(el).backgroundColor);
    const after = await shot(item);

    expect(bgAfter).not.toBe(bgBefore);
    expect(Buffer.compare(before, after)).not.toBe(0);

    // Tabbing into the selected event shows a visible focus outline distinct from selection.
    await page.keyboard.press("Tab");
    const unfocusedOutline = await item.evaluate((el) => getComputedStyle(el).outlineStyle);
    await page.keyboard.press("Shift+Tab");
    await expect(item).toBeFocused();
    const focusedOutline = await item.evaluate((el) => ({
      style: getComputedStyle(el).outlineStyle,
      bg: getComputedStyle(el).backgroundColor,
    }));
    expect(unfocusedOutline).toBe("none");
    expect(focusedOutline.style).not.toBe("none");
    expect(focusedOutline.bg).toBe(bgAfter);
  });

  test("SplitResizeHandle keeps the divider line visible", async ({ page }) => {
    await gotoPage(page, "split-resize");
    const handle = page.getByRole("separator", { name: "Resize left pane" });
    const colors = await handle.evaluate((el) => ({
      canvasBg: getComputedStyle(document.body).backgroundColor,
      lineBg: getComputedStyle(el, "::before").backgroundColor,
    }));

    expect(colors.lineBg).not.toBe("rgba(0, 0, 0, 0)");
    expect(colors.lineBg).not.toBe(colors.canvasBg);
  });

  test("DiffViewer distinguishes the open file in the tree", async ({ page }) => {
    await gotoPage(page, "diff-viewer");
    const demo = page.getByTestId("diff-viewer-demo");
    const tree = demo.getByRole("navigation", { name: "Changed files" });
    const activeRow = tree.locator(".kit-diff-tree__row--active").first();
    const inactiveRow = tree
      .locator(".kit-diff-tree__row:not(.kit-diff-tree__row--active)")
      .first();

    const [activeBg, inactiveBg] = await Promise.all([
      activeRow.evaluate((el) => getComputedStyle(el).backgroundColor),
      inactiveRow.evaluate((el) => getComputedStyle(el).backgroundColor),
    ]);
    expect(activeBg).not.toBe(inactiveBg);

    const before = await shot(tree);
    await inactiveRow.click();
    const after = await shot(tree);
    expect(Buffer.compare(before, after)).not.toBe(0);
  });

  test("VirtualTable distinguishes the active keyboard-grid row", async ({ page }) => {
    await gotoPage(page, "virtual-table");
    const table = page.getByRole("grid", { name: "Reviews grid" });
    await table.scrollIntoViewIfNeeded();
    await table.focus();
    await page.keyboard.press("ArrowDown");

    const activeCell = table.locator("tbody tr[data-kit-active] > td").first();
    const inactiveCell = table
      .locator("tbody tr:not([data-kit-active]):not(.kit-virtual-table__spacer) > td")
      .first();

    const [activeStyle, inactiveStyle] = await Promise.all([
      activeCell.evaluate((el) => {
        const s = getComputedStyle(el);
        return { bg: s.backgroundColor, color: s.color };
      }),
      inactiveCell.evaluate((el) => {
        const s = getComputedStyle(el);
        return { bg: s.backgroundColor, color: s.color };
      }),
    ]);

    expect(activeStyle.bg).not.toBe(inactiveStyle.bg);
    expect(activeStyle.color).not.toBe(activeStyle.bg);
  });

  test("MentionTextarea distinguishes the active suggestion", async ({ page }) => {
    await gotoPage(page, "mention-textarea");
    const textarea = page.getByRole("textbox", { name: "Task description" });
    await textarea.pressSequentially("#");

    const menu = page.locator(".kit-mention__menu");
    await expect(menu).toBeVisible();
    const options = menu.locator(".kit-mention__option");

    const [activeBg, inactiveBg] = await Promise.all([
      options.nth(0).evaluate((el) => getComputedStyle(el).backgroundColor),
      options.nth(1).evaluate((el) => getComputedStyle(el).backgroundColor),
    ]);
    expect(activeBg).not.toBe(inactiveBg);

    const before = await shot(menu);
    await page.keyboard.press("ArrowDown");
    const after = await shot(menu);
    expect(Buffer.compare(before, after)).not.toBe(0);
  });
});

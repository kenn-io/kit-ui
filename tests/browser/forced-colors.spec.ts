import { expect, test, type Locator } from "@playwright/test";
import { gotoPage } from "./helpers.js";

async function shot(locator: Locator): Promise<Buffer> {
  return locator.screenshot({ animations: "disabled" });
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
    const firstShot = await shot(list);
    const selectedBg = await tabs.nth(0).evaluate((el) => getComputedStyle(el).backgroundColor);
    const otherBg = await tabs.nth(1).evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(selectedBg).not.toBe(otherBg);

    await tabs.nth(1).click();
    const secondShot = await shot(list);
    expect(Buffer.compare(firstShot, secondShot)).not.toBe(0);
  });

  test("IconButton distinguishes pressed and unpressed states", async ({ page }) => {
    await gotoPage(page, "icon-button");
    const toggle = page.locator(".kit-icon-button[aria-pressed]").first();

    const before = await shot(toggle);
    const bgBefore = await toggle.evaluate((el) => getComputedStyle(el).backgroundColor);
    await toggle.click();
    const after = await shot(toggle);
    const bgAfter = await toggle.evaluate((el) => getComputedStyle(el).backgroundColor);

    expect(bgAfter).not.toBe(bgBefore);
    expect(Buffer.compare(before, after)).not.toBe(0);
  });

  test("StatusDot distinguishes working, stale, unclean, and quiet", async ({ page }) => {
    await gotoPage(page, "status-dot");
    const working = page.locator(".kit-status-dot--working").first();
    const stale = page.locator(".kit-status-dot--stale").first();
    const unclean = page.locator(".kit-status-dot--unclean").first();
    const quiet = page.locator(".kit-status-dot--quiet").first();

    const [workingShot, staleShot, uncleanShot, quietShot] = await Promise.all([
      shot(working),
      shot(stale),
      shot(unclean),
      shot(quiet),
    ]);
    expect(Buffer.compare(workingShot, quietShot)).not.toBe(0);
    expect(Buffer.compare(workingShot, staleShot)).not.toBe(0);
    expect(Buffer.compare(workingShot, uncleanShot)).not.toBe(0);
    expect(Buffer.compare(staleShot, uncleanShot)).not.toBe(0);
  });

  test("ColorInput keeps swatch and well colors visible", async ({ page }) => {
    await gotoPage(page, "color-input");
    const control = page.locator(".kit-color-input:has(.kit-color-input__swatch)").first();
    const swatches = control.locator(".kit-color-input__swatch");
    const colors = await swatches.evaluateAll((els) =>
      els.map((el) => getComputedStyle(el).backgroundColor),
    );
    expect(new Set(colors).size).toBeGreaterThan(2);

    const before = await shot(control);
    await swatches.nth(1).click();
    const after = await shot(control);
    expect(Buffer.compare(before, after)).not.toBe(0);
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

  test("Calendar distinguishes activity steps on busy days", async ({ page }) => {
    await gotoPage(page, "calendar");
    const strip = page.locator(".kit-calendar--strip").first();
    const quietDay = strip.locator(".kit-calendar__day:not([data-activity])").first();
    const step1 = strip.locator('.kit-calendar__day[data-activity="1"]').first();
    const step4 = strip.locator('.kit-calendar__day[data-activity="4"]').first();

    const styles = await Promise.all(
      [quietDay, step1, step4].map((day) =>
        day.evaluate((el) => {
          const style = getComputedStyle(el);
          return { image: style.backgroundImage, size: style.backgroundSize };
        }),
      ),
    );

    expect(styles[0]!.image).toBe("none");
    expect(styles[1]!.image).not.toBe("none");
    expect(styles[2]!.image).not.toBe("none");
    expect(styles[1]!.size).not.toBe(styles[2]!.size);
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

  test("DayLane distinguishes a selected event from unselected ones", async ({ page }) => {
    await gotoPage(page, "day-lane");
    const lane = page.locator(".kit-day-lane").first();
    const key = await lane
      .locator('.kit-day-lane__item[aria-pressed="false"]')
      .first()
      .getAttribute("data-day-lane-key");
    const item = lane.locator(`[data-day-lane-key="${key}"]`);

    const bgBefore = await item.evaluate((el) => getComputedStyle(el).backgroundColor);
    const before = await shot(item);
    await item.click();
    await expect(item).toHaveAttribute("aria-pressed", "true");
    const bgAfter = await item.evaluate((el) => getComputedStyle(el).backgroundColor);
    const after = await shot(item);

    expect(bgAfter).not.toBe(bgBefore);
    expect(Buffer.compare(before, after)).not.toBe(0);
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

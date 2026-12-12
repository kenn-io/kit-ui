import { expect, test } from "@playwright/test";
import { gotoPage, resolvedStyle, setTheme, useTheme } from "./helpers";

test("the current settings category reads in primary ink, not the accent", async ({ page }) => {
  await gotoPage(page, "settings-layout");
  const current = page.locator('.kit-settings__nav-item[aria-current="true"]').first();
  await expect(current).toBeVisible();

  for (const dark of [false, true]) {
    await setTheme(page, { dark });
    // The theme switch starts color transitions; read the settled styles.
    await page.evaluate(() => {
      for (const a of document.getAnimations()) if (a instanceof CSSTransition) a.finish();
    });
    const primary = await resolvedStyle(page, "color", "var(--text-primary)");
    const accent = await resolvedStyle(page, "color", "var(--accent-blue)");
    await expect(current).toHaveCSS("color", primary);
    await current.hover();
    await expect(current).toHaveCSS("color", primary);
    expect(primary).not.toBe(accent);
  }
});

test("the current settings category keeps each theme's list fill", async ({ page }) => {
  await gotoPage(page, "settings-layout");
  const current = page.locator('.kit-settings__nav-item[aria-current="true"]').first();
  await expect(current).toBeVisible();

  for (const [theme, dark, fill] of [
    [null, false, "var(--bg-inset)"],
    ["slate", true, "var(--bg-surface-hover)"],
    [null, true, "var(--selected-list-bg)"],
    ["quiet", true, "var(--bg-surface-hover)"],
  ] as const) {
    const label = `${theme ?? "default"} ${dark ? "dark" : "light"}`;
    await useTheme(page, theme);
    await setTheme(page, { dark });
    await page.evaluate(() => {
      for (const a of document.getAnimations()) if (a instanceof CSSTransition) a.finish();
    });
    const expected = await resolvedStyle(page, "background-color", fill);
    await expect(current, label).toHaveCSS("background-color", expected);
    await current.hover();
    await expect(current, label).toHaveCSS("background-color", expected);
    await page.mouse.move(0, 0);
  }
});

test.describe("categories across the top", () => {
  const top = (page: import("@playwright/test").Page) => page.locator(".kit-settings--top").first();

  for (const [name, width] of [
    ["desktop", 1280],
    ["phone", 390],
  ] as const) {
    test(`shows pills in a track above the panel at ${name} width`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await gotoPage(page, "settings-layout");
      const layout = top(page);
      await layout.scrollIntoViewIfNeeded();
      const nav = layout.locator(".kit-settings__nav");
      const panel = layout.locator(".kit-settings__panel");
      const items = nav.locator(".kit-settings__nav-item");
      await expect(items).toHaveCount(4);

      const navBox = (await nav.boundingBox())!;
      const panelBox = (await panel.boundingBox())!;
      expect(navBox.y + navBox.height).toBeLessThanOrEqual(panelBox.y);

      const fill = await resolvedStyle(page, "background-color", "var(--selected-strong-bg)");
      const track = await resolvedStyle(page, "background-color", "var(--bg-inset)");
      await expect(items.first()).toHaveAttribute("aria-current", "true");
      await expect(items.first()).toHaveCSS("background-color", fill);
      await expect(nav).toHaveCSS("background-color", track);
      await expect(items.nth(1)).not.toHaveCSS("background-color", fill);
    });
  }

  test("selects a category from the keyboard and keeps the selected pill filled on hover", async ({
    page,
  }) => {
    await gotoPage(page, "settings-layout");
    const layout = top(page);
    await layout.scrollIntoViewIfNeeded();
    const items = layout.locator(".kit-settings__nav-item");
    const fill = await resolvedStyle(page, "background-color", "var(--selected-strong-bg)");

    await items.nth(2).focus();
    await page.keyboard.press("Enter");
    await expect(items.nth(2)).toHaveAttribute("aria-current", "true");
    await expect(items.first()).not.toHaveAttribute("aria-current", "true");
    await expect(layout.locator(".kit-settings__panel")).toContainText("Color scheme");
    await items.nth(2).hover();
    await expect(items.nth(2)).toHaveCSS("background-color", fill);
  });

  test("lines the title, panel card, and footer up on both edges", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await gotoPage(page, "settings-layout");
    const layout = top(page);
    await layout.scrollIntoViewIfNeeded();
    const left = async (selector: string) =>
      (await layout.locator(selector).first().boundingBox())!.x;
    const right = async (selector: string) => {
      const box = (await layout.locator(selector).first().boundingBox())!;
      return box.x + box.width;
    };
    const title = layout.locator(".kit-settings__title");
    const nav = layout.locator(".kit-settings__nav");
    expect(
      Math.abs((await left(".kit-settings__title")) - (await left(".kit-settings-section"))),
    ).toBeLessThan(1);
    expect(
      Math.abs(
        (await right(".kit-settings-section")) - (await right(".kit-settings__footer button")),
      ),
    ).toBeLessThan(1);
    // The title sits inline, before the pills.
    const titleBox = (await title.boundingBox())!;
    const navBox = (await nav.boundingBox())!;
    expect(titleBox.x + titleBox.width).toBeLessThanOrEqual(navBox.x);
    expect(
      Math.abs(titleBox.y + titleBox.height / 2 - (navBox.y + navBox.height / 2)),
    ).toBeLessThan(2);
  });

  for (const [name, width, wrapped] of [
    ["fit", 1280, false],
    ["don't fit", 390, true],
  ] as const) {
    test(`wraps pills only when they ${name} in the row`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await gotoPage(page, "settings-layout");
      const layout = top(page);
      await layout.scrollIntoViewIfNeeded();
      const sidebar = layout.locator(".kit-settings__sidebar");
      const items = layout.locator(".kit-settings__nav-item");
      await expect(items).toHaveCount(4);

      const tops = await items.evaluateAll((els) =>
        els.map((el) => Math.round(el.getBoundingClientRect().top)),
      );
      expect(new Set(tops).size > 1).toBe(wrapped);
      // Wrapping never scrolls the row sideways.
      expect(await sidebar.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(
        0,
      );
    });
  }

  test("drops the pills below the title and header when they don't fit beside them", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await gotoPage(page, "settings-layout");
    const layout = top(page);
    await layout.scrollIntoViewIfNeeded();
    const title = layout.locator(".kit-settings__title");
    const nav = layout.locator(".kit-settings__nav");
    await title.evaluate((el) => (el.textContent = "Workspace and account settings"));
    await layout.locator(".kit-settings__sidebar").evaluate((el) => {
      const header = document.createElement("div");
      header.className = "kit-settings__sidebar-header";
      header.style.width = "220px";
      header.textContent = "Search settings";
      el.insertBefore(header, el.querySelector(".kit-settings__nav"));
    });

    const titleBox = (await title.boundingBox())!;
    const navBox = (await nav.boundingBox())!;
    // The track takes its own line and the row's full width, rather than a
    // sliver beside the title.
    expect(navBox.y).toBeGreaterThanOrEqual(titleBox.y + titleBox.height - 1);
    const sidebarBox = (await layout.locator(".kit-settings__sidebar").boundingBox())!;
    expect(navBox.width).toBeGreaterThan(sidebarBox.width * 0.8);
  });

  test("wraps a single word wider than the row inside its pill", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await gotoPage(page, "settings-layout");
    const layout = top(page);
    await layout.scrollIntoViewIfNeeded();
    const nav = layout.locator(".kit-settings__nav");
    const first = layout.locator(".kit-settings__nav-item").first();
    const oneLine = (await layout.locator(".kit-settings__nav-item").nth(1).boundingBox())!.height;
    await first.locator(".kit-settings__nav-label").evaluate((el) => {
      const text = "AuthenticationAndAuthorizationPreferencesManagement";
      el.setAttribute("data-label", text);
      el.firstChild!.textContent = text;
    });

    const navBox = (await nav.boundingBox())!;
    const pillBox = (await first.boundingBox())!;
    expect(pillBox.x + pillBox.width).toBeLessThanOrEqual(navBox.x + navBox.width + 1);
    expect(pillBox.height).toBeGreaterThan(oneLine * 1.5);
  });

  test("wraps a long unbroken title inside the row instead of clipping it", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await gotoPage(page, "settings-layout");
    const layout = top(page);
    await layout.scrollIntoViewIfNeeded();
    const sidebar = layout.locator(".kit-settings__sidebar");
    const title = layout.locator(".kit-settings__title");
    const oneLine = (await title.boundingBox())!.height;
    await title.evaluate(
      (el) => (el.textContent = "AuthenticationAndAuthorizationPreferencesManagementSettings"),
    );

    const sidebarBox = (await sidebar.boundingBox())!;
    const titleBox = (await title.boundingBox())!;
    expect(titleBox.x + titleBox.width).toBeLessThanOrEqual(sidebarBox.x + sidebarBox.width + 1);
    expect(titleBox.height).toBeGreaterThan(oneLine * 1.5);
  });

  test("keeps wrapped pills as far from the track's edge as from each other", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await gotoPage(page, "settings-layout");
    const layout = top(page);
    await layout.scrollIntoViewIfNeeded();
    const nav = layout.locator(".kit-settings__nav");
    const track = (await nav.boundingBox())!;
    const boxes = await layout.locator(".kit-settings__nav-item").evaluateAll((els) =>
      els.map((el) => {
        const { top, bottom, left } = el.getBoundingClientRect();
        return { top, bottom, left };
      }),
    );
    // The track pads each pill 4px from its edges, as far as wrapped rows sit
    // from each other: the selected first pill must not hug the corner.
    const rowGap = boxes.find((box) => box.top > boxes[0]!.top)!.top - boxes[0]!.bottom;
    expect(rowGap).toBeCloseTo(4, 0);
    expect(boxes[0]!.top - track.y).toBeCloseTo(4, 0);
    expect(track.y + track.height - boxes.at(-1)!.bottom).toBeCloseTo(4, 0);
    expect(Math.min(...boxes.map((box) => box.left)) - track.x).toBeCloseTo(4, 0);
  });

  test("leaves the page scroll alone when the top layout loads below view", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await gotoPage(page, "settings-layout");
    await page.waitForTimeout(300);
    const scrolled = await page.evaluate(
      () => [...document.querySelectorAll("*")].filter((el) => el.scrollTop > 0).length,
    );
    expect(scrolled).toBe(0);
  });

  test("keeps the focus ring inside the pill, clear of its neighbor", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await gotoPage(page, "settings-layout");
    const layout = top(page);
    await layout.scrollIntoViewIfNeeded();
    const items = layout.locator(".kit-settings__nav-item");
    await items.nth(0).focus();
    await page.keyboard.press("Tab");
    await expect(items.nth(1)).toBeFocused();
    const ring = await items.nth(1).evaluate((el) => {
      const style = getComputedStyle(el);
      return { style: style.outlineStyle, offset: parseFloat(style.outlineOffset) };
    });
    expect(ring.style).not.toBe("none");
    expect(ring.offset).toBeLessThan(0);
  });

  for (const [name, width] of [
    ["desktop", 1280],
    ["phone", 390],
  ] as const) {
    test(`leaves the default layout as it was at ${name} width`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await gotoPage(page, "settings-layout");
      const left = page.locator(".kit-settings:not(.kit-settings--top)").first();
      const sidebar = left.locator(".kit-settings__sidebar");
      const panel = left.locator(".kit-settings__panel");
      const sidebarBox = (await sidebar.boundingBox())!;
      const panelBox = (await panel.boundingBox())!;
      const groupTitle = left.locator(".kit-settings__group-title").first();
      if (width > 760) {
        expect(sidebarBox.x + sidebarBox.width).toBeLessThanOrEqual(panelBox.x);
        await expect(groupTitle).toBeVisible();
        await expect(left.locator(".kit-settings__nav-summary").first()).toBeVisible();
      } else {
        expect(sidebarBox.y + sidebarBox.height).toBeLessThanOrEqual(panelBox.y);
        await expect(groupTitle).toBeHidden();
        await expect(left.locator(".kit-settings__nav-summary").first()).toBeHidden();
      }
      // No pill track, and no hidden width-reserving label copy.
      await expect(left.locator(".kit-settings__nav-label[data-label]")).toHaveCount(0);
    });
  }

  // A host short enough that the row's half-height cap hides the second line.
  const shortHost = async (page: import("@playwright/test").Page) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await gotoPage(page, "settings-layout");
    const layout = top(page);
    await layout.scrollIntoViewIfNeeded();
    const hostHeight = await layout.evaluate((el) => {
      const parent = el.parentElement as HTMLElement;
      parent.style.height = "120px";
      return parent.getBoundingClientRect().height;
    });
    // Keep hover from forcing the scrollbar visible.
    await page.mouse.move(0, 0);
    return {
      layout,
      hostHeight,
      sidebar: layout.locator(".kit-settings__sidebar"),
    };
  };

  test("caps a wrapped row at half a short host and shows its scrollbar", async ({ page }) => {
    const { layout, hostHeight, sidebar } = await shortHost(page);
    // The row takes at most half the host, so the panel keeps the rest, and
    // the pills past the cap scroll inside the row behind a visible scrollbar.
    expect((await sidebar.boundingBox())!.height).toBeLessThanOrEqual(hostHeight / 2 + 1);
    expect(await sidebar.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeGreaterThan(0);
    await expect(layout.locator('.kit-settings__sidebar [data-kit-scrollbar="y"]')).toHaveAttribute(
      "data-visible",
      "true",
    );
  });

  test("scrolls a selected pill hidden past the capped row into view", async ({ page }) => {
    const { layout, sidebar } = await shortHost(page);
    const last = layout.locator(".kit-settings__nav-item").last();
    // Select the hidden pill without Playwright scrolling it into view first.
    await sidebar.evaluate((el) => (el.scrollTop = 0));
    await last.evaluate((el: HTMLButtonElement) => el.click());
    await expect(last).toHaveAttribute("aria-current", "true");
    await expect
      .poll(async () => {
        const [row, pill] = await Promise.all([sidebar.boundingBox(), last.boundingBox()]);
        return row && pill
          ? pill.y >= row.y - 1 && pill.y + pill.height <= row.y + row.height + 1
          : false;
      })
      .toBe(true);
  });
});

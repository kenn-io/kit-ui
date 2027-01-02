import { expect, test } from "@playwright/test";
import { colorContrast, gotoPage, resolvedStyle, setTheme } from "./helpers.js";

test("status motion is static by default and compositor-friendly when enabled", async ({
  page,
}) => {
  await gotoPage(page, "status-dot");

  const defaultAnimationNames = await Promise.all(
    [
      page.locator(".kit-status-dot--working").first(),
      page.locator(".kit-status-bubble").first(),
    ].map((indicator) => indicator.evaluate((element) => getComputedStyle(element).animationName)),
  );

  const animatedWorking = page.locator(".kit-status-dot--working.kit-status-dot--animated");
  const optInAnimationNames = await Promise.all([
    animatedWorking.evaluate((element) => getComputedStyle(element, "::after").animationName),
    page
      .locator(".kit-status-bubble--animated")
      .evaluate((element) => getComputedStyle(element).animationName),
  ]);

  expect(defaultAnimationNames).toEqual(["none", "none"]);
  expect(optInAnimationNames[0]).toMatch(/kit-status-glow$/);
  expect(optInAnimationNames[1]).toMatch(/kit-icon-breathe$/);
});

test("an unclean ending is orange, apart from the amber stale ring and red errors", async ({
  page,
}) => {
  await gotoPage(page, "status-dot");
  const unclean = page.locator(".kit-status-dot--unclean").first();
  const stale = page.locator(".kit-status-dot--stale").first();

  for (const dark of [false, true]) {
    await setTheme(page, { dark });
    // The theme switch starts color transitions; read the settled styles.
    await page.evaluate(() => {
      for (const a of document.getAnimations()) if (a instanceof CSSTransition) a.finish();
    });
    const uncleanColor = await unclean.evaluate((el) => getComputedStyle(el).backgroundColor);
    const red = await resolvedStyle(page, "background-color", "var(--accent-red)");
    const staleColor = await stale.evaluate((el) => getComputedStyle(el).borderTopColor);
    expect(uncleanColor).not.toBe(red);
    expect(uncleanColor).not.toBe(staleColor);

    // A status mark needs 3:1 against the surface it sits on.
    const surface = await resolvedStyle(page, "background-color", "var(--bg-surface)");
    expect(colorContrast(uncleanColor, surface)).toBeGreaterThanOrEqual(3);
    expect(colorContrast(staleColor, surface)).toBeGreaterThanOrEqual(3);
  }
});

test("working, stale, and unclean have distinct shapes without color", async ({ page }) => {
  await gotoPage(page, "status-dot");
  const working = page.locator(".kit-status-dot--working").first();
  const stale = page.locator(".kit-status-dot--stale").first();
  const unclean = page.locator(".kit-status-dot--unclean").first();

  const shapes = await Promise.all(
    [working, stale, unclean].map((dot) =>
      dot.evaluate((el) => {
        const style = getComputedStyle(el);
        return {
          backgroundColor: style.backgroundColor,
          borderTopWidth: parseFloat(style.borderTopWidth),
          borderRadius: style.borderRadius,
          transform: style.transform,
        };
      }),
    ),
  );

  // Working is a solid circle, stale is a hollow ring, unclean is a rotated diamond.
  expect(shapes[0]!.backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
  expect(shapes[0]!.borderTopWidth).toBe(0);
  expect(shapes[0]!.transform).toBe("none");

  expect(shapes[1]!.backgroundColor).toBe("rgba(0, 0, 0, 0)");
  expect(shapes[1]!.borderTopWidth).toBeGreaterThanOrEqual(1);

  expect(shapes[2]!.backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
  expect(shapes[2]!.transform).not.toBe("none");
  expect(shapes[2]!.borderRadius).not.toBe(shapes[0]!.borderRadius);
});

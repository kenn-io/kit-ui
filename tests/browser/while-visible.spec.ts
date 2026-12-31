import { expect, test, type Page } from "@playwright/test";

// Playwright keeps every tab visible, even when another tab has focus.
async function setTabHidden(page: Page, hidden: boolean) {
  await page.evaluate((value) => {
    Object.defineProperty(document, "hidden", { configurable: true, value });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
}

test("work runs only while the page is visible", async ({ page }) => {
  await page.goto("/#while-visible");
  const tab = await page.evaluateHandle(async () => {
    const { whileVisible } = await import("/src/lib/utils/while-visible.ts");
    let starts = 0;
    let stops = 0;
    const start = () => {
      starts++;
      return () => stops++;
    };
    const dispose = whileVisible(start);
    return { counts: () => [starts, stops], dispose, subscribe: () => whileVisible(start) };
  });
  const counts = () => tab.evaluate((t) => t.counts());
  expect(await counts()).toEqual([1, 0]);
  await setTabHidden(page, true);
  expect(await counts()).toEqual([1, 1]);
  await setTabHidden(page, false);
  expect(await counts()).toEqual([2, 1]);
  await tab.evaluate((t) => t.dispose());
  expect(await counts()).toEqual([2, 2]);
  await setTabHidden(page, true);
  const hidden = await tab.evaluateHandle((t) => t.subscribe());
  expect(await counts()).toEqual([2, 2]);
  await hidden.evaluate((dispose) => dispose());
  await setTabHidden(page, false);
  expect(await counts()).toEqual([2, 2]);
});

test("state read only when starting work does not restart the effect", async ({ page }) => {
  await page.goto("/#while-visible");
  const starts = await page.evaluate(async () => {
    const { observeStarts } = await import("/tests/browser/fixtures/while-visible.svelte.ts");
    return observeStarts();
  });
  expect(starts).toEqual(["all"]);
});

test("disposing during startup stops the work exactly once", async ({ page }) => {
  await page.goto("/#while-visible");
  await setTabHidden(page, true);
  const tab = await page.evaluateHandle(async () => {
    const { whileVisible } = await import("/src/lib/utils/while-visible.ts");
    let stops = 0;
    const dispose = whileVisible(() => {
      dispose();
      return () => stops++;
    });
    return { dispose, stops: () => stops };
  });
  await setTabHidden(page, false);
  expect(await tab.evaluate((t) => t.stops())).toBe(1);
  await tab.evaluate((t) => t.dispose());
  expect(await tab.evaluate((t) => t.stops())).toBe(1);
});

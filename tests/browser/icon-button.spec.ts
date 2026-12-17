import { expect, test } from "@playwright/test";
import { gotoPage } from "./helpers.js";

test("aria-disabled buttons stay focusable and suppress activation", async ({ page }) => {
  await gotoPage(page, "icon-button");

  const action = page.getByRole("button", { name: "Unavailable action" });
  await expect.soft(action).toHaveAttribute("aria-disabled", "true");
  await action.focus();
  await expect(action).toBeFocused();
  await action.press("Enter");
  await expect(page.getByTestId("activation-count")).toHaveText("0");
});

test("an outlined icon button is a 28px square with a 1px edge", async ({ page }) => {
  await gotoPage(page, "icon-button");
  const start = page.getByRole("button", { name: "Start", exact: true });
  const box = await start.boundingBox();
  expect([box!.width, box!.height]).toEqual([28, 28]);
  await expect(start).toHaveCSS("border-style", "solid");
  await expect(start).toHaveCSS("border-width", "1px");
});

test("expands the tap target to 44px under kit-type-touch while keeping 28px visual chrome", async ({
  page,
}) => {
  await gotoPage(page, "icon-button");
  const start = page.getByRole("button", { name: "Start", exact: true });
  const box = await start.boundingBox();
  const outsidePoint = { x: box!.x + box!.width / 2, y: box!.y - 6 };

  // Desktop fine pointer: 6px above the 28px visual edge is outside the button.
  const desktopHit = await page.evaluate(
    ({ x, y }) => document.elementFromPoint(x, y)?.closest("button")?.getAttribute("aria-label"),
    outsidePoint,
  );
  expect(desktopHit).not.toBe("Start");

  // Touch mode: visual square stays 28px, ::before reaches 44px, and 6px above hits the button.
  await page.evaluate(() => document.documentElement.classList.add("kit-type-touch"));
  const touchBox = await start.boundingBox();
  expect([touchBox!.width, touchBox!.height]).toEqual([28, 28]);

  const pseudoSize = await start.evaluate((el) => {
    const s = getComputedStyle(el, "::before");
    return { width: parseFloat(s.width), height: parseFloat(s.height) };
  });
  expect(pseudoSize).toEqual({ width: 44, height: 44 });

  const touchPoint = { x: touchBox!.x + touchBox!.width / 2, y: touchBox!.y - 6 };
  const touchHit = await page.evaluate(
    ({ x, y }) => document.elementFromPoint(x, y)?.closest("button")?.getAttribute("aria-label"),
    touchPoint,
  );
  expect(touchHit).toBe("Start");
});

test("expands the tap target to 44px on coarse-pointer devices", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, hasTouch: true });
  const page = await context.newPage();
  try {
    await gotoPage(page, "icon-button");
    const start = page.getByRole("button", { name: "Start", exact: true });
    const box = await start.boundingBox();
    expect([box!.width, box!.height]).toEqual([28, 28]);

    const pseudoSize = await start.evaluate((el) => {
      const s = getComputedStyle(el, "::before");
      return { width: parseFloat(s.width), height: parseFloat(s.height) };
    });
    expect(pseudoSize).toEqual({ width: 44, height: 44 });
  } finally {
    await context.close();
  }
});

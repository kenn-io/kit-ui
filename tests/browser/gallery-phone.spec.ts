import { expect, test, type Page } from "@playwright/test";
import { gotoPage } from "./helpers.js";

const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 800 };

function list(page: Page) {
  return page.locator(".compact-nav details");
}

function toggle(page: Page) {
  return page.locator(".compact-nav summary");
}

test("a phone gives the demo the full width and keeps the theme controls on screen", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await gotoPage(page, "button");

  const body = (await page.locator(".content__body").boundingBox())!;
  expect(body.width).toBeGreaterThanOrEqual(358);
  const controls = (await page.locator(".content__theme-controls").boundingBox())!;
  expect(controls.x + controls.width).toBeLessThanOrEqual(PHONE.width);
});

test("a phone lists components under a Components row that closes on pick", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await gotoPage(page, "button");

  await expect(page.locator(".sidebar")).toHaveCount(0);
  await expect(page.getByText("kit-ui", { exact: true })).toBeVisible();
  await expect(page.getByText("component gallery")).toBeVisible();

  await toggle(page).focus();
  await page.keyboard.press("Enter");
  await expect(list(page)).toHaveJSProperty("open", true);
  await page.getByRole("searchbox", { name: "Filter components" }).fill("card");
  await page.getByRole("button", { name: "Card", exact: true }).click();

  await expect(list(page)).toHaveJSProperty("open", false);
  await expect(page).toHaveURL(/#card$/);
  await expect(page.locator(".content__heading")).toHaveText("Card");
  await expect(toggle(page)).toBeFocused();
});

test("Back after a pick on a phone returns to the previous page with the list closed", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await gotoPage(page, "button");
  await toggle(page).click();
  await page.getByRole("button", { name: "Card", exact: true }).click();
  await expect(page.locator(".content__heading")).toHaveText("Card");

  await toggle(page).click();
  await expect(list(page)).toHaveJSProperty("open", true);
  await page.goBack();
  await expect(page.locator(".content__heading")).toHaveText("Button");
  await expect(list(page)).toHaveJSProperty("open", false);
});

test("a short phone screen scrolls the open list and sizes its scrollbar", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 500 });
  await gotoPage(page, "button");
  await toggle(page).click();

  const frame = page.locator(".compact-nav .sidebar__nav-frame");
  const nav = page.locator(".compact-nav .sidebar__nav");
  await expect(frame).toBeVisible();
  const box = (await frame.boundingBox())!;
  expect(box.height).toBeLessThanOrEqual(250);
  expect(await nav.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);

  await nav.evaluate((el) => el.scrollTo(0, el.scrollHeight));
  expect(await nav.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  await expect(page.locator(".compact-nav .sidebar__link").last()).toBeInViewport();
});

test("a phone filter with no match says so", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await gotoPage(page, "button");

  await toggle(page).click();
  await page.getByRole("searchbox", { name: "Filter components" }).fill("zzzz");
  await expect(page.getByText("No matches")).toBeVisible();
});

test("a wide window keeps the sidebar and has no Components row", async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await gotoPage(page, "button");

  await expect(page.locator(".sidebar .sidebar__brand")).toBeVisible();
  await expect(page.locator(".sidebar .sidebar__filter")).toBeVisible();
  await expect(page.locator(".sidebar .sidebar__nav")).toBeVisible();
  await expect(page.locator(".compact-nav")).toHaveCount(0);
});

test("resizing across 640px keeps the filter and page, and returns to a closed list", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await gotoPage(page, "button");
  await toggle(page).click();
  await page.getByRole("searchbox", { name: "Filter components" }).fill("but");

  await page.setViewportSize(DESKTOP);
  await expect(page.locator(".sidebar")).toBeVisible();
  await expect(page.getByRole("searchbox", { name: "Filter components" })).toHaveValue("but");
  await expect(page.locator(".sidebar__link.active")).toHaveText("Button");

  await page.setViewportSize(PHONE);
  await expect(list(page)).toHaveJSProperty("open", false);
  await expect(page.locator(".sidebar__nav")).toBeHidden();
  await expect(page.locator(".content__heading")).toHaveText("Button");
  await toggle(page).click();
  await expect(page.getByRole("searchbox", { name: "Filter components" })).toHaveValue("but");
  await expect(page.locator(".sidebar__link.active")).toHaveText("Button");
});

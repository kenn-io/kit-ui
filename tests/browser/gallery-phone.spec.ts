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

test("a phone lists components under a Components row that closes on pick and on Back", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await gotoPage(page, "button");

  await expect(page.locator(".sidebar")).toHaveCount(0);
  await expect(page.getByText("kit-ui", { exact: true })).toBeVisible();

  await toggle(page).click();
  await expect(list(page)).toHaveJSProperty("open", true);
  const filter = page.getByRole("searchbox", { name: "Filter components" });
  await filter.fill("zzzz");
  await expect(page.getByText("No matches")).toBeVisible();
  await filter.fill("card");
  await page.getByRole("button", { name: "Card", exact: true }).click();

  await expect(list(page)).toHaveJSProperty("open", false);
  await expect(page).toHaveURL(/#card$/);
  await expect(page.locator(".content__heading")).toHaveText("Card");
  await expect(toggle(page)).toBeFocused();

  await toggle(page).click();
  await expect(list(page)).toHaveJSProperty("open", true);
  await page.goBack();
  await expect(page.locator(".content__heading")).toHaveText("Button");
  await expect(list(page)).toHaveJSProperty("open", false);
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

  await page.setViewportSize(PHONE);
  await expect(list(page)).toHaveJSProperty("open", false);
  await expect(page.locator(".content__heading")).toHaveText("Button");
  await toggle(page).click();
  await expect(page.getByRole("searchbox", { name: "Filter components" })).toHaveValue("but");
  await expect(page.locator(".sidebar__link.active")).toHaveText("Button");
});

test("a phone keeps the date range picker's external controls inside the demo card", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await gotoPage(page, "date-range-picker");

  const card = page
    .locator(".external-row")
    .locator("xpath=ancestor::*[contains(@class,'card')][1]");
  const cardBox = (await card.boundingBox())!;
  const buttons = page.locator(".external-row button");
  const count = await buttons.count();
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    const box = (await buttons.nth(i).boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(cardBox.x + cardBox.width + 1);
  }
});

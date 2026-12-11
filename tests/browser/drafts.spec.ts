import { expect, test, type Page } from "@playwright/test";
import { gotoPage, reloadPage } from "./helpers.js";

const box = (page: Page) => page.locator("#drafts-demo-message");
const send = (page: Page) => page.getByRole("button", { name: "Send" });
const status = (page: Page) => page.getByTestId("drafts-status");
const notice = (page: Page) => page.getByRole("alert");
const pick = (page: Page, item: string) =>
  page.getByRole("radiogroup", { name: "Item" }).getByRole("radio", { name: item }).click();
const failNext = (page: Page) => page.getByLabel("Fail next send").check();

test("each item keeps its text through switching and a reload", async ({ page }) => {
  await gotoPage(page, "drafts");
  await box(page).fill("alpha");
  await pick(page, "Item B");
  await expect(box(page)).toHaveValue("");
  await box(page).fill("beta");
  await pick(page, "Item A");
  await expect(box(page)).toHaveValue("alpha");

  await reloadPage(page);
  await expect(box(page)).toHaveValue("alpha");
  await pick(page, "Item B");
  await expect(box(page)).toHaveValue("beta");
});

test("a sent message stays gone after a reload", async ({ page }) => {
  await gotoPage(page, "drafts");
  await box(page).fill("hello");
  await send(page).click();
  await expect(status(page)).toHaveText("Sent");
  await expect(box(page)).toHaveValue("");

  await reloadPage(page);
  await expect(box(page)).toHaveValue("");
  await expect(send(page)).toBeDisabled();
});

test("a failed send returns the text, keeps it through a reload, and the notice goes on typing", async ({
  page,
}) => {
  await gotoPage(page, "drafts");
  await failNext(page);
  await box(page).fill("keep me");
  await send(page).click();
  await expect(notice(page)).toBeVisible();
  await expect(box(page)).toHaveValue("keep me");

  await reloadPage(page);
  await expect(box(page)).toHaveValue("keep me");

  await failNext(page);
  await send(page).click();
  await expect(notice(page)).toBeVisible();
  await box(page).fill("keep me, edited");
  await expect(notice(page)).toHaveCount(0);
});

test("text typed during a send survives success and follows the failed text on failure", async ({
  page,
}) => {
  await gotoPage(page, "drafts");
  await box(page).fill("first");
  await send(page).click();
  await expect(send(page)).toBeDisabled();
  await box(page).fill("second");
  await expect(status(page)).toHaveText("Sent");
  await expect(box(page)).toHaveValue("second");

  await failNext(page);
  await box(page).fill("third");
  await send(page).click();
  await expect(send(page)).toBeDisabled();
  await box(page).fill("fourth");
  await expect(notice(page)).toBeVisible();
  await expect(box(page)).toHaveValue("third\nfourth");
});

test("text typed in another tab shows up on this tab's next read", async ({ page, context }) => {
  await gotoPage(page, "drafts");
  const other = await context.newPage();
  await gotoPage(other, "drafts");

  await box(other).fill("from the other tab");
  await expect(box(page)).toHaveValue("from the other tab");

  await box(page).fill("from this tab");
  await expect(box(other)).toHaveValue("from this tab");
});

test("on a phone the whole demo fits and navigation stays available", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await gotoPage(page, "drafts");
  await failNext(page);
  await box(page).fill("keep me");
  await send(page).click();
  await expect(notice(page)).toBeVisible();

  const demo = page.locator(".drafts-demo");
  expect((await demo.boundingBox())!.width).toBeGreaterThan(300);
  await expect(page.getByRole("radio", { name: "Item C" })).toBeInViewport({ ratio: 1 });
  await expect(send(page)).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("switch", { name: "Fail next send" })).toBeInViewport({ ratio: 1 });
  await expect(notice(page)).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await testInfo.attach("drafts-phone-failed", {
    body: await page.screenshot(),
    contentType: "image/png",
  });

  await expect(page.getByRole("textbox", { name: "Filter components" })).toBeHidden();
  const menu = page.getByRole("button", { name: "Navigation" });
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await menu.click();
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("button", { name: "Button", exact: true }).click();
  await expect(page.locator(".content__heading")).toHaveText("Button");
  await expect(menu).toHaveAttribute("aria-expanded", "false");
});

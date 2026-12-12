import { expect, test, type Locator } from "@playwright/test";
import { gotoPage } from "./helpers";

// Headless Chromium hides scrollbars by default; disabling --hide-scrollbars
// forces classic scrollbars on any element that fails to suppress them, proving
// overlay scrollbars consume 0px of layout width.
test.use({ launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] } });
test.skip(({ browserName }) => browserName !== "chromium", "Needs Chromium's classic scrollbars");

async function overflows(scroller: Locator): Promise<boolean> {
  return scroller.evaluate((element) => element.scrollHeight > element.clientHeight);
}

async function scrollbarWidth(scroller: Locator): Promise<number> {
  return scroller.evaluate((element) => (element as HTMLElement).offsetWidth - element.clientWidth);
}

async function leftEdge(locator: Locator): Promise<number | undefined> {
  return (await locator.boundingBox())?.x;
}

test("a taller settings category keeps the centered panel in place with zero gutter", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1700, height: 900 });
  await gotoPage(page, "settings-layout");
  const host = page.locator(".settings-host").first();
  const scroller = host.locator(".kit-settings__scroll");
  const firstHeading = host.locator(".kit-settings-section__header").first();
  expect(await overflows(scroller)).toBe(false);
  const before = await leftEdge(firstHeading);

  await host.getByRole("button", { name: /^Appearance/ }).click();
  await expect(host.getByText("Density", { exact: true })).toBeVisible();

  expect(await overflows(scroller)).toBe(true);
  expect(await scrollbarWidth(scroller)).toBe(0);
  expect(await leftEdge(firstHeading)).toBe(before);
});

test("opening example code keeps gallery content in place with zero gutter", async ({ page }) => {
  await page.setViewportSize({ width: 1700, height: 1000 });
  await gotoPage(page, "status-bar");
  const scroller = page.locator(".content__body");
  const rightEdgeContent = page.locator(".kit-status-bar__section--right").first();
  expect(await overflows(scroller)).toBe(false);
  const before = await leftEdge(rightEdgeContent);

  await page.locator("summary", { hasText: "Example code" }).first().click();

  expect(await overflows(scroller)).toBe(true);
  expect(await scrollbarWidth(scroller)).toBe(0);
  expect(await leftEdge(rightEdgeContent)).toBe(before);
});

test("a section's views keep the sidebar's right-edge button in place with zero gutter", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1700, height: 400 });
  await page.goto("/?app-sidebar-frame=home");
  const scroller = page.locator(".kit-app-sidebar__scroll");
  const collapse = page.getByRole("button", { name: "Collapse sidebar" });
  await collapse.waitFor();
  expect(await overflows(scroller)).toBe(false);
  const before = await leftEdge(collapse);

  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Reports", exact: true })
    .click();
  await expect(page.getByRole("list", { name: "Archive" })).toBeVisible();

  expect(await overflows(scroller)).toBe(true);
  expect(await scrollbarWidth(scroller)).toBe(0);
  expect(await leftEdge(collapse)).toBe(before);
});

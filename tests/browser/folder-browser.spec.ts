import { expect, test } from "@playwright/test";
import { gotoPage } from "./helpers.js";

test.beforeEach(async ({ page }) => {
  await gotoPage(page, "folder-browser");
});

test("browses folders with clicks and keyboard", async ({ page }) => {
  const demo = page.getByTestId("folder-browser-demo");
  const up = demo.getByRole("button", { name: "Up" });
  const field = demo.getByRole("textbox", { name: "Folder path" });
  await expect(up).toBeDisabled();
  await demo.getByRole("button", { name: "code", exact: true }).click();
  await expect(field).toHaveValue("/home/demo/code");
  await expect(demo.getByRole("button", { name: "kata", exact: true })).toBeVisible();
  await expect(demo.getByRole("button", { name: "forge", exact: true })).toBeVisible();
  await up.focus();
  await page.keyboard.press("Enter");
  await expect(field).toHaveValue("/home/demo");
  await demo.getByRole("button", { name: "code", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(field).toHaveValue("/home/demo/code");
  const region = demo.getByRole("region", { name: "Folders" });
  await expect(region).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(demo.getByRole("button", { name: "kata", exact: true })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(field).toHaveValue("/home/demo/code/kata");
  await expect(region).toBeFocused();
});

test("submits a typed path without submitting its form", async ({ page }) => {
  const demo = page.getByTestId("folder-browser-demo");
  const field = demo.getByRole("textbox", { name: "Folder path" });
  await field.fill("/home/demo/code");
  await field.press("Enter");
  await expect(field).toHaveValue("/home/demo/code");
  await expect(page.getByTestId("folder-browser-submits")).toHaveText("0");
});

test("error replaces list, empty label, and checkbox until Refresh", async ({ page }) => {
  const demo = page.getByTestId("folder-browser-demo");
  const field = demo.getByRole("textbox", { name: "Folder path" });
  const region = demo.getByRole("region", { name: "Folders" });
  await field.fill("/missing");
  await field.press("Enter");
  await expect(region.getByRole("alert")).toContainText("No such folder: /missing");
  await expect(region.getByRole("button", { name: "code", exact: true })).toHaveCount(0);
  await expect(region.getByText("No folders here.")).toHaveCount(0);
  await expect(demo.getByRole("checkbox")).toHaveCount(0);
  await expect(region.getByRole("button", { name: "Retry" })).toBeVisible();
  await demo.getByRole("button", { name: "Refresh" }).click();
  await expect(page.getByTestId("folder-browser-request")).toHaveText("/home/demo");
  await expect(region.getByRole("alert")).toHaveCount(0);
  await expect(demo.getByRole("button", { name: "code", exact: true })).toBeVisible();
});

test("Retry re-runs the failed request and focus stays in the list", async ({ page }) => {
  const demo = page.getByTestId("folder-browser-demo");
  const region = demo.getByRole("region", { name: "Folders" });
  await demo.getByRole("button", { name: "flaky", exact: true }).click();
  const retry = region.getByRole("button", { name: "Retry" });
  await expect(region.getByRole("alert")).toContainText("Could not read /home/demo/flaky");
  await expect(region).toBeFocused();
  await retry.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("folder-browser-path")).toHaveText("/home/demo/flaky");
  await expect(region.getByRole("alert")).toHaveCount(0);
  await expect(demo.getByRole("button", { name: "recovered", exact: true })).toBeVisible();
  await expect(region).toBeFocused();
});

test("clears the previous error when a new folder load starts", async ({ page }) => {
  await page.clock.install();
  const demo = page.getByTestId("folder-browser-demo");
  const region = demo.getByRole("region", { name: "Folders" });
  await demo.getByRole("button", { name: "flaky", exact: true }).click();
  await expect(region.getByRole("alert")).toContainText("Could not read /home/demo/flaky");
  const field = demo.getByRole("textbox", { name: "Folder path" });
  await field.fill("/home/demo/slow");
  await field.press("Enter");
  await expect(region.getByRole("alert")).toHaveCount(0);
  await expect(region.getByRole("button", { name: "Retry" })).toHaveCount(0);
  await page.clock.fastForward(1000);
  await expect(page.getByTestId("folder-browser-path")).toHaveText("/home/demo/slow");
  await expect(demo.getByRole("button", { name: "delayed-child" })).toBeVisible();
});

test("an error without a retry handler shows no Retry", async ({ page }) => {
  const demo = page.getByTestId("folder-browser-demo");
  const region = demo.getByRole("region", { name: "Folders" });
  await demo.getByRole("button", { name: "offline", exact: true }).click();
  await expect(region.getByRole("alert")).toContainText("Folder is offline");
  await expect(region.getByRole("button", { name: "Retry" })).toHaveCount(0);
});

test("custom error content replaces the default message and Retry", async ({ page }) => {
  const demo = page.getByTestId("folder-browser-demo");
  const region = demo.getByRole("region", { name: "Folders" });
  await demo.getByRole("button", { name: "locked", exact: true }).click();
  await expect(region.getByText("Permission denied: /home/demo/locked")).toHaveCount(1);
  await expect(region.getByRole("button", { name: "Retry" })).toHaveCount(0);
  await region.getByRole("button", { name: "Go to home" }).click();
  await expect(region.getByRole("alert")).toHaveCount(0);
  await expect(page.getByTestId("folder-browser-path")).toHaveText("/home/demo");
});

test("Retry is at least 44px tall with a touch pointer", async ({ browser }) => {
  const context = await browser.newContext({
    hasTouch: true,
    viewport: { width: 390, height: 800 },
  });
  const page = await context.newPage();
  await gotoPage(page, "folder-browser");
  const demo = page.getByTestId("folder-browser-demo");
  await demo.getByRole("button", { name: "flaky", exact: true }).click();
  const box = await demo.getByRole("button", { name: "Retry" }).boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(44);
  await context.close();
});

test("filters hidden folders and retains the choice across navigation", async ({ page }) => {
  const demo = page.getByTestId("folder-browser-demo");
  const hidden = demo.getByRole("checkbox", { name: "Show hidden (2)" });
  await expect(hidden).not.toBeChecked();
  await expect(demo.getByRole("button", { name: ".cache", exact: true })).toHaveCount(0);
  await hidden.check();
  await expect(demo.getByRole("button", { name: ".cache", exact: true })).toBeVisible();
  await expect(demo.getByRole("button", { name: ".config", exact: true })).toBeVisible();
  await demo.getByRole("button", { name: "code", exact: true }).click();
  await expect(hidden).toHaveCount(0);
  await demo.getByRole("button", { name: "Up" }).click();
  await expect(hidden).toBeChecked();
});

test("refresh uses the shown path and resets edited text", async ({ page }) => {
  const demo = page.getByTestId("folder-browser-demo");
  const field = demo.getByRole("textbox", { name: "Folder path" });
  await field.fill("/home/demo/../demo");
  await expect(page.getByTestId("folder-browser-text")).toHaveText("/home/demo/../demo");
  await demo.getByRole("button", { name: "Refresh" }).click();
  await expect(page.getByTestId("folder-browser-request")).toHaveText("/home/demo");
  await expect(field).toHaveValue("/home/demo");
});

test("does not browse while composing a path", async ({ page }) => {
  const field = page.getByRole("textbox", { name: "Folder path" });
  await field.fill("/home/demo/code");
  await field.dispatchEvent("keydown", { key: "Enter", isComposing: true });
  await expect(page.getByTestId("folder-browser-request")).toHaveText("none");
});

test("preserves trailing spaces in typed folder paths", async ({ page }) => {
  const field = page.getByRole("textbox", { name: "Folder path" });
  await field.fill("/home/demo/space ");
  await field.press("Enter");
  expect(await page.getByTestId("folder-browser-request").textContent()).toBe("/home/demo/space ");
  await expect(field).toHaveValue("/home/demo/space ");
  await expect(
    page
      .getByTestId("folder-browser-demo")
      .getByRole("region", { name: "Folders" })
      .getByRole("alert"),
  ).toHaveCount(0);
});

test("starts a new folder list or error at the top", async ({ page }) => {
  const demo = page.getByTestId("folder-browser-demo");
  const region = demo.getByRole("region", { name: "Folders" });
  await region.locator("..").evaluate((el) => ((el as HTMLElement).style.height = "30px"));
  await region.evaluate((el) => (el.scrollTop = 30));
  expect(await region.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  await demo
    .getByRole("button", { name: "Documents", exact: true })
    .evaluate((el: HTMLElement) => el.click());
  await expect(page.getByTestId("folder-browser-path")).toHaveText("/home/demo/Documents");
  await expect.poll(() => region.evaluate((el) => el.scrollTop)).toBe(0);
  await region.evaluate((el) => (el.scrollTop = 30));
  expect(await region.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  const field = demo.getByRole("textbox", { name: "Folder path" });
  await field.fill(`/missing/${"long ".repeat(60)}`);
  await field.press("Enter");
  await expect(region.getByRole("alert")).toContainText("No such folder");
  expect(await region.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  await expect.poll(() => region.evaluate((el) => el.scrollTop)).toBe(0);
});

test("Up returns focus to the path at the root", async ({ page }) => {
  const demo = page.getByTestId("folder-browser-demo");
  await demo.getByRole("button", { name: "code", exact: true }).click();
  const up = demo.getByRole("button", { name: "Up" });
  await up.focus();
  await page.keyboard.press("Enter");
  await expect(up).toBeDisabled();
  await expect(demo.getByRole("textbox", { name: "Folder path" })).toBeFocused();
});

test("keeps focus in the list when a delayed response removes a stale row", async ({ page }) => {
  await page.clock.install();
  const demo = page.getByTestId("folder-browser-demo");
  const region = demo.getByRole("region", { name: "Folders" });
  await demo.getByRole("button", { name: "slow", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(region).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(demo.getByRole("button", { name: "code", exact: true })).toBeFocused();
  await page.clock.fastForward(1000);
  await expect(page.getByTestId("folder-browser-path")).toHaveText("/home/demo/slow");
  await expect(demo.getByRole("button", { name: "delayed-child", exact: true })).toBeVisible();
  await expect(region).toBeFocused();
});

test("a newer request wins over a delayed folder load", async ({ page }) => {
  await page.clock.install();
  const demo = page.getByTestId("folder-browser-demo");
  await demo.getByRole("button", { name: "slow", exact: true }).click();
  await demo.getByRole("button", { name: "code", exact: true }).click();
  await page.clock.fastForward(1000);
  await expect(page.getByTestId("folder-browser-path")).toHaveText("/home/demo/code");
});

test("edits made during a delayed load remain in the path field", async ({ page }) => {
  await page.clock.install();
  const demo = page.getByTestId("folder-browser-demo");
  const field = demo.getByRole("textbox", { name: "Folder path" });
  await demo.getByRole("button", { name: "slow", exact: true }).click();
  await field.fill("/home/demo/Documents");
  await page.clock.fastForward(1000);
  await expect(page.getByTestId("folder-browser-path")).toHaveText("/home/demo/slow");
  await expect(field).toHaveValue("/home/demo/Documents");
});

test("a failed request supersedes an earlier delayed load", async ({ page }) => {
  await page.clock.install();
  const demo = page.getByTestId("folder-browser-demo");
  const field = demo.getByRole("textbox", { name: "Folder path" });
  await demo.getByRole("button", { name: "slow", exact: true }).click();
  const alert = demo.getByRole("region", { name: "Folders" }).getByRole("alert");
  await field.fill("/missing");
  await field.press("Enter");
  await expect(alert).toContainText("/missing");
  await page.clock.fastForward(1000);
  await expect(page.getByTestId("folder-browser-path")).toHaveText("/home/demo");
  await expect(alert).toContainText("/missing");
});

test("explains a blank path and clears the message when edited", async ({ page }) => {
  const demo = page.getByTestId("folder-browser-demo");
  const field = demo.getByRole("textbox", { name: "Folder path" });
  await field.fill("  ");
  await field.press("Enter");
  await expect(demo.getByRole("alert")).toHaveText("Enter a folder path.");
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await expect(field).toHaveAccessibleDescription("Enter a folder path.");
  await expect(page.getByTestId("folder-browser-request")).toHaveText("none");
  await field.fill("/home/demo/code");
  await expect(demo.getByRole("alert")).toHaveCount(0);
  await field.press("Enter");
  await expect(page.getByTestId("folder-browser-path")).toHaveText("/home/demo/code");
});

test("keeps focus when a pending folder change removes the hidden checkbox", async ({ page }) => {
  await page.clock.install();
  const demo = page.getByTestId("folder-browser-demo");
  const region = demo.getByRole("region", { name: "Folders" });
  await demo.getByRole("button", { name: "slow", exact: true }).focus();
  await page.keyboard.press("Enter");
  const hidden = demo.getByRole("checkbox", { name: "Show hidden (2)" });
  await hidden.focus();
  await page.keyboard.press("Space");
  await expect(hidden).toBeChecked();
  await page.clock.fastForward(1000);
  await expect(page.getByTestId("folder-browser-path")).toHaveText("/home/demo/slow");
  await expect(hidden).toHaveCount(0);
  await expect(region).toBeFocused();
});

test("loading replaces the list, empty label, and hidden checkbox with a status indicator", async ({
  page,
}) => {
  const demo = page.getByTestId("folder-browser-demo");
  const region = demo.getByRole("region", { name: "Folders" });
  const simulateLoading = page.getByRole("checkbox", { name: "Simulate loading" });

  await simulateLoading.check();
  await expect(region.getByRole("status")).toContainText("Loading…");
  await expect(region.locator(".kit-folder-browser__list")).toHaveAttribute("aria-busy", "true");
  await expect(region.getByRole("button", { name: "code", exact: true })).toHaveCount(0);
  await expect(region.getByText("No folders here.")).toHaveCount(0);
  await expect(demo.getByRole("checkbox")).toHaveCount(0);

  await simulateLoading.uncheck();
  await expect(region.getByRole("status")).toHaveCount(0);
  await expect(demo.getByRole("button", { name: "code", exact: true })).toBeVisible();
  await expect(demo.getByRole("checkbox", { name: "Show hidden (2)" })).toBeVisible();
});

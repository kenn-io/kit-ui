import { expect, test } from "@playwright/test";
import { clipboardReader, gotoPage } from "./helpers.js";

test("failures show the server code, network, or unknown", async ({ page }) => {
  await gotoPage(page, "load-error");
  const host = page.getByTestId("load-error-server");
  await expect(host.getByText("Can't load activity")).toBeVisible();
  await expect(host.getByText("Error code: 500")).toBeVisible();
  await expect(host.getByText("internal error")).toHaveCount(0);
  const buttons = host.getByRole("button");
  await expect(buttons).toHaveCount(2);
  await expect(buttons.nth(0)).toHaveAccessibleName("Try again");
  await expect(buttons.nth(1)).toHaveAccessibleName("Copy details");
  const unreachable = page.getByTestId("load-error-unreachable");
  await expect(unreachable.getByText("Couldn't reach the server.")).toBeVisible();
  await expect(unreachable.getByText("Error code: network")).toBeVisible();
  await expect(
    page.getByTestId("load-error-unknown").getByText("Error code: unknown"),
  ).toBeVisible();
});

test("Copy details reverts after a delay or a new failure", async ({ page, context }) => {
  const now = new Date();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now);
  await gotoPage(page, "load-error");
  const read = await clipboardReader(page, context);
  const host = page.getByTestId("load-error-server");
  const copy = host.getByRole("button", { name: "Copy details" });
  const retry = host.getByRole("button", { name: "Try again" });
  const retryBox = await retry.boundingBox();
  const copyBox = await copy.boundingBox();
  await copy.click();
  expect(await read()).toBe("Can't load activity\nError code: 500\ninternal error");
  const copied = page.getByTestId("load-error-server").getByRole("button", { name: "Copied" });
  await expect(copied).toBeVisible();
  // Neither button moves, so a second click cannot land on Try again.
  expect(await retry.boundingBox()).toEqual(retryBox);
  expect(await copied.boundingBox()).toEqual(copyBox);
  await page.clock.fastForward(1500);
  await expect(copy).toBeVisible();
  await copy.click();
  await expect(copied).toBeVisible();
  await retry.click();
  await expect(host.getByText("Error code: 503")).toBeVisible();
  await expect(host.getByRole("button", { name: "Copy details" })).toBeVisible();
});

test("Copy details says when copying fails", async ({ page }) => {
  await gotoPage(page, "load-error");
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: () => Promise.reject(new Error("denied")) },
    });
    document.execCommand = () => false;
  });
  const host = page.getByTestId("load-error-server");
  await host.getByRole("button", { name: "Copy details" }).click();
  await expect(host.getByRole("button", { name: "Couldn't copy" })).toBeVisible();
  await expect(host.locator(".kit-sr-only[role=status]")).toHaveText("Couldn't copy");
  await expect(host.getByRole("button", { name: "Copy details" })).toBeVisible();
});

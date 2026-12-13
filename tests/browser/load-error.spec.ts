import { expect, test } from "@playwright/test";
import { clipboardReader, gotoPage } from "./helpers.js";

test("a server error shows its code and Try again fires", async ({ page }) => {
  await gotoPage(page, "load-error");
  const host = page.getByTestId("load-error-server");
  await expect(host.getByText("Can't load activity")).toBeVisible();
  await expect(host.getByText("Error code: 500")).toBeVisible();
  await expect(host.getByText("internal error")).toHaveCount(0);
  const buttons = host.getByRole("button");
  await expect(buttons).toHaveCount(2);
  await expect(buttons.nth(0)).toHaveAccessibleName("Try again");
  await expect(buttons.nth(1)).toHaveAccessibleName("Copy details");
  await host.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Would reload")).toBeVisible();
});

test("no response says so and reads network", async ({ page }) => {
  await gotoPage(page, "load-error");
  const host = page.getByTestId("load-error-unreachable");
  await expect(host.getByText("Couldn't reach the server.")).toBeVisible();
  await expect(host.getByText("Error code: network")).toBeVisible();
});

test("a failure without a code reads unknown", async ({ page }) => {
  await gotoPage(page, "load-error");
  await expect(
    page.getByTestId("load-error-unknown").getByText("Error code: unknown"),
  ).toBeVisible();
});

test("Copy details copies the title, code, and message, then reverts", async ({
  page,
  context,
}) => {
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
});

test("a new failure replaces Copied with Copy details", async ({ page, context }) => {
  const now = new Date();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now);
  await gotoPage(page, "load-error");
  const host = page.getByTestId("load-error-server");
  await clipboardReader(page, context);
  await host.getByRole("button", { name: "Copy details" }).click();
  await expect(host.getByRole("button", { name: "Copied" })).toBeVisible();
  await host.getByRole("button", { name: "Try again" }).click();
  await expect(host.getByText("Error code: 503")).toBeVisible();
  await expect(host.getByRole("button", { name: "Copy details" })).toBeVisible();
  await expect(host.getByRole("button", { name: "Copied" })).toHaveCount(0);
});

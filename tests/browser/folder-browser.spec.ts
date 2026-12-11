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
});

test("submits a typed path without submitting its form and shows errors", async ({ page }) => {
  const demo = page.getByTestId("folder-browser-demo");
  const field = demo.getByRole("textbox", { name: "Folder path" });
  await field.fill(" /home/demo/code ");
  await field.press("Enter");
  await expect(field).toHaveValue("/home/demo/code");
  await expect(page.getByTestId("folder-browser-submits")).toHaveText("0");
  await field.fill("/missing");
  await field.press("Enter");
  await expect(page.getByTestId("folder-browser-error")).toContainText("/missing");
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

test("retains edits made while a folder loads", async ({ page }) => {
  const demo = page.getByTestId("folder-browser-demo");
  const field = demo.getByRole("textbox", { name: "Folder path" });
  await demo.getByRole("switch", { name: "Slow load" }).check();
  await demo.getByRole("button", { name: "code", exact: true }).click();
  await field.fill("/home/demo/Documents");
  await expect(page.getByTestId("folder-browser-path")).toHaveText("/home/demo/code");
  await expect(field).toHaveValue("/home/demo/Documents");
  await demo.getByRole("button", { name: "Refresh" }).click();
  await expect(page.getByTestId("folder-browser-request")).toHaveText("/home/demo/code");
  await expect(field).toHaveValue("/home/demo/code");
});

test("does not browse while composing a path", async ({ page }) => {
  const field = page.getByRole("textbox", { name: "Folder path" });
  await field.fill("/home/demo/code");
  await field.dispatchEvent("keydown", { key: "Enter", isComposing: true });
  await expect(page.getByTestId("folder-browser-request")).toHaveText("none");
});

test("retains a restored field value edited during a load", async ({ page }) => {
  const demo = page.getByTestId("folder-browser-demo");
  const field = demo.getByRole("textbox", { name: "Folder path" });
  await demo.getByRole("switch", { name: "Slow load" }).check();
  await demo.getByRole("button", { name: "code", exact: true }).click();
  await field.fill("/home/demo/other");
  await field.fill("/home/demo");
  await expect(page.getByTestId("folder-browser-path")).toHaveText("/home/demo/code");
  await expect(field).toHaveValue("/home/demo");
});

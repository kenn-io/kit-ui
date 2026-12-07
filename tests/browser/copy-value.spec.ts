import { expect, test } from "@playwright/test";
import { clipboardReader, gotoPage } from "./helpers.js";

test("copies an inline value and resets when it changes", async ({ page, context }) => {
  const read = await clipboardReader(page, context);
  await gotoPage(page, "copy-value");
  const value = page.getByRole("button", { name: "Copy project" }).last();
  await expect(value).toHaveAttribute("title", "project-a");
  await value.click();
  expect(await read()).toBe("project-a");
  await expect(value.locator("..").getByRole("status")).toHaveText("Copied");
  await page.getByRole("button", { name: "Change value" }).click();
  await expect(value).toHaveAttribute("title", "project-b");
  await expect(value.locator("..").getByRole("status")).toBeEmpty();
});

test("announces copy failure", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: () => Promise.reject(new Error("denied")) },
    });
    document.execCommand = () => false;
  });
  await gotoPage(page, "copy-value");
  const value = page.getByRole("button", { name: "Copy project" }).last();
  await value.click();
  await expect(value.locator("..").getByRole("status")).toHaveText("Couldn't copy");
});

test("stays inline in its sentence", async ({ page }) => {
  await gotoPage(page, "copy-value");
  const project = page.getByRole("button", { name: "Copy project" }).first();
  const path = page.getByRole("button", { name: "Copy path" });
  await expect(project.locator("..")).toHaveCSS("display", "inline-flex");
  const a = (await project.boundingBox())!;
  const b = (await path.boundingBox())!;
  expect(Math.abs(a.y - b.y)).toBeLessThan(1);
  expect(a.x + a.width).toBeLessThan(b.x);
});

test("shows and announces copied feedback for 1.5 seconds", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-01-15T08:00:00Z") });
  await gotoPage(page, "copy-value");
  await page.clock.pauseAt(new Date("2026-01-15T09:00:00Z"));
  const value = page.getByRole("button", { name: "Copy project" }).first();
  const path = page.getByRole("button", { name: "Copy path" });
  await value.click();
  const status = value.locator("..").getByRole("status");
  await expect(status).toHaveText("Copied");
  const visible = value.locator(".kit-copy-value__feedback");
  await expect(visible).toBeVisible();
  expect((await visible.boundingBox())!.width).toBeGreaterThan(1);
  expect(Math.abs((await value.boundingBox())!.y - (await path.boundingBox())!.y)).toBeLessThan(1);
  await page.clock.runFor(1499);
  await expect(status).toHaveText("Copied");
  await page.clock.runFor(1);
  await expect(status).toBeEmpty();
});

test("announces feedback from a live region outside the button", async ({ page }) => {
  await gotoPage(page, "copy-value");
  const value = page.getByRole("button", { name: "Copy project" }).first();
  await value.click();
  await expect(page.getByRole("status").filter({ hasText: "Copied" })).toHaveCount(1);
  expect(
    await page
      .getByRole("status")
      .filter({ hasText: "Copied" })
      .evaluate((el) => el.closest("button")),
  ).toBeNull();
});

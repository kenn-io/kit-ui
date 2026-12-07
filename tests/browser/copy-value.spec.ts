import { expect, test } from "@playwright/test";
import { clipboardReader, gotoPage } from "./helpers.js";

test("copies an inline value and resets when it changes", async ({ page, context }) => {
  const read = await clipboardReader(page, context);
  await gotoPage(page, "copy-value");
  const value = page.getByRole("button", { name: "Copy project" }).last();
  await expect(value).toHaveAttribute("title", "project-a");
  await value.click();
  expect(await read()).toBe("project-a");
  await expect(value.getByRole("status")).toHaveText("Copied");
  await page.getByRole("button", { name: "Change value" }).click();
  await expect(value).toHaveAttribute("title", "project-b");
  await expect(value.getByRole("status")).toBeEmpty();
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
  await expect(value.getByRole("status")).toHaveText("Couldn't copy");
});

test("stays inline in its sentence", async ({ page }) => {
  await gotoPage(page, "copy-value");
  const project = page.getByRole("button", { name: "Copy project" }).first();
  const path = page.getByRole("button", { name: "Copy path" });
  await expect(project).toHaveCSS("display", "inline-flex");
  const a = (await project.boundingBox())!;
  const b = (await path.boundingBox())!;
  expect(Math.abs(a.y - b.y)).toBeLessThan(1);
  expect(a.x + a.width).toBeLessThan(b.x);
});

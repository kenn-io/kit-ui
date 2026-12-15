import { expect, test } from "@playwright/test";
import { gotoPage } from "./helpers.js";

test.beforeEach(async ({ page }) => {
  await gotoPage(page, "image-diff");
});

test("switches between 2-up, Swipe, Onion skin, and Difference modes", async ({ page }) => {
  const first = page.locator(".kit-image-diff").first();
  await expect(first.getByRole("radio", { name: "Swipe" })).toHaveAttribute("aria-checked", "true");

  // Dragging across the Swipe stage updates the slider and both clip paths.
  const stage = first.locator(".kit-image-diff__stage--swipe");
  const box = await stage.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.move(box!.x + box!.width * 0.25, box!.y + box!.height / 2);
  await page.mouse.down();
  await page.mouse.move(box!.x + box!.width * 0.75, box!.y + box!.height / 2);
  await page.mouse.up();
  await expect(first.getByRole("slider", { name: "Swipe position" })).toHaveValue("75");
  await expect(first.locator(".kit-image-diff__layer--before")).toHaveCSS(
    "clip-path",
    "inset(0px 25% 0px 0px)",
  );
  await expect(first.locator(".kit-image-diff__layer--after")).toHaveCSS(
    "clip-path",
    "inset(0px 0px 0px 75%)",
  );

  // Onion skin adjusts the after image opacity.
  await first.getByRole("radio", { name: "Onion skin" }).click();
  const opacitySlider = first.getByRole("slider", { name: "Onion skin opacity" });
  await expect(opacitySlider).toHaveValue("50");
  await opacitySlider.fill("80");
  await expect(first.locator(".kit-image-diff__layer--after")).toHaveCSS("opacity", "0.8");

  // Difference applies mix-blend-mode: difference on an isolated stage.
  await first.getByRole("radio", { name: "Difference" }).click();
  await expect(first.locator(".kit-image-diff__layer--after")).toHaveCSS(
    "mix-blend-mode",
    "difference",
  );

  // 2-up shows Published and New side by side with natural dimensions and metadata.
  await first.getByRole("radio", { name: "2-up" }).click();
  await expect(first.locator(".kit-image-diff__side--before")).toContainText("640 × 360 · 42 KB");
  await expect(first.locator(".kit-image-diff__side--after")).toContainText("640 × 360 · 44 KB");
});

test("aligns differently sized images without stretching in overlay modes", async ({ page }) => {
  const second = page.locator(".kit-image-diff").nth(1);
  const beforeImg = second.locator(".kit-image-diff__layer--before");
  const afterImg = second.locator(".kit-image-diff__layer--after");
  await expect(second.locator(".kit-image-diff__stage--sized")).toBeVisible();

  const [beforeBox, afterBox] = await Promise.all([
    beforeImg.boundingBox(),
    afterImg.boundingBox(),
  ]);
  expect(beforeBox).not.toBeNull();
  expect(afterBox).not.toBeNull();
  // Both start at the same top-left corner, and the smaller image stays proportional (480/600 = 0.8).
  expect(Math.abs(beforeBox!.x - afterBox!.x)).toBeLessThan(1);
  expect(Math.abs(beforeBox!.y - afterBox!.y)).toBeLessThan(1);
  expect(beforeBox!.width / afterBox!.width).toBeCloseTo(480 / 600, 2);
  expect(beforeBox!.height / afterBox!.height).toBeCloseTo(260 / 340, 2);
});

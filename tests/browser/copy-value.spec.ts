import { expect, test } from "@playwright/test";
import { clipboardReader, gotoPage } from "./helpers.js";

test("copies an inline value and resets when it changes", async ({ page, context }) => {
  const read = await clipboardReader(page, context);
  await gotoPage(page, "copy-value");
  const value = page.getByRole("button", { name: /Copy project:/ }).last();
  await expect(value).toHaveAttribute("title", "project-a");
  await expect(value).toHaveAccessibleName("Copy project: project-a");
  await value.click();
  expect(await read()).toBe("project-a");
  const live = value.locator("..").getByRole("status");
  await expect(live).toHaveText("Copied");
  expect(await live.evaluate((el) => el.closest("button"))).toBeNull();
  await page.getByRole("button", { name: "Change value" }).click();
  await expect(value).toHaveAttribute("title", "project-b");
  await expect(value).toHaveAccessibleName("Copy project: project-b");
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
  const value = page.getByRole("button", { name: /Copy project:/ }).last();
  await value.click();
  await expect(value.locator("..").getByRole("status")).toHaveText("Couldn't copy");
});

test("stays inline in its sentence", async ({ page }) => {
  await gotoPage(page, "copy-value");
  const project = page.getByRole("button", { name: /Copy project:/ }).first();
  const path = page.getByRole("button", { name: "Copy path: /tmp/example" });
  await expect(project.locator("..")).toHaveCSS("display", "inline-flex");
  const a = (await project.boundingBox())!;
  const b = (await path.boundingBox())!;
  expect(Math.abs(a.y - b.y)).toBeLessThan(1);
  expect(a.x + a.width).toBeLessThan(b.x);
  await project.click();
  await expect(project.locator(".kit-copy-value__feedback")).toHaveText("Copied");
  expect(Math.abs((await project.boundingBox())!.y - (await path.boundingBox())!.y)).toBeLessThan(
    1,
  );
});

test("shows and announces copied feedback for 1.5 seconds", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-01-15T08:00:00Z") });
  await gotoPage(page, "copy-value");
  await page.clock.pauseAt(new Date("2026-01-15T09:00:00Z"));
  const value = page.getByRole("button", { name: /Copy project:/ }).first();
  await value.click();
  const status = value.locator("..").getByRole("status");
  await expect(status).toHaveText("Copied");
  const visible = value.locator(".kit-copy-value__feedback");
  await expect(visible).toBeVisible();
  expect((await visible.boundingBox())!.width).toBeGreaterThan(1);
  await page.clock.runFor(1499);
  await expect(status).toHaveText("Copied");
  await page.clock.runFor(1);
  await expect(status).toBeEmpty();
});

test("outlines inline values without a gap before punctuation", async ({ page }) => {
  await gotoPage(page, "copy-value");
  const value = page.getByRole("button", { name: "Copy path: /tmp/example" });
  const icon = value.locator(".kit-copy-value__icon");
  await expect(value).toHaveCSS("border-top-width", "1px");
  const colors = await value.evaluate((el) => {
    const probe = document.createElement("span");
    probe.style.background = "var(--bg-inset)";
    el.appendChild(probe);
    const expected = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return { actual: getComputedStyle(el).backgroundColor, expected };
  });
  expect(colors.actual).toBe(colors.expected);
  await expect(icon).toBeHidden();
  const spacing = await value.evaluate((el) => {
    const wrapper = el.parentElement!;
    let punctuation = wrapper.nextSibling;
    while (punctuation && !punctuation.textContent?.includes("."))
      punctuation = punctuation.nextSibling;
    if (!punctuation) throw new Error("Missing punctuation");
    const range = document.createRange();
    const offset = punctuation.textContent!.indexOf(".");
    range.setStart(punctuation, offset);
    range.setEnd(punctuation, offset + 1);
    return range.getBoundingClientRect().left - wrapper.getBoundingClientRect().right;
  });
  expect(Math.abs(spacing)).toBeLessThan(1);
  await value.hover();
  await expect(icon).toBeVisible();
  const iconBox = (await icon.boundingBox())!;
  const valueBox = (await value.boundingBox())!;
  expect(iconBox.x + iconBox.width).toBeLessThanOrEqual(valueBox.x + valueBox.width);
  await page.mouse.move(0, 0);
  await value.focus();
  await expect(icon).toBeVisible();
});

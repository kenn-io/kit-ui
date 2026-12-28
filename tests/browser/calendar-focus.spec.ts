import { expect, test, type Locator, type Page } from "@playwright/test";
import type { ComponentProps } from "svelte";
import type Calendar from "../../src/lib/components/Calendar.svelte";
import { gotoPage } from "./helpers.js";

type Settings = Partial<ComponentProps<typeof Calendar>>;

declare global {
  interface Window {
    __calendar?: { update: (next: Settings) => void };
  }
}

/** Mounts a calendar on July 2026 beside a text field. */
async function mountCalendar(page: Page, settings: Settings = {}) {
  await gotoPage(page, "calendar");
  await page.evaluate(async (initial) => {
    const [{ mountReactive }, { default: Calendar }] = await Promise.all([
      import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
      import("/src/lib/components/Calendar.svelte"),
    ]);
    const field = document.createElement("input");
    field.ariaLabel = "Note";
    const host = document.createElement("div");
    document.body.replaceChildren(field, host);
    const { update } = mountReactive(Calendar, host, {
      month: "2026-07-01",
      locale: "en-US",
      ...initial,
    });
    window.__calendar = { update };
  }, settings);
}

const day = (page: Page, date: string) => page.locator(`[data-date="${date}"]`);
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });

test("choosing a month and a year with the keyboard keeps focus in the calendar", async ({
  page,
}) => {
  await mountCalendar(page, { selected: { from: "2026-07-14", to: "2026-07-14" } });
  await button(page, /Choose month/).focus();
  await page.keyboard.press("Enter");
  await expect(button(page, /Choose year/)).toBeFocused();
  // The heading of the years is no button, so focus goes to the current year.
  await page.keyboard.press("Enter");
  await expect(button(page, "2026")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(button(page, "July 2026")).toBeFocused();

  await button(page, "April 2026").focus();
  await page.keyboard.press("Enter");
  await expect(day(page, "2026-04-01")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(day(page, "2026-04-02")).toBeFocused();
});

test("focus stays in a field beside the calendar while a script changes the view", async ({
  page,
}) => {
  await mountCalendar(page);
  await page.getByRole("textbox", { name: "Note" }).focus();
  await button(page, /Choose month/).dispatchEvent("click");
  await button(page, "April 2026").dispatchEvent("click");
  await expect(day(page, "2026-04-01")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Note" })).toBeFocused();
});

test("the next-month button keeps focus at the last month and goes no further", async ({
  page,
}) => {
  await mountCalendar(page, { maxDate: "2026-08-20" });
  const next = button(page, "Next month");
  await next.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("grid", { name: "August 2026" })).toBeVisible();
  await expect(next).toBeDisabled();
  // The browser takes focus from a disabled button when it draws the next frame.
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  await expect(next).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("grid", { name: "August 2026" })).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(day(page, "2026-08-01")).toBeFocused();
});

test("Tab goes to a day the page selects, not to the day focused before", async ({ page }) => {
  await mountCalendar(page);
  await day(page, "2026-07-01").focus();
  await page.keyboard.press("ArrowDown");
  await expect(day(page, "2026-07-08")).toBeFocused();
  // A selection that changes while the grid has focus leaves the focused day alone.
  await page.evaluate(() =>
    window.__calendar!.update({ selected: { from: "2026-07-02", to: "2026-07-08" } }),
  );
  await expect(day(page, "2026-07-02")).toHaveAttribute("aria-selected", "true");
  await expect(day(page, "2026-07-08")).toHaveAttribute("tabindex", "0");

  await button(page, "Next month").focus();
  await page.evaluate(() =>
    window.__calendar!.update({ selected: { from: "2026-07-21", to: "2026-07-21" } }),
  );
  await expect(day(page, "2026-07-21")).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Tab");
  await expect(day(page, "2026-07-21")).toBeFocused();
});

test("a new object with the same selection leaves the tab stop where it was", async ({ page }) => {
  await mountCalendar(page, { selected: { from: "2026-07-04", to: "2026-07-11" } });
  await day(page, "2026-07-11").focus();
  await page.keyboard.press("Tab");
  await page.evaluate(() =>
    window.__calendar!.update({
      selected: { from: "2026-07-04", to: "2026-07-11" },
      locale: "en-GB",
    }),
  );
  await expect(day(page, "2026-07-11")).toHaveAccessibleName(/11 July/);
  await expect(day(page, "2026-07-11")).toHaveAttribute("tabindex", "0");
});

test("the app can move focus, or remove the calendar, when a month is chosen", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await gotoPage(page, "calendar");
  await page.evaluate(async () => {
    const { mount } = await import("/node_modules/.vite/deps/svelte.js");
    const { default: Fixture } = await import("/tests/browser/fixtures/MonthThenField.svelte");
    document.body.replaceChildren();
    mount(Fixture, { target: document.body });
  });
  const chooseApril = async (calendar: Locator) => {
    await calendar.getByRole("button", { name: /Choose month/ }).focus();
    await page.keyboard.press("Enter");
    await calendar.getByRole("button", { name: "April 2026" }).focus();
    await page.keyboard.press("Enter");
    await expect(calendar.getByRole("grid", { name: "April 2026" })).toBeVisible();
  };
  await chooseApril(page.getByTestId("moves-focus"));
  await expect(page.getByRole("textbox", { name: "Note" })).toBeFocused();

  await chooseApril(page.getByTestId("starts-over"));
  expect(errors).toEqual([]);
});

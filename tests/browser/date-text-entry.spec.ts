import { expect, test, type Page } from "@playwright/test";
import { gotoPage } from "./helpers.js";

// Monday 2026-06-15, noon, so "today" is the same date in every runner
// timezone.
const now = new Date(2026, 5, 15, 12, 0, 0);

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(now);
});

async function openDatePicker(page: Page) {
  await gotoPage(page, "date-picker");
  await page.getByRole("button", { name: "Due date" }).click();
  const dialog = page.getByRole("dialog", { name: "Select date" });
  return { dialog, field: dialog.getByRole("textbox", { name: "Type a date" }) };
}

async function openRangePicker(page: Page) {
  await gotoPage(page, "date-range-picker");
  const host = page.getByTestId("typed-range-picker");
  await host.getByRole("button", { name: "Last 7 days" }).click();
  const dialog = host.getByRole("dialog", { name: "Select date range" });
  return { host, dialog, field: dialog.getByRole("textbox", { name: "Type dates" }) };
}

test("pickers without textEntry have no text field", async ({ page }) => {
  await gotoPage(page, "date-picker");
  await page.getByRole("button", { name: /^Start date: / }).click();
  await expect(page.getByRole("dialog", { name: "Select date" }).getByRole("textbox")).toHaveCount(
    0,
  );

  await gotoPage(page, "date-range-picker");
  await page.getByTestId("sunday-picker").getByRole("button").first().click();
  await expect(
    page.getByRole("dialog", { name: "Select date range" }).getByRole("textbox"),
  ).toHaveCount(0);
});

test("DatePicker previews a typed date and Enter picks it", async ({ page }) => {
  const { dialog, field } = await openDatePicker(page);
  await expect(field).toBeFocused();

  await field.fill("next friday");
  await expect(dialog.locator(".kit-calendar__day.selected")).toHaveAttribute(
    "data-date",
    "2026-06-26",
  );
  await expect(dialog).toContainText("Jun 26, 2026 · Press Enter to pick");
  await expect(page.getByTestId("typed-date-picker").locator("code")).toHaveText("");

  await field.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId("typed-date-picker").locator("code")).toHaveText("2026-06-26");
});

test("DatePicker shows no match on Enter for text that is not a date", async ({ page }) => {
  const { dialog, field } = await openDatePicker(page);
  await field.fill("someday");
  await field.press("Enter");
  await expect(dialog).toBeVisible();
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await expect(field).toHaveAccessibleDescription("No date matches that");

  await field.fill("someday soon");
  await expect(field).not.toHaveAttribute("aria-invalid", "true");
});

test("a typed date leaves the month and year grids for its month", async ({ page }) => {
  const { dialog, field } = await openDatePicker(page);
  await dialog.getByRole("button", { name: /June 2026/ }).click();
  await dialog.getByRole("button", { name: /2026/ }).first().click();
  await expect(dialog.locator(".kit-calendar__day")).toHaveCount(0);

  await field.fill("2024-02-29");
  await expect(dialog).toContainText("February 2024");
  await expect(dialog.locator(".kit-calendar__day.selected")).toHaveAttribute(
    "data-date",
    "2024-02-29",
  );
});

test("DateRangePicker previews a preset match on its pill and applies it", async ({ page }) => {
  const { host, dialog, field } = await openRangePicker(page);
  await expect(field).toBeFocused();

  await field.fill("last 30 days");
  const pill = dialog.getByRole("button", { name: "30d" });
  await expect(pill).toHaveClass(/active/);
  await expect(dialog).toContainText("Last 30 days · May 17, 2026 – Jun 15, 2026");

  await field.press("Enter");
  await expect(host.locator("output")).toHaveText('{"mode":"relative","days":30}');
  await expect(field).toHaveValue("");
});

test("DateRangePicker previews a range on the Custom tab and applies it", async ({ page }) => {
  const { host, dialog, field } = await openRangePicker(page);
  await field.fill("Jun 10 to Jun 1");
  await expect(dialog.getByRole("radio", { name: "Custom" })).toBeChecked();
  await expect(dialog.locator(".kit-date-range-picker__endpoints")).toContainText("2026-06-01");
  await expect(dialog.locator(".kit-date-range-picker__endpoints")).toContainText("2026-06-10");
  await expect(dialog.locator(".kit-calendar__day.selected")).toHaveCount(10);
  // Previews commit nothing.
  await expect(host.locator("output")).toHaveText('{"mode":"relative","days":7}');

  await field.press("Enter");
  await expect(host.locator("output")).toHaveText(
    '{"mode":"custom","from":"2026-06-01","to":"2026-06-10"}',
  );
});

test("clearing typed text returns to the tab it left", async ({ page }) => {
  const { dialog, field } = await openRangePicker(page);
  await field.fill("Jun 1 to 5");
  await expect(dialog.getByRole("radio", { name: "Custom" })).toBeChecked();
  await field.fill("");
  await expect(dialog.getByRole("radio", { name: "Relative" })).toBeChecked();
  await expect(dialog.getByRole("button", { name: "7d" })).toHaveClass(/active/);
});

test("switching tabs drops typed text so Enter cannot apply it", async ({ page }) => {
  const { host, dialog, field } = await openRangePicker(page);
  await field.fill("Jun 1 to 10");
  await dialog.getByRole("radio", { name: "Calendar" }).click();
  await expect(field).toHaveValue("");
  await field.press("Enter");
  await expect(dialog.getByRole("radio", { name: "Calendar" })).toBeChecked();

  await field.fill("last 30 days");
  await expect(dialog.getByRole("button", { name: "30d" })).toHaveClass(/active/);
  await dialog.getByRole("radio", { name: "Custom" }).click();
  await expect(field).toHaveValue("");
  await field.press("Enter");
  await expect(dialog.getByRole("radio", { name: "Custom" })).toBeChecked();
  await expect(host.locator("output")).toHaveText('{"mode":"relative","days":7}');
});

test("a range starting after maxDate is no match", async ({ page }) => {
  const { host, dialog, field } = await openRangePicker(page);
  await field.fill("next month");
  await field.press("Enter");
  await expect(dialog).toContainText("No dates match that");
  await expect(host.locator("output")).toHaveText('{"mode":"relative","days":7}');
});

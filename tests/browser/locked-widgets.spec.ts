import { expect, test } from "@playwright/test";
import { gotoPage } from "./helpers.js";

test.describe("Locked state and widget primitives", () => {
  test("ResourceState cycles across all six states including stale content preservation", async ({
    page,
  }) => {
    await gotoPage(page, "resource-state");

    const demo = page.getByTestId("resource-state-demo");
    await expect(demo.getByText("prod-us-east")).toBeVisible();

    await page.getByRole("radio", { name: "Loading" }).click();
    await expect(demo.locator(".kit-resource-state")).toHaveAttribute("data-state", "loading");
    await expect(demo.getByText("prod-us-east")).toBeHidden();

    await page.getByRole("radio", { name: "Error" }).click();
    await expect(demo.locator(".kit-resource-state")).toHaveAttribute(
      "data-state",
      "initial-error",
    );
    await demo.getByRole("button", { name: "Retry" }).click();
    await expect(page.getByTestId("resource-state-counters")).toContainText("retries: 1");

    await page.getByRole("radio", { name: "Stale" }).click();
    await expect(demo.locator(".kit-resource-state")).toHaveAttribute("data-state", "stale");
    await expect(demo.getByText("Showing the last successful result")).toBeVisible();
    // Stale mode preserves previously loaded content below the warning notice
    await expect(demo.getByText("prod-us-east")).toBeVisible();

    await page.getByRole("radio", { name: "Empty" }).click();
    await expect(demo.getByText("No deployments")).toBeVisible();

    await page.getByRole("radio", { name: "Filtered" }).click();
    await expect(demo.getByText("No matching results")).toBeVisible();
    await demo.getByRole("button", { name: "Clear filters" }).click();
    await expect(page.getByTestId("resource-state-counters")).toContainText("clears: 1");
  });

  test("SectionHeading renders count and actions with consistent minimum height", async ({
    page,
  }) => {
    await gotoPage(page, "section-heading");

    const withActions = page.getByTestId("section-heading-with-actions");
    const plain = page.getByTestId("section-heading-plain");
    await expect(withActions.getByRole("heading", { level: 2, name: "Members" })).toBeVisible();
    await expect(withActions.getByText("4")).toBeVisible();
    await expect(plain.getByRole("heading", { level: 3, name: "Recent activity" })).toBeVisible();

    const withBox = await withActions.locator(".kit-section-heading").boundingBox();
    const plainBox = await plain.locator(".kit-section-heading").boundingBox();
    expect(withBox).not.toBeNull();
    expect(plainBox).not.toBeNull();
    expect(Math.abs(withBox!.height - plainBox!.height)).toBeLessThanOrEqual(4);
  });

  test("ConfirmDialog confirms and cancels cleanly", async ({ page }) => {
    await gotoPage(page, "confirm-dialog");

    await page.getByRole("button", { name: "Revoke token" }).click();
    const dialog = page.getByRole("dialog", { name: "Revoke token" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Revoke" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByTestId("confirm-dialog-outcome")).toContainText("Revoked");

    await page.getByRole("button", { name: "Archive project" }).click();
    const archiveDialog = page.getByRole("dialog", { name: "Archive project" });
    await expect(archiveDialog).toBeVisible();
    await archiveDialog.getByRole("button", { name: "Cancel" }).click();
    await expect(archiveDialog).toBeHidden();
    await expect(page.getByTestId("confirm-dialog-outcome")).toContainText("Cancelled");
  });

  test("Popover opens anchored, dismisses on Escape, and returns focus to trigger", async ({
    page,
  }) => {
    await gotoPage(page, "popover");

    const trigger = page.getByRole("button", { name: "Display" });
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "Display options" });
    await expect(dialog).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test("RadioGroup renders rich options with descriptions and metadata", async ({ page }) => {
    await gotoPage(page, "radio-group");

    const rich = page.getByTestId("radio-group-rich");
    await expect(
      rich.getByText("Combines all branch commits into one commit on main."),
    ).toBeVisible();
    await expect(rich.getByText("Default")).toBeVisible();

    await rich.locator(".kit-radio-group__option", { hasText: "Merge commit" }).click();
    await expect(page.getByTestId("radio-group-rich-value")).toContainText("strategy: merge");
  });
});

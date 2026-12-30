import { expect, test, type Page } from "@playwright/test";
import { gotoPage } from "./helpers.js";

test.beforeEach(({ page }) => gotoPage(page, "confirm-dialog"));

async function openRevoke(page: Page) {
  await page.getByRole("button", { name: "Revoke token", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Revoke token?" });
  await expect(dialog).toBeVisible();
  return dialog;
}

for (const how of ["Escape", "backdrop", "Keep editing"]) {
  test(`${how} cancels and never confirms`, async ({ page }) => {
    const opener = page.getByRole("button", { name: "Discard comment" });
    await opener.click();
    const dialog = page.getByRole("dialog", { name: "Discard your comment?" });
    // Even with the confirm button focused.
    await dialog.getByRole("button", { name: "Discard" }).focus();

    if (how === "Escape") await page.keyboard.press("Escape");
    else if (how === "backdrop") await page.mouse.click(5, 5);
    else await dialog.getByRole("button", { name: how }).click();

    await expect(dialog).toBeHidden();
    await expect(page.getByTestId("confirm-outcome")).toHaveText("Last answer: Kept");
    await expect(opener).toBeFocused();
  });
}

test("focus starts on the cancel button", async ({ page }) => {
  await page.getByRole("button", { name: "Discard comment" }).focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Discard your comment?" });
  await expect(dialog.getByRole("button", { name: "Keep editing" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("confirm-outcome")).toHaveText("Last answer: Kept");
});

test("nothing closes or repeats a running action, and a failure can be retried", async ({
  page,
}) => {
  const dialog = await openRevoke(page);
  const attempts = page.getByTestId("confirm-attempts");
  await dialog.getByRole("button", { name: "Revoke token" }).click();
  const confirm = dialog.getByRole("button", { name: "Revoking token" });
  const cancel = dialog.getByRole("button", { name: "Cancel" });
  await expect(confirm).toBeFocused();
  await expect(cancel).toBeDisabled();

  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await page.mouse.click(5, 5);
  await expect(confirm).toBeFocused();
  await cancel.dispatchEvent("click");
  await expect(dialog).toBeVisible();
  await expect(attempts).toHaveText("Requests: 1");

  await dialog.getByRole("button", { name: "Let it fail" }).click();
  await expect(dialog.getByRole("alert")).toContainText("The server did not answer.");
  await expect(cancel).toBeEnabled();

  await dialog.getByRole("button", { name: "Revoke token" }).click();
  await expect(attempts).toHaveText("Requests: 2");
  await expect(dialog.getByRole("alert")).toBeHidden();
  await dialog.getByRole("button", { name: "Let it finish" }).click();
  await expect(dialog).toBeHidden();
});

test("Escape works again after a failure", async ({ page }) => {
  const dialog = await openRevoke(page);
  await dialog.getByRole("button", { name: "Revoke token" }).click();
  await dialog.getByRole("button", { name: "Let it fail" }).click();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("holding Enter neither answers the dialog nor opens it again", async ({ page }) => {
  await page.getByRole("button", { name: "Discard comment" }).focus();
  const dialog = page.getByRole("dialog", { name: "Discard your comment?" });
  const outcome = page.getByTestId("confirm-outcome");
  // A second down without an up is a repeat, as from a held key.
  await page.keyboard.down("Enter");
  await expect(dialog).toBeVisible();
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await expect(dialog).toBeVisible();
  await expect(outcome).toHaveText("Last answer: None");

  await dialog.getByRole("button", { name: "Discard" }).focus();
  await page.keyboard.down("Enter");
  await expect(dialog).toBeHidden();
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await expect(outcome).toHaveText("Last answer: Discarded");
  await expect(dialog).toBeHidden();
});

test("the confirm button waits for the choice in the body", async ({ page }) => {
  await page.getByRole("button", { name: "Merge pull request" }).click();
  const dialog = page.getByRole("dialog", { name: "Merge pull request?" });
  const merge = dialog.getByRole("button", { name: "Merge", exact: true });
  await expect(merge).toBeDisabled();
  await dialog.getByText("Squash").click();
  await merge.click();
  await expect(page.getByTestId("confirm-outcome")).toHaveText("Last answer: Merged with squash");
});

import { expect, test, type Page } from "@playwright/test";
import { gotoPage } from "./helpers.js";

async function mountForms(page: Page) {
  await gotoPage(page, "fit-stages");
  await page.evaluate(async () => {
    const [{ mountReactive }, { default: Fixture }] = await Promise.all([
      import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
      import("/tests/browser/fixtures/HiddenFields.svelte"),
    ]);
    const host = document.createElement("div");
    host.style.cssText = "position: fixed; inset: 0; z-index: 9999; background: white";
    document.body.append(host);
    mountReactive(Fixture, host, {});
  });
}

test("the hidden stages of a form take no part in it", async ({ page }) => {
  await mountForms(page);
  const form = page.getByRole("form", { name: "Stages" });
  await form.getByRole("textbox", { name: "Search" }).fill("crash");
  await form.getByRole("button", { name: "Search all issues" }).click();
  await expect(page.getByTestId("sent")).toHaveText("q=crash");
});

test("Enter sends a form whose hidden stage has another submit button", async ({ page }) => {
  await mountForms(page);
  // An app can limit every form, which must not change the measured widths.
  await page.addStyleTag({ content: "form { max-width: 100% }" });
  await page.getByRole("button", { name: "Narrow" }).click();
  const form = page.getByRole("form", { name: "Stages" });
  await expect(form.getByRole("button")).toHaveText(["Apply"]);
  await form.getByRole("textbox", { name: "Search" }).fill("crash");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("sent")).toHaveText("q=crash");
});

test("a radio choice in a stage is the one the form sends", async ({ page }) => {
  await mountForms(page);
  const form = page.getByRole("form", { name: "Sizes" });
  await expect(form.getByRole("radio", { name: "Small" })).toBeChecked();
  await form.getByRole("radio", { name: "Large" }).check();
  await form.getByRole("button", { name: "Order" }).click();
  await expect(page.getByTestId("sent")).toHaveText("size=l");
});

test("a required field in the footer that an inline card leaves out does not block the form", async ({
  page,
}) => {
  await mountForms(page);
  await page.getByRole("form", { name: "Card" }).getByRole("button", { name: "Save" }).click();
  await expect(page.getByTestId("sent")).toHaveText("nothing");
});

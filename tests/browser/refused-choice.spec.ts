import { expect, test, type Page } from "@playwright/test";
import { gotoPage } from "./helpers.js";

async function mountSettings(page: Page) {
  await gotoPage(page, "toggle");
  await page.evaluate(async () => {
    const [{ mountReactive }, { default: Fixture }] = await Promise.all([
      import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
      import("/tests/browser/fixtures/SavedChoices.svelte"),
    ]);
    const host = document.createElement("div");
    host.style.cssText = "position: fixed; inset: 0; z-index: 9999; background: white";
    document.body.append(host);
    mountReactive(Fixture, host, {});
  });
}

for (const { role, name, key } of [
  { role: "switch", name: "Pause reviews", key: "paused" },
  { role: "checkbox", name: "Weekly digest", key: "digest" },
] as const) {
  test(`a ${role} goes back when the app refuses the change, so one press retries`, async ({
    page,
  }) => {
    await mountSettings(page);
    const control = page.getByRole(role, { name });
    const requests = page.getByTestId("requests");
    await control.focus();
    await page.keyboard.press("Space");
    await expect(requests).toHaveText(`${key} true`);
    await expect(control).not.toBeChecked();
    await expect(control).toBeFocused();
    await expect(control).toHaveJSProperty("indeterminate", role === "checkbox");

    await page.getByRole("button", { name: "Accept changes" }).click();
    await control.press("Space");
    await expect(requests).toHaveText(`${key} true, ${key} true`);
    await expect(control).toBeChecked();
    await expect(control).toHaveJSProperty("indeterminate", false);
  });
}

for (const { role, name } of [
  { role: "checkbox", name: "Water plants" },
  { role: "switch", name: "Alarm" },
] as const) {
  test(`a ${role} that its own change removes leaves no error`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await mountSettings(page);
    const control = page.getByRole(role, { name });
    await control.press("Space");
    await expect(control).toBeHidden();
    // Anything the change left behind has run by the next frame.
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
    expect(errors).toEqual([]);
  });
}

test("a bound switch goes back when its save fails after the change", async ({ page }) => {
  await mountSettings(page);
  const control = page.getByRole("switch", { name: "Dark mode" });
  await control.press("Space");
  await expect(control).not.toBeChecked();
  await page.getByRole("button", { name: "Accept changes" }).click();
  await control.press("Space");
  await expect(control).toBeChecked();
});

test("a required radio group with an empty name accepts a choice", async ({ page }) => {
  await mountSettings(page);
  const group = page.getByRole("group", { name: "Plan" });
  const valid = () =>
    page
      .locator("form")
      .last()
      .evaluate((form: HTMLFormElement) => form.checkValidity());
  expect(await valid()).toBe(false);
  await group.getByRole("radio", { name: "Free" }).check();
  await group.getByRole("radio", { name: "Team" }).check();
  await expect(group.getByRole("radio", { name: "Free" })).not.toBeChecked();
  expect(await valid()).toBe(true);
});

import { expect, test, type Page } from "@playwright/test";
import { gotoPage } from "./helpers.js";

declare global {
  interface Window {
    __finishSave?: () => void;
  }
}

async function mountSettings(page: Page, disables = true, early = false): Promise<void> {
  await gotoPage(page, "toggle");
  await page.evaluate(
    async ({ disables, early }) => {
      const [{ mountReactive }, { default: Fixture }] = await Promise.all([
        import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
        import("/tests/browser/fixtures/BusyChoices.svelte"),
      ]);
      const host = document.createElement("div");
      document.body.replaceChildren(host);
      mountReactive(Fixture, host, {
        onready: (finish: () => void) => (window.__finishSave = finish),
        disables,
        early,
      });
    },
    { disables, early },
  );
}

const finish = (page: Page) => page.evaluate(() => window.__finishSave!());

for (const { role, name } of [
  { role: "switch", name: "Pause reviews" },
  { role: "checkbox", name: "Weekly digest" },
] as const) {
  for (const disables of [false, true]) {
    test(`a ${role} keeps the focus and its value while ${disables ? "busy and disabled" : "busy"}`, async ({
      page,
    }) => {
      await mountSettings(page, disables);
      const control = page.getByRole(role, { name });
      const saves = page.getByTestId("saves");
      await control.focus();
      await page.keyboard.press("Space");
      await expect(control).toHaveAttribute("aria-disabled", "true");
      await expect(control).toBeFocused();

      await page.keyboard.press("Space");
      // Playwright would wait for a busy control.
      await page.getByText(name).click({ force: true });
      await expect(control).toBeChecked();
      await expect(saves).toHaveText("true");

      await finish(page);
      await expect(control).not.toHaveAttribute("aria-disabled");
      await expect(control).toBeFocused();
      await page.keyboard.press("Space");
      await expect(control).not.toBeChecked();
      await expect(saves).toHaveText("true, false");
    });
  }
}

for (const { group, names, values } of [
  {
    group: "Shipping",
    names: ["Ground", "Express", "Pickup"],
    values: ["express", "pickup"],
  },
  {
    group: "Density",
    names: ["Cozy", "Compact", "Dense"],
    values: ["compact", "dense"],
  },
] as const) {
  for (const disables of [false, true]) {
    test(`the ${group} choice keeps the focus and its value while ${disables ? "busy and disabled" : "busy"}`, async ({
      page,
    }) => {
      await mountSettings(page, disables);
      const choices = page.getByRole(group === "Shipping" ? "group" : "radiogroup", {
        name: group,
      });
      const option = (name: string) => choices.getByRole("radio", { name });
      const saves = page.getByTestId("saves");
      await option(names[0]).focus();
      await page.keyboard.press("ArrowDown");
      await expect(choices).toHaveAttribute("aria-busy", "true");
      await expect(option(names[1])).toBeFocused();
      await expect(option(names[1])).toBeChecked();

      await page.keyboard.press("ArrowDown");
      await expect(option(names[1])).toBeFocused();
      // Playwright would wait for a busy control.
      await choices.getByText(names[2]).click({ force: true });
      await expect(option(names[1])).toBeChecked();
      await expect(option(names[1])).toBeFocused();
      await expect(saves).toHaveText(values[0]);

      await finish(page);
      await expect(choices).not.toHaveAttribute("aria-busy");
      await page.keyboard.press("ArrowDown");
      await expect(option(names[2])).toBeFocused();
      await expect(option(names[2])).toBeChecked();
      await expect(saves).toHaveText(values.join(", "));
    });
  }
}

test("a busy control keeps its look, and one option that is disabled stays dimmed", async ({
  page,
}) => {
  await mountSettings(page);
  const segment = (name: string) => page.getByRole("radio", { name, exact: true });
  await segment("Compact").click();
  await expect(segment("Cozy")).toHaveAttribute("aria-disabled", "true");
  await expect(segment("Cozy")).toHaveCSS("opacity", "1");
  await expect(segment("None")).toBeDisabled();
  await expect(segment("None")).not.toHaveCSS("opacity", "1");
  await expect(page.locator(".kit-toggle")).toHaveCSS("opacity", "1");
  await expect(page.locator(".kit-toggle")).toHaveCSS("cursor", "progress");
  await expect(page.locator(".kit-checkbox")).toHaveCSS("cursor", "progress");
  await expect(page.locator(".kit-radio-group")).toHaveCSS("opacity", "1");
});

for (const { role, name } of [
  { role: "switch", name: "Pause reviews" },
  { role: "checkbox", name: "Weekly digest" },
  { role: "radio", name: "Express" },
] as const) {
  test(`a ${role} keeps a change that a form starts to save before it hears of it`, async ({
    page,
  }) => {
    await mountSettings(page, true, true);
    const control = page.getByRole(role, { name });
    await control.click();
    await expect(control).toHaveAttribute("aria-disabled", "true");
    await finish(page);
    await expect(control).not.toHaveAttribute("aria-disabled");
    await expect(control).toBeChecked();
    await expect(page.getByTestId("saves")).toHaveText(role === "radio" ? "express" : "true");
  });
}

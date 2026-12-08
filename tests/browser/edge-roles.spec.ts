import { expect, test } from "@playwright/test";
import { gotoPage } from "./helpers.js";

const ROLES = {
  "--edge-control": "rgb(255, 0, 0)",
  "--edge-box": "rgb(0, 128, 0)",
  "--edge-field": "rgb(0, 0, 255)",
};

// These borders were hard-coded, so an app that set an edge role saw its
// buttons change while menu triggers, filters, segments, radios, color wells
// and settings sections kept the old edge.
for (const { page: id, selector, role, hover } of [
  { page: "menu", selector: ".content__body .kit-menu__trigger", role: "--edge-control" },
  {
    page: "filter-dropdown",
    selector: ".content__body .kit-filter-dropdown__btn:not(.kit-filter-dropdown__btn--active)",
    role: "--edge-control",
    hover: true,
  },
  {
    page: "segmented-control",
    selector: ".content__body .kit-segmented--borderless .kit-segmented__btn:not(.active)",
    role: "--edge-control",
  },
  { page: "settings-layout", selector: ".content__body .kit-settings-section", role: "--edge-box" },
  {
    page: "radio-group",
    selector: ".content__body .kit-radio-group__input:not(:checked) + .kit-radio-group__mark",
    role: "--edge-field",
  },
  { page: "color-input", selector: ".content__body .kit-color-input__well", role: "--edge-field" },
] as const) {
  test(`${id}: ${role} recolors its edge`, async ({ page }) => {
    await gotoPage(page, id);
    await page.evaluate((roles) => {
      for (const [name, value] of Object.entries(roles))
        document.documentElement.style.setProperty(name, value);
    }, ROLES);
    const element = page.locator(selector).first();
    await expect(element).toHaveCSS("border-top-color", ROLES[role]);
    if (hover) {
      await element.hover();
      await expect(element).toHaveCSS("border-top-color", ROLES[role]);
    }
  });
}

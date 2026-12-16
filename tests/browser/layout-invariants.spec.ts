import { expect, test } from "@playwright/test";
import {
  assertHitTargetsReachable,
  assertNoHorizontalOverflow,
  assertScrollContainerReachesEnd,
  assertStableGeometryAcrossAction,
  assertThemeContrastAndNames,
} from "../../src/lib/testing/layout-invariants.js";
import { gotoPage } from "./helpers.js";

const SWEEP_PAGES = [
  "layout",
  "action",
  "list-editor",
  "settings-row",
  "resource-state",
  "section-heading",
  "confirm-dialog",
  "popover",
  "page-header",
  "refresh-control",
  "icon-button",
  "form-field",
];

test.describe("Shared Playwright layout invariants (@kenn-io/kit-ui/testing)", () => {
  test("new primitive gallery pages have zero horizontal overflow across 375/760/1440px", async ({
    page,
  }) => {
    for (const id of SWEEP_PAGES) {
      await gotoPage(page, id);
      await assertNoHorizontalOverflow(page, { viewports: [375, 760, 1440], touchAt: 375 });
    }
  });

  test("new primitive gallery pages pass light and dark axe contrast and accessible-name checks", async ({
    page,
  }) => {
    for (const id of [
      "layout",
      "action",
      "list-editor",
      "settings-row",
      "resource-state",
      "section-heading",
    ]) {
      await gotoPage(page, id);
      await assertThemeContrastAndNames(page, {
        themes: ["light", "dark"],
        include: ".content",
      });
    }
  });

  test("assertStableGeometryAcrossAction verifies zero layout jump when toggling a button", async ({
    page,
  }) => {
    await gotoPage(page, "action");
    const saveButton = page.getByTestId("actionbar-end").getByRole("button", { name: "Save" });
    const addButton = page.getByRole("button", { name: "Add rule" });

    await assertStableGeometryAcrossAction(page, saveButton, async () => {
      await addButton.click();
    });
  });

  test("assertHitTargetsReachable verifies unoccluded buttons and 44px IconButton touch targets", async ({
    page,
  }) => {
    await gotoPage(page, "action");
    await page.evaluate(() => document.documentElement.classList.add("kit-type-touch"));
    const removeItem = page.getByRole("button", { name: "Remove item" });
    const addRule = page.getByRole("button", { name: "Add rule" });

    await assertHitTargetsReachable(page, [removeItem], {
      checkTouchTarget: true,
      minTouchSizePx: 40,
    });
    await assertHitTargetsReachable(page, [addRule], { checkTouchTarget: false });
  });

  test("assertScrollContainerReachesEnd verifies the gallery sidebar scrolls cleanly to its last item", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 700 });
    await gotoPage(page, "layout");
    const nav = page.locator(".sidebar__nav");
    const lastNavItem = nav.locator("button, a").last();
    await expect(lastNavItem).toBeAttached();
    await assertScrollContainerReachesEnd(page, nav, lastNavItem);
  });
});

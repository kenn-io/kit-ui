import { expect, test } from "@playwright/test";
import { gotoPage } from "./helpers.js";

test.describe("PageHeader", () => {
  for (const width of [1440, 390]) {
    test(`draws no line of its own above a table at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await gotoPage(page, "page-header");
      const host = page.getByTestId("page-with-table");
      await expect(host.getByRole("heading", { level: 1, name: "Releases" })).toBeVisible();

      // Every element the component draws; slotted actions keep their own borders.
      const lines = await host
        .locator(".kit-page-header, .kit-page-header [class^='kit-page-header__']")
        .evaluateAll((nodes) =>
          nodes
            .map((node) => getComputedStyle(node))
            .filter((style) => style.borderBottomWidth !== "0px" || style.boxShadow !== "none")
            .map((style) => `${style.borderBottomWidth} ${style.boxShadow}`),
        );
      expect(lines).toEqual([]);
    });
  }

  test("actions share the title row in a wide header and wrap under it in a 200px one", async ({
    page,
  }) => {
    const rows = async () =>
      page.getByTestId("page-with-back-link").evaluate((element) => {
        const rect = (selector: string) => element.querySelector(selector)!.getBoundingClientRect();
        const text = rect(".kit-page-header__text");
        const actions = rect(".kit-page-header__actions");
        return {
          actionsBelowText: actions.top >= text.bottom,
          actionsRight: actions.left > text.left,
        };
      });

    await page.setViewportSize({ width: 1440, height: 900 });
    await gotoPage(page, "page-header");
    expect(await rows()).toEqual({ actionsBelowText: false, actionsRight: true });

    await page.getByTestId("page-with-back-link").evaluate((element) => {
      (element as HTMLElement).style.maxWidth = "200px";
    });
    expect(await rows()).toEqual({ actionsBelowText: true, actionsRight: false });
  });

  test("renders the back link above the title and honors the heading level", async ({ page }) => {
    await gotoPage(page, "page-header");
    const header = page.getByTestId("page-with-back-link");
    const link = header.getByRole("link", { name: "Releases" });
    const title = header.getByRole("heading", { level: 1, name: "Release 2.4.0" });
    const linkBox = await link.boundingBox();
    const titleBox = await title.boundingBox();
    expect(linkBox!.y + linkBox!.height).toBeLessThanOrEqual(titleBox!.y);

    await expect(
      page.getByTestId("pane-header").getByRole("heading", { level: 2, name: "Settings" }),
    ).toBeVisible();
  });

  test("renders the nav slot full-width below the title and actions with the canonical gap", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await gotoPage(page, "page-header");
    const host = page.getByTestId("page-with-nav");

    const measure = () =>
      host.evaluate((element) => {
        const rect = (selector: string) => element.querySelector(selector)!.getBoundingClientRect();
        const header = rect(".kit-page-header");
        const text = rect(".kit-page-header__text");
        const actions = rect(".kit-page-header__actions");
        const nav = rect(".kit-page-header__nav");
        const rowBottom = Math.max(text.bottom, actions.bottom);
        return {
          actionsOnTitleRow: actions.top < text.bottom && actions.left > text.left,
          navBelowRow: nav.top >= rowBottom,
          navGap: Math.round(nav.top - rowBottom),
          navFullWidth: Math.abs(nav.width - header.width) <= 1,
          navBelowActions: nav.top >= actions.bottom,
        };
      });

    // Wide layout: title + actions on row 1, nav full-width below separated by --space-4 (8px).
    const wide = await measure();
    expect(wide.actionsOnTitleRow).toBe(true);
    expect(wide.navBelowRow).toBe(true);
    expect(wide.navFullWidth).toBe(true);
    expect(wide.navGap).toBe(8);

    // Customizing --kit-page-header-nav-gap moves the nav row by that token.
    await host.evaluate((element) => {
      (element as HTMLElement).style.setProperty("--kit-page-header-nav-gap", "16px");
    });
    expect((await measure()).navGap).toBe(16);

    // Narrow layout: actions wrap under title, nav stays full-width beneath wrapped actions.
    await host.evaluate((element) => {
      (element as HTMLElement).style.maxWidth = "140px";
    });
    const narrow = await measure();
    expect(narrow.navBelowActions).toBe(true);
    expect(narrow.navFullWidth).toBe(true);

    // The nav wrapper draws no border or shadow of its own.
    const navChrome = await host.locator(".kit-page-header__nav").evaluate((node) => {
      const style = getComputedStyle(node);
      return { borderBottom: style.borderBottomWidth, boxShadow: style.boxShadow };
    });
    expect(navChrome).toEqual({ borderBottom: "0px", boxShadow: "none" });
  });
});

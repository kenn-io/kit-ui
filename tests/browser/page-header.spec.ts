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

  test("actions share the title row on wide screens and wrap under it on narrow ones", async ({
    page,
  }) => {
    const rows = async () =>
      page.getByTestId("page-with-back-link").evaluate((element) => {
        const rect = (selector: string) => element.querySelector(selector)!.getBoundingClientRect();
        const title = rect(".kit-page-header__title");
        const actions = rect(".kit-page-header__actions");
        return {
          actionsBelowText: actions.top >= title.bottom,
          actionsRight: actions.left > title.left,
        };
      });

    await page.setViewportSize({ width: 1440, height: 900 });
    await gotoPage(page, "page-header");
    expect(await rows()).toEqual({ actionsBelowText: false, actionsRight: true });

    await page.setViewportSize({ width: 390, height: 900 });
    expect(await rows()).toEqual({ actionsBelowText: true, actionsRight: false });
  });

  // Actions once aligned with the bottom of the text block, so a back link or
  // description moved them off the title's line.
  test("actions center on the title's line", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await gotoPage(page, "page-header");
    for (const id of ["page-with-table", "page-with-back-link"]) {
      const offset = await page.getByTestId(id).evaluate((element) => {
        const center = (selector: string) => {
          const rect = element.querySelector(selector)!.getBoundingClientRect();
          return rect.top + rect.height / 2;
        };
        return center(".kit-page-header__title") - center(".kit-page-header__actions");
      });
      expect(Math.abs(offset)).toBeLessThan(1);
    }
  });

  // Actions as wide as a pane took the whole row and left the title no width.
  test("wide actions wrap in their column and leave the title room", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await gotoPage(page, "page-header");
    const widths = await page.getByTestId("page-with-table").evaluate((host) => {
      const header = host.querySelector<HTMLElement>(".kit-page-header")!;
      header.style.width = "480px";
      const actions = header.querySelector(".kit-page-header__actions")!;
      const button = actions.firstElementChild!;
      for (let i = 0; i < 5; i++) actions.append(button.cloneNode(true));
      return {
        header: header.getBoundingClientRect().width,
        title: header.querySelector(".kit-page-header__title-row")!.getBoundingClientRect().width,
      };
    });
    expect(widths.title).toBeGreaterThan(widths.header * 0.3);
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
});

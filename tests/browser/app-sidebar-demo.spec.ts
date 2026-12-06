import { expect, test } from "@playwright/test";

test("the demo footer glyph aligns with navigation in the full sidebar and drawer", async ({
  page,
}) => {
  for (const width of [1440, 760]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/?app-sidebar-frame=home");
    await page.locator(".frame__main").waitFor();
    if (width === 760) await page.getByRole("button", { name: "Open navigation" }).click();
    const navIcon = (await page
      .getByRole("link", { name: "Preferences", exact: true })
      .locator("svg")
      .boundingBox())!;
    const footerIcon = (await page.locator(".kit-app-sidebar__footer svg").first().boundingBox())!;
    expect(footerIcon.x + footerIcon.width / 2).toBeCloseTo(navIcon.x + navIcon.width / 2, 1);
  }
});

import { expect, test, type Page } from "@playwright/test";
import { gotoPage } from "./helpers.js";

// The page behind a dialog does not move when the dialog opens or closes.
// Headless Chromium hides scrollbars; these tests need ones that take up space.
test.use({ launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] } });
test.skip(({ browserName }) => browserName !== "chromium", "Needs Chromium's classic scrollbars");

async function mountTallPage(page: Page, surface: "modal" | "drawer", css = ""): Promise<void> {
  await gotoPage(page, "modal");
  await page.evaluate(
    async ({ surface, css }) => {
      const [{ mount }, { default: Fixture }] = await Promise.all([
        import("/node_modules/.vite/deps/svelte.js"),
        import("/tests/browser/fixtures/TallPage.svelte"),
      ]);
      // The gallery fills the window and scrolls inside.
      document.body.replaceChildren();
      const style = document.createElement("style");
      style.textContent = `html, body { height: auto; overflow: visible; } ${css}`;
      document.head.append(style);
      mount(Fixture, { target: document.body, props: { surface } });
    },
    { surface, css },
  );
}

const pageBox = (page: Page) =>
  page.evaluate(() => {
    const { left, width } = document.body.firstElementChild!.getBoundingClientRect();
    return { left, width, padding: document.documentElement.style.paddingRight };
  });

for (const surface of ["modal", "drawer"] as const) {
  test(`${surface}: closing leaves the page where it was scrolled`, async ({ page }) => {
    await mountTallPage(page, surface);
    const trigger = page.getByRole("button", { name: "Open row one" });
    const dialog = page.getByRole("dialog", { name: "Row" });
    await trigger.click();
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();

    await page.evaluate(() => window.scrollTo(0, 2000));
    await page.keyboard.press("o");
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
    expect(await page.evaluate(() => window.scrollY)).toBe(2000);
  });
}

for (const [name, css] of [
  ["a full-width page", ""],
  ["a centered page", "body { max-width: 600px; margin: 0 auto; }"],
  ["a page with its own padding", "html { padding-right: 20px; }"],
  ["a page that keeps the space itself", "html { scrollbar-gutter: stable; }"],
] as const) {
  test(`${name} keeps its place and width while a dialog is open`, async ({ page }) => {
    await mountTallPage(page, "modal", css);
    const before = await pageBox(page);
    expect(await page.evaluate(() => innerWidth - document.documentElement.clientWidth)).toBe(15);

    await page.getByRole("button", { name: "Open row one" }).click();
    await expect(page.getByRole("dialog", { name: "Row" })).toBeVisible();
    const { padding: _, ...open } = await pageBox(page);
    expect(open).toEqual({ left: before.left, width: before.width });

    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Row" })).toHaveCount(0);
    expect(await pageBox(page)).toEqual(before);
  });
}

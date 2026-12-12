import { expect, test } from "@playwright/test";
import { contrastOf, gotoPage, setTheme } from "./helpers.js";

test("a static callout is a note and is not announced", async ({ page }) => {
  await gotoPage(page, "notice");

  const callouts = page.getByTestId("notice-callouts").locator(".kit-notice");
  await expect(callouts).toHaveCount(4);
  for (const callout of await callouts.all()) {
    await expect(callout).toHaveAttribute("role", "note");
    await expect(callout).not.toHaveAttribute("aria-live");
  }

  // The live notice above keeps its status semantics.
  const live = page.locator(".kit-notice").first();
  await expect(live).toHaveAttribute("role", "status");
  await expect(live).toHaveAttribute("aria-live", "polite");
});

test("callouts render rich children and a custom icon", async ({ page }) => {
  await gotoPage(page, "notice");

  const tip = page.getByTestId("notice-callouts").locator('.kit-notice[data-tone="tip"]');
  await expect(tip.locator(".kit-notice__tone")).toHaveText("Tip");
  await expect(tip.locator("code")).toHaveText("bun run check");
  await expect(tip.getByRole("link", { name: "the Markdown page" })).toBeVisible();
  await expect(tip.locator(".kit-notice__icon svg")).toBeVisible();
  await expect(tip.locator(".kit-notice__mark")).toHaveCount(0);

  const error = page.getByTestId("notice-callouts").locator('.kit-notice[data-tone="error"]');
  await expect(error.getByRole("listitem")).toHaveCount(2);
  // Outside list markers sit in the item's indent. Without one they hang
  // left of the text column, into the gap beside the tone dot.
  const label = (await error.locator(".kit-notice__tone").boundingBox())!;
  const item = (await error.getByRole("listitem").first().boundingBox())!;
  expect(item.x).toBeGreaterThan(label.x + 8);
});

test("notice body text stays readable on every tone", async ({ page }) => {
  await gotoPage(page, "notice");

  for (const dark of [false, true]) {
    await setTheme(page, { dark });
    for (const id of ["notice-callouts", "notice-inline"]) {
      for (const notice of await page.getByTestId(id).locator(".kit-notice").all()) {
        expect(await contrastOf(notice.locator(".kit-notice__message"))).toBeGreaterThanOrEqual(
          4.5,
        );
      }
    }
  }
});

test("inline notices show their tone and remove the card border", async ({ page }) => {
  await gotoPage(page, "notice");
  const inline = page.getByTestId("notice-inline");
  const error = inline.getByRole("alert").first();
  await expect(error.locator(".kit-notice__tone")).toHaveCSS("clip-path", "inset(50%)");
  await expect(error.locator(".kit-notice__tone")).toHaveCSS("margin-bottom", "-1px");
  const contained = await error.evaluate((element) => {
    const content = element.querySelector(".kit-notice__content")!;
    const label = element.querySelector(".kit-notice__tone")!;
    return (label as HTMLElement).offsetParent === content;
  });
  expect(contained).toBe(true);
  await expect(error).toHaveCSS("border-top-width", "0px");
  expect((await error.boundingBox())!.height).toBeGreaterThanOrEqual(32);

  const info = inline.getByRole("status");
  const tone = info.locator(".kit-notice__tone");
  await expect(tone).not.toHaveCSS("clip-path", "inset(50%)");
  await expect(page.locator(".kit-notice").first()).not.toHaveCSS("border-top-width", "0px");
});

test("inline indicators and actions align with messages", async ({ page }) => {
  await gotoPage(page, "notice");
  const inline = page.getByTestId("notice-inline");
  const info = inline.getByRole("status");
  const mark = (await info.locator(".kit-notice__mark").boundingBox())!;
  const label = (await info.locator(".kit-notice__tone").boundingBox())!;
  expect(label.x - (mark.x + mark.width + 3)).toBeGreaterThanOrEqual(4);
  expect(Math.abs(mark.y + mark.height / 2 - label.y - label.height / 2)).toBeLessThan(0.5);

  const error = inline.getByRole("alert").last();
  const checkIconAlignment = async () => {
    const alignment = await error.evaluate((notice) => {
      const message = notice.querySelector<HTMLElement>(".kit-notice__message")!;
      const icon = notice.querySelector(".kit-notice__icon")!.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(message);
      const lineHeight = parseFloat(getComputedStyle(message).lineHeight);
      const lineTop = message.getBoundingClientRect().top;
      return {
        lines: range.getClientRects().length,
        iconWidth: icon.width,
        offset: icon.y + icon.height / 2 - lineTop - lineHeight / 2,
      };
    });
    expect(alignment.lines).toBeGreaterThan(1);
    expect(alignment.iconWidth).toBe(14);
    expect(Math.abs(alignment.offset)).toBeLessThan(0.5);
  };
  await checkIconAlignment();

  // The optional font can be skipped on a cold load. Exercise it explicitly:
  // its text bounds and line box have centers half a pixel apart.
  await error.locator(".kit-notice__message").evaluate(async (message) => {
    const font = new FontFace("Notice test Inter", 'url("/src/lib/fonts/inter-var.woff2")');
    document.fonts.add(await font.load());
    (message as HTMLElement).style.fontFamily = '"Notice test Inter"';
  });
  await checkIconAlignment();

  const errorBox = (await error.boundingBox())!;
  const buttonBox = (await error.getByRole("button").boundingBox())!;
  expect(
    Math.abs(errorBox.y + errorBox.height / 2 - buttonBox.y - buttonBox.height / 2),
  ).toBeLessThan(1);
});

/** How far a notice's first content line sits from its action button's center. */
async function firstLineOffset(notice: import("@playwright/test").Locator): Promise<number> {
  return notice.evaluate((element) => {
    const content = element.querySelector(".kit-notice__content")!;
    const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
    let text = walker.nextNode();
    // Skip a visually hidden tone label: the first line is the first one shown.
    while (text && (!text.textContent?.trim() || text.parentElement!.closest(".kit-sr-only")))
      text = walker.nextNode();
    // The first line box: it starts at its block's top, one line-height tall.
    const block = text!.parentElement!;
    const top = block.getBoundingClientRect().top;
    const lineHeight = parseFloat(getComputedStyle(block).lineHeight);
    const button = element.querySelector(":scope > button")!.getBoundingClientRect();
    return top + lineHeight / 2 - (button.top + button.height / 2);
  });
}

// The action's padding made it taller than a line, so a one-line inline
// message sat at the top of the notice above the centered button, and a card's
// first line sat above its top-aligned button.
test("a notice's first line centers on its action", async ({ page }) => {
  await gotoPage(page, "notice");
  const inline = page
    .getByTestId("notice-inline")
    .getByRole("alert")
    .filter({ hasText: "Sync stopped." });
  expect(Math.abs(await firstLineOffset(inline))).toBeLessThan(1);
  const card = page.locator(".notice-demo .kit-notice").first();
  expect(Math.abs(await firstLineOffset(card))).toBeLessThan(1.5);
});

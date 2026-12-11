import { expect, test, type Locator } from "@playwright/test";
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
  const firstLine = await error.locator(".kit-notice__message").evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const lines = range.getClientRects();
    return { y: lines[0]!.y, height: lines[0]!.height, count: lines.length };
  });
  const icon = (await error.locator(".kit-notice__icon").boundingBox())!;
  expect(firstLine.count).toBeGreaterThan(1);
  expect(icon.width).toBe(14);
  expect(Math.abs(icon.y + icon.height / 2 - firstLine.y - firstLine.height / 2)).toBeLessThan(0.5);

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

// Retry was bare bold text pulled flush into the message on a phone, so it
// read as one more line of error text instead of a way to recover.
test("on a phone the action sits below the message with room", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await gotoPage(page, "notice");
  const card = page.locator(".notice-demo .kit-notice").first();
  const inline = page
    .getByTestId("notice-inline")
    .getByRole("alert")
    .filter({ hasText: "Couldn't load credentials. Check" });
  for (const notice of [card, inline]) {
    const message = (await notice.locator(".kit-notice__message").boundingBox())!;
    const button = (await notice.getByRole("button").boundingBox())!;
    expect(button.y - (message.y + message.height)).toBeGreaterThanOrEqual(8);
    expect(Math.abs(button.x - message.x)).toBeLessThanOrEqual(1);
  }
});

test("a notice's action is a bordered button", async ({ page }) => {
  await gotoPage(page, "notice");
  const card = page.locator(".notice-demo .kit-notice").first();
  const inline = page
    .getByTestId("notice-inline")
    .getByRole("alert")
    .filter({ hasText: "Sync stopped." });
  for (const notice of [card, inline]) {
    const button = notice.getByRole("button");
    await expect(button).toHaveClass(/\bkit-button\b/);
    await expect(button).not.toHaveCSS("border-top-width", "0px");
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(24);
  }
});

const LONG_LABEL = "Erneut versuchen und die Anmeldedaten vom Server neu laden";

// A long or translated label sets in its own words, so swap one into the
// demo card's action.
async function lengthenAction(notice: Locator) {
  const text = notice.getByRole("button").locator(".kit-button__label-text");
  await text.evaluate((element, label) => (element.textContent = label), LONG_LABEL);
  return text;
}

const isClipped = (label: Locator) =>
  label.evaluate((element) => element.scrollWidth > element.clientWidth);

// A fixed 12em cap clipped labels like this one beside a short message,
// with most of the row empty.
test("an action label takes the room the message doesn't need", async ({ page }) => {
  await gotoPage(page, "notice");
  const notice = page
    .getByTestId("notice-inline")
    .getByRole("alert")
    .filter({ hasText: "Sync stopped." });
  const button = notice.getByRole("button");
  const text = button.locator(".kit-button__label-text");
  const oneLine = (await button.boundingBox())!.height;
  await text.evaluate((element) => (element.textContent = "Erneut versuchen und neu laden"));
  expect((await button.boundingBox())!.height).toBe(oneLine);
  expect(await isClipped(text)).toBe(false);
});

// A 12em floor under "Sync stopped." pushed the label's last words onto a
// second line with 200px of the row still empty.
test("a long action label stays on one line beside a short message", async ({ page }) => {
  await gotoPage(page, "notice");
  const notice = page
    .getByTestId("notice-inline")
    .getByRole("alert")
    .filter({ hasText: "Sync stopped." });
  const button = notice.getByRole("button");
  const oneLine = (await button.boundingBox())!.height;
  const text = await lengthenAction(notice);
  expect((await button.boundingBox())!.height).toBe(oneLine);
  expect(await isClipped(text)).toBe(false);
});

// A wrapped label left 1px between the button's border and the row's edge.
test("a wrapped action keeps the inline row's padding", async ({ page }) => {
  await gotoPage(page, "notice");
  const notice = page
    .getByTestId("notice-inline")
    .getByRole("alert")
    .filter({ hasText: "Sync stopped." });
  await notice.evaluate((element) => (element.style.width = "400px"));
  const button = notice.getByRole("button");
  const oneLine = (await button.boundingBox())!.height;
  await lengthenAction(notice);
  const row = (await notice.boundingBox())!;
  const box = (await button.boundingBox())!;
  expect(box.height).toBeGreaterThan(oneLine);
  expect(box.y - row.y).toBeGreaterThanOrEqual(3.5);
  expect(row.y + row.height - (box.y + box.height)).toBeGreaterThanOrEqual(3.5);
});

test("a short action label adds no tooltip", async ({ page }) => {
  await gotoPage(page, "notice");
  const button = page.locator(".notice-demo .kit-notice").first().getByRole("button");
  await expect(button).not.toHaveAttribute("title");
});

test("a long action label wraps inside a narrow notice", async ({ page }) => {
  for (const [viewport, width] of [
    [{ width: 390, height: 844 }, null],
    [{ width: 1280, height: 800 }, "320px"],
  ] as const) {
    await page.setViewportSize(viewport);
    await gotoPage(page, "notice");
    const notice = page.locator(".notice-demo .kit-notice").first();
    if (width) await notice.evaluate((element, value) => (element.style.width = value), width);
    const text = await lengthenAction(notice);
    const button = notice.getByRole("button");
    const noticeBox = (await notice.boundingBox())!;
    const buttonBox = (await button.boundingBox())!;
    expect(buttonBox.x + buttonBox.width).toBeLessThanOrEqual(noticeBox.x + noticeBox.width);
    expect(await isClipped(text)).toBe(false);
    // The label's lines, ascenders and descenders included, stay inside the
    // button's border.
    const lines = await text.evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const rects = [...range.getClientRects()];
      return {
        top: Math.min(...rects.map((r) => r.top)),
        bottom: Math.max(...rects.map((r) => r.bottom)),
      };
    });
    expect(lines.top).toBeGreaterThan(buttonBox.y + 1);
    expect(lines.bottom).toBeLessThan(buttonBox.y + buttonBox.height - 1);
    // The message keeps at least half the notice instead of wrapping by letter.
    const message = (await notice.locator(".kit-notice__message").boundingBox())!;
    expect(message.width).toBeGreaterThanOrEqual(noticeBox.width / 2 - 40);
  }
});

// Touch type grows the type scale and can grow the button past its 24px
// floor. Wide enough that the action stays beside the first line.
test.describe("under touch type", () => {
  test.use({ viewport: { width: 700, height: 900 }, hasTouch: true, isMobile: true });

  test("a card's first line centers on its action", async ({ page }) => {
    await gotoPage(page, "notice");
    const card = page.locator(".notice-demo .kit-notice").first();
    expect(Math.abs(await firstLineOffset(card))).toBeLessThan(1.5);
  });

  test("a long action label can be read in full before it's tapped", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await gotoPage(page, "notice");
    const notice = page.locator(".notice-demo .kit-notice").first();
    const text = await lengthenAction(notice);
    expect(await isClipped(text)).toBe(false);
    await expect(notice.getByRole("button")).toHaveText(LONG_LABEL);
    await notice.getByRole("button").tap();
    await expect(page.getByTestId("auth-notice-callbacks")).toHaveText("1");
  });
});

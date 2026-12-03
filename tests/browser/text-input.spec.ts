import { expect, test, type Locator } from "@playwright/test";
import { gotoPage, setTheme } from "./helpers.js";

// Keyboard focus on a TextInput must read as one line: the ring sits on the
// field's own border, with no gap, in the border's color. A ring drawn
// outside the border showed two parallel accent lines around the field.

async function ringAndBorder(field: Locator) {
  return field.evaluate((el) => {
    const style = getComputedStyle(el);
    return {
      outlineStyle: style.outlineStyle,
      outlineColor: style.outlineColor,
      outlineOffset: parseFloat(style.outlineOffset),
      borderWidth: parseFloat(style.borderTopWidth),
      borderColor: style.borderTopColor,
    };
  });
}

for (const dark of [false, true]) {
  const theme = dark ? "dark" : "light";

  test(`keyboard focus draws one ring on the field border (${theme})`, async ({ page }) => {
    await gotoPage(page, "text-input");
    await setTheme(page, { dark });
    const input = page.getByRole("textbox", { name: "Display name" });
    const field = page.locator(".kit-text-input").filter({ has: input });

    await input.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(input).toBeFocused();
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));

    const ring = await ringAndBorder(field);
    expect(ring.outlineStyle).not.toBe("none");
    expect(ring.outlineOffset).toBe(-ring.borderWidth);
    expect(ring.outlineColor).toBe(ring.borderColor);
  });

  test(`an invalid field keeps its error color under keyboard focus (${theme})`, async ({
    page,
  }) => {
    await gotoPage(page, "text-input");
    await setTheme(page, { dark });
    const input = page.getByRole("textbox", { name: "Email (validates)" });
    const field = page.locator(".kit-text-input").filter({ has: input });
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
    const resting = await ringAndBorder(field);

    await input.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(input).toBeFocused();
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));

    const ring = await ringAndBorder(field);
    expect(ring.outlineStyle).not.toBe("none");
    expect(ring.outlineColor).toBe(resting.borderColor);
    expect(ring.borderColor).toBe(resting.borderColor);
  });
}

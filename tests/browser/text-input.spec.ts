import { expect, test, type Locator, type Page } from "@playwright/test";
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

async function mountCapped(page: Page) {
  await gotoPage(page, "text-input");
  await page.evaluate(async () => {
    const [{ mount }, { default: Capped }] = await Promise.all([
      import("/node_modules/.vite/deps/svelte.js"),
      import("/tests/browser/fixtures/CappedTextInput.svelte"),
    ]);
    const host = document.createElement("div");
    document.body.replaceChildren(host);
    mount(Capped, {
      target: host,
      props: { onaccept: (value: string) => host.setAttribute("data-accepted", value) },
    });
  });
  return page.getByRole("textbox", { name: "Quantity" });
}

test("the field shows what the app's binding made of each edit", async ({ page }) => {
  const field = await mountCapped(page);
  await field.focus();
  await page.keyboard.press("End");
  await page.keyboard.type("8");
  await expect(field).toHaveValue("25");
  await expect(page.locator("[data-accepted]")).toHaveAttribute("data-accepted", "25");
  // This correction gives the value the app already had.
  await page.keyboard.type("0");
  await expect(field).toHaveValue("25");
  await expect(page.getByTestId("quantity")).toHaveText("25");
});

test("a binding correction during composition is accepted", async ({ page }) => {
  const field = await mountCapped(page);
  await field.press("End");
  const session = await page.context().newCDPSession(page);
  await session.send("Input.imeSetComposition", { text: "8", selectionStart: 1, selectionEnd: 1 });
  await expect(field).toHaveValue("25");
  await field.blur();
  expect(await page.locator("form").locator("..").getAttribute("data-accepted")).toBe("25");
});

test("a form reset reaches the bound value", async ({ page }) => {
  const field = await mountCapped(page);
  await field.fill("7");
  await expect(page.getByTestId("quantity")).toHaveText("7");
  await page.evaluate(() => document.querySelector("form")!.reset());
  await expect(page.getByTestId("quantity")).toHaveText("2");
  await expect(field).toHaveValue("2");
});

import { expect, test, type Page } from "@playwright/test";
import { mixHexColors } from "../../src/lib/utils/color-contrast.js";
import { gotoPage } from "./helpers.js";

test("hex field commits valid colors and rejects others", async ({ page }) => {
  await gotoPage(page, "color-input");
  const group = page.getByRole("group", { name: "Accent color" });
  const hex = group.getByRole("textbox", { name: "Hex color" });
  const shown = page.getByTestId("color-input-value");

  await hex.fill("D55E00");
  await hex.press("Enter");
  await expect(shown).toHaveText("#d55e00");
  await expect(hex).toHaveValue("#d55e00");
  await expect(group.getByRole("button", { name: "Vermillion" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await hex.fill("not a color");
  await hex.press("Enter");
  await expect(hex).toHaveAttribute("aria-invalid", "true");
  await expect(shown).toHaveText("#d55e00");

  // Typing again clears the rejection until the next commit.
  await hex.fill("#0");
  await expect(hex).not.toHaveAttribute("aria-invalid");
});

test("a new value from the app replaces a rejected draft", async ({ page }) => {
  await gotoPage(page, "color-input");
  const group = page.getByRole("group", { name: "Accent color" });
  const hex = group.getByRole("textbox", { name: "Hex color" });

  await hex.fill("D55E00");
  await hex.press("Enter");
  await hex.fill("not a color");
  await hex.press("Enter");
  await expect(hex).toHaveAttribute("aria-invalid", "true");

  await page.getByRole("button", { name: "Reset" }).click();
  await expect(hex).toHaveValue("#0072b2");
  await expect(hex).not.toHaveAttribute("aria-invalid");
});

async function mountSavedForm(page: Page, saveOnChange = false) {
  await gotoPage(page, "color-input");
  await page.evaluate(async (saveOnChange) => {
    const [{ mount }, { default: Fields }] = await Promise.all([
      import("/node_modules/.vite/deps/svelte.js"),
      import("/tests/browser/fixtures/SavedFields.svelte"),
    ]);
    const host = document.createElement("div");
    host.id = "saved";
    document.body.append(host);
    const note = (name: string) => (color: string) =>
      void (host.dataset[name] = `${host.dataset[name] ?? ""}${color};`);
    mount(Fields, {
      target: host,
      props: {
        onsave: note("saved"),
        oncolor: note("changes"),
        onamount: () => {},
        // The app does not allow black, and replaces white.
        correct: (color: string) =>
          color === "#000000" ? "#222222" : color === "#ffffff" ? "#eeeeee" : color,
        saveOnChange,
      },
    });
  }, saveOnChange);
  const host = page.locator("#saved");
  return { host, hex: host.getByRole("textbox", { name: "Hex color" }) };
}

test("a shortcut saves the color that the field shows", async ({ page }) => {
  const { host, hex } = await mountSavedForm(page);
  await hex.fill("");
  await hex.pressSequentially("#FF0000");
  // Taken as typed, with the colors on the way there left out.
  await expect(hex).toHaveValue("#FF0000");
  await expect(page.getByTestId("color")).toHaveText("#ff0000");
  await expect(host).toHaveAttribute("data-changes", "#ff0000;");
  await page.keyboard.press("Control+s");
  await expect(host).toHaveAttribute("data-saved", "#ff0000;");

  await hex.fill("#0f0");
  await expect(page.getByTestId("color")).toHaveText("#ff0000");
  await page.keyboard.press("Control+s");
  await expect(host).toHaveAttribute("data-saved", "#ff0000;#00ff00;");
  await expect(hex).toHaveValue("#00ff00");
  await hex.blur();
  await expect(host).toHaveAttribute("data-changes", "#ff0000;#00ff00;");
});

test("the field shows what the app makes of a typed color", async ({ page }) => {
  const { hex } = await mountSavedForm(page);
  await hex.fill("");
  await hex.pressSequentially("#000000");
  await expect(hex).toHaveValue("#222222");
  // Pasted over the whole text.
  await hex.fill("#000000");
  await expect(hex).toHaveValue("#222222");
  await hex.fill("");
  await hex.pressSequentially("#FFFFFF");
  await expect(hex).toHaveValue("#eeeeee");
  await expect(page.getByTestId("color")).toHaveText("#eeeeee");
});

test("a form sent from onchange does not bring back a dropped draft", async ({ page }) => {
  const { host, hex } = await mountSavedForm(page, true);
  await hex.fill("#0f0");
  // The app refuses black.
  await hex.fill("#000000");
  await expect(hex).toHaveValue("#222222");
  await expect(host).toHaveAttribute("data-changes", "#000000;");
  await expect(host).toHaveAttribute("data-saved", "#222222;");
  await hex.fill("#000");
  await hex.blur();
  await expect(host).toHaveAttribute("data-changes", "#000000;#000000;");
  await expect(host).toHaveAttribute("data-saved", "#222222;#222222;");
});

test("a reset drops the draft, also for a submit right after it", async ({ page }) => {
  const { host, hex } = await mountSavedForm(page);
  await hex.fill("#0f0");
  await host.locator("form").evaluate((form: HTMLFormElement) => {
    form.reset();
    form.requestSubmit();
  });
  await expect(host).toHaveAttribute("data-saved", "#222222;");
  await expect(hex).toHaveValue("#222222");

  // A full color is already the app's by then.
  await hex.fill("#ff0000");
  await expect(page.getByTestId("color")).toHaveText("#ff0000");
  await host.locator("form").evaluate((form: HTMLFormElement) => {
    form.reset();
    form.requestSubmit();
  });
  await expect(host).toHaveAttribute("data-saved", "#222222;#222222;");
  await expect(hex).toHaveValue("#222222");
  await expect(host).toHaveAttribute("data-changes", "#ff0000;#222222;");
});

test("a color that the app sets is saved, whatever the field still shows", async ({ page }) => {
  const { host, hex } = await mountSavedForm(page);
  for (const [button, typed] of [
    ["Use blue", "#222222"],
    ["Use blue", "#0f0"],
    ["Use blue", "#ff0000"],
    ["Start over in blue", "#ff0000"],
  ] as const) {
    await hex.fill("#222222");
    await hex.fill(typed);
    // Without a mouse press, which would leave the field first.
    await host
      .getByRole("button", { name: button })
      .evaluate((el) => (el as HTMLButtonElement).click());
    await expect(host).toHaveAttribute("data-saved", /#0072b2;$/);
    // The form's reset reaches the bound color only after the submit.
    if (button === "Start over in blue") continue;
    await expect(page.getByTestId("color")).toHaveText("#0072b2");
    await expect(hex).toHaveValue("#0072b2");
  }
});

test("a color that the app sets again after a reset is saved", async ({ page }) => {
  const { host, hex } = await mountSavedForm(page);
  const press = (name: string) =>
    host.getByRole("button", { name }).evaluate((el) => (el as HTMLButtonElement).click());
  await press("Use blue");
  await expect(hex).toHaveValue("#0072b2");
  await press("Start over in blue");
  await expect(host).toHaveAttribute("data-saved", "#0072b2;#0072b2;");
});

test("a reset takes back a typed color, unless it was confirmed or the reset is stopped", async ({
  page,
}) => {
  const { host, hex } = await mountSavedForm(page);
  const resetAndSave = () =>
    host.locator("form").evaluate((form: HTMLFormElement) => {
      form.reset();
      form.requestSubmit();
    });
  // Confirmed before, as the color that a typed one replaces.
  await hex.fill("#00ff00");
  await hex.press("Enter");
  await hex.fill("#ff0000");
  await resetAndSave();
  await expect(host).toHaveAttribute("data-saved", "#00ff00;");
  await expect(hex).toHaveValue("#222222");
  await expect(page.getByTestId("color")).toHaveText("#222222");
  await resetAndSave();
  await expect(host).toHaveAttribute("data-saved", "#00ff00;#222222;");

  await host
    .locator("form")
    .evaluate((form) => form.addEventListener("reset", (event) => event.preventDefault()));
  await hex.fill("#ff0000");
  await resetAndSave();
  await expect(host).toHaveAttribute("data-saved", "#00ff00;#222222;#ff0000;");
  await expect(hex).toHaveValue("#ff0000");
});

test("a color counts only once an input method is done with it", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "only Chromium can compose text from a test");
  const { host, hex } = await mountSavedForm(page);
  await hex.fill("");
  await hex.pressSequentially("#abcde");
  const session = await page.context().newCDPSession(page);
  const compose = (text: string) =>
    session.send("Input.imeSetComposition", { text, selectionStart: 1, selectionEnd: 1 });
  await compose("f");
  await expect(hex).toHaveValue("#abcdef");
  await host.locator("form").evaluate((form: HTMLFormElement) => form.requestSubmit());
  await expect(host).toHaveAttribute("data-saved", "#222222;");
  await compose("");
  await expect(hex).toHaveValue("#abcde");
  await expect(page.getByTestId("color")).toHaveText("#222222");
  await compose("f");
  await session.send("Input.insertText", { text: "f" });
  await expect(page.getByTestId("color")).toHaveText("#abcdef");
  await expect(host).toHaveAttribute("data-changes", "#abcdef;");
});

test("a save leaves the caret and the text of a full color alone", async ({ page }) => {
  const { host, hex } = await mountSavedForm(page);
  await hex.fill("AABBCC");
  await hex.evaluate((el) => (el as HTMLInputElement).setSelectionRange(2, 2));
  await page.keyboard.press("Control+s");
  await expect(host).toHaveAttribute("data-saved", "#aabbcc;");
  await expect(hex).toHaveValue("AABBCC");
  expect(await hex.evaluate((el) => (el as HTMLInputElement).selectionStart)).toBe(2);
});

test("editing one digit of a full color keeps the caret in place", async ({ page }) => {
  const { hex } = await mountSavedForm(page);
  await hex.fill("222222");
  await hex.evaluate((el) => (el as HTMLInputElement).setSelectionRange(1, 1));
  await page.keyboard.press("Delete");
  await page.keyboard.press("a");
  await page.keyboard.press("Delete");
  await page.keyboard.press("b");
  await expect(hex).toHaveValue("2ab222");
  await expect(page.getByTestId("color")).toHaveText("#2ab222");
});

test("an external label names the hex field", async ({ page }) => {
  await gotoPage(page, "color-input");
  await expect(page.getByRole("textbox", { name: "Brand color", exact: true })).toHaveValue(
    "#cc79a7",
  );
});

test("swatches set the color and the picker reflects it", async ({ page }) => {
  await gotoPage(page, "color-input");
  const group = page.getByRole("group", { name: "Accent color" });
  await group.getByRole("button", { name: "Bluish green" }).click();
  await expect(page.getByTestId("color-input-value")).toHaveText("#009e73");
  await expect(group.getByLabel("Open color picker")).toHaveValue("#009e73");
  await expect(group.getByRole("button", { name: "Bluish green" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(group.getByRole("button", { name: "Blue", exact: true })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
});

test("native picker input updates the value", async ({ page }) => {
  await gotoPage(page, "color-input");
  const group = page.getByRole("group", { name: "Accent color" });
  await group.getByLabel("Open color picker").fill("#cc79a7");
  await expect(page.getByTestId("color-input-value")).toHaveText("#cc79a7");
  await expect(group.getByRole("textbox", { name: "Hex color" })).toHaveValue("#cc79a7");
});

test("app-supplied invalid state and description reach both inputs", async ({ page }) => {
  await gotoPage(page, "color-input");
  const group = page.getByRole("group", { name: "Text color" });
  const hex = group.getByRole("textbox", { name: "Hex color" });
  // Yellow on white is far below 4.5:1.
  await expect(hex).toHaveAttribute("aria-invalid", "true");
  await expect(hex).toHaveAccessibleDescription(/too faint for text/);
  await expect(group.getByLabel("Open color picker")).toHaveAccessibleDescription(
    /too faint for text/,
  );

  await group.getByRole("button", { name: "Blue", exact: true }).click();
  await expect(hex).not.toHaveAttribute("aria-invalid");
  await expect(page.getByTestId("color-input-ink-hint")).not.toContainText("too faint");
});

test("mixHexColors matches the browser's color-mix in srgb", async ({ page }) => {
  await gotoPage(page, "color-input");
  const pairs: [string, string, number][] = [
    ["#0072b2", "#ffffff", 0.1],
    ["#e69f00", "#16161e", 0.14],
    ["#cc79a7", "#f5f6f8", 0.5],
  ];
  for (const [a, b, weight] of pairs) {
    const rendered = await page.evaluate(
      ({ a, b, percent }) => {
        const probe = document.createElement("div");
        probe.style.background = `color-mix(in srgb, ${a} ${percent}%, ${b})`;
        document.body.append(probe);
        // Canvas resolves the computed color to sRGB bytes on every engine.
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 1;
        const context = canvas.getContext("2d")!;
        context.fillStyle = getComputedStyle(probe).backgroundColor;
        context.fillRect(0, 0, 1, 1);
        probe.remove();
        const [r, g, b2] = context.getImageData(0, 0, 1, 1).data;
        return `#${[r, g, b2].map((v) => v!.toString(16).padStart(2, "0")).join("")}`;
      },
      { a, b, percent: weight * 100 },
    );
    // Engines round exact halves either way, so allow one step per channel.
    const channels = (hex: string) =>
      [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));
    const expected = channels(mixHexColors(a, b, weight));
    channels(rendered).forEach((value, index) => {
      expect(Math.abs(value - expected[index]!)).toBeLessThanOrEqual(1);
    });
  }
});

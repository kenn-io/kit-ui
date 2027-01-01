import { expect, test, type Page } from "@playwright/test";
import type { ComponentProps } from "svelte";
import type NumberInput from "../../src/lib/components/NumberInput.svelte";
import { gotoPage, resolvedStyle, setTheme } from "./helpers.js";

declare global {
  interface Window {
    __numberForm?: {
      log: { submitted: unknown[]; changed: (number | null)[] };
      setValue: (value: number | null) => void;
      update: (props: Partial<ComponentProps<typeof NumberInput>>) => void;
    };
  }
}

// NumberInput on the demo page: it must render exactly like the TextInput
// beside it, filter typing to numeric text, step with the arrow keys, and
// hand the page a number or null.

const CHROME = [
  "height",
  "padding-left",
  "padding-right",
  "border-top-width",
  "border-top-color",
  "border-radius",
  "background-color",
  "box-shadow",
  "font-size",
];

for (const dark of [false, true]) {
  for (const size of ["sm", "md", "lg"]) {
    test(`${size} matches the TextInput beside it (${dark ? "dark" : "light"})`, async ({
      page,
    }) => {
      await gotoPage(page, "number-input");
      await setTheme(page, { dark });
      // The theme switch starts color transitions; compare settled styles.
      await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
      const pair = page.getByTestId(`pair-${size}`);
      const [text, number] = await Promise.all(
        [".kit-text-input:not(.kit-number-input)", ".kit-number-input"].map((selector) =>
          pair.locator(selector).evaluate((el, props) => {
            const style = getComputedStyle(el);
            return Object.fromEntries(props.map((p) => [p, style.getPropertyValue(p)]));
          }, CHROME),
        ),
      );
      expect(number).toEqual(text);
    });
  }
}

test("renders a text spinbutton, which has no native spinner buttons", async ({ page }) => {
  await gotoPage(page, "number-input");
  const field = page.getByRole("spinbutton", { name: "Port (1 to 65535)" });
  await expect(field).toHaveAttribute("type", "text");
  await expect(field).toHaveAttribute("aria-valuenow", "8080");
  await expect(field).toHaveAttribute("aria-valuemin", "1");
  await expect(field).toHaveAttribute("aria-valuemax", "65535");
});

test("typing keeps only digits and reports a number", async ({ page }) => {
  await gotoPage(page, "number-input");
  const field = page.getByRole("spinbutton", { name: /Timeout/ });
  await field.fill("");
  await field.pressSequentially("4a5.-e");
  await expect(field).toHaveValue("45");
  await expect(page.getByTestId("timeout-value")).toHaveText("value: 45 (number)");
});

test("a real paste lands only as a number", async ({ page, context, browserName }) => {
  if (browserName === "chromium") {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  }
  await gotoPage(page, "number-input");
  const field = page.getByRole("spinbutton", { name: /Timeout/ });

  async function paste(text: string): Promise<void> {
    await page.evaluate((value) => navigator.clipboard.writeText(value), text);
    await field.focus();
    await field.press("ControlOrMeta+a");
    await field.press("ControlOrMeta+v");
  }

  await paste("1,000");
  await expect(field).toHaveValue("30");
  await expect(page.getByTestId("timeout-value")).toHaveText("value: 30 (number)");

  // A paste of only whitespace leaves the selected text in place.
  await paste("\n");
  await expect(field).toHaveValue("30");
  await expect(page.getByTestId("timeout-value")).toHaveText("value: 30 (number)");

  // Whitespace around a pasted number is dropped.
  await paste(" 42 ");
  await expect(field).toHaveValue("42");
  await expect(page.getByTestId("timeout-value")).toHaveText("value: 42 (number)");

  // Also when the paste lands between existing digits.
  await page.evaluate(() => navigator.clipboard.writeText(" 1 "));
  await field.evaluate((el) => (el as HTMLInputElement).setSelectionRange(1, 1));
  await field.press("ControlOrMeta+v");
  await expect(field).toHaveValue("412");
  await expect(page.getByTestId("timeout-value")).toHaveText("value: 412 (number)");
});

test("text an edit could not cancel is reverted and stays reverted", async ({ page }) => {
  await gotoPage(page, "number-input");
  const field = page.getByRole("spinbutton", { name: /Timeout/ });
  await field.focus();
  // IME composition cannot be cancelled in beforeinput, so the bad text
  // reaches the DOM before the field sees it.
  await field.evaluate((el) => {
    const input = el as HTMLInputElement;
    input.value = "30a";
    input.dispatchEvent(
      new InputEvent("input", { inputType: "insertCompositionText", bubbles: true }),
    );
  });
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
  await expect(field).toHaveValue("30");
  await expect(page.getByTestId("timeout-value")).toHaveText("value: 30 (number)");

  // A space inside a number is refused on this path too, as a paste of it is.
  await field.evaluate((el) => {
    const input = el as HTMLInputElement;
    input.value = "1 2";
    input.dispatchEvent(
      new InputEvent("input", { inputType: "insertCompositionText", bubbles: true }),
    );
  });
  await expect(field).toHaveValue("30");
  await expect(page.getByTestId("timeout-value")).toHaveText("value: 30 (number)");
});

test("Backspace shortens a value supplied beyond the safe-integer limit", async ({ page }) => {
  await gotoPage(page, "number-input");
  const field = page.getByRole("spinbutton", { name: /Oversized/ });
  await expect(field).toHaveValue("100000000000000000000");
  // End does not move the caret on macOS, so place it directly.
  await field.evaluate((el) => {
    const input = el as HTMLInputElement;
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  });
  await field.press("Backspace");
  await expect(field).toHaveValue("10000000000000000000");
  await expect(page.getByTestId("oversized-value")).toHaveText(
    "value: 10000000000000000000 (number)",
  );
  // Making it longer is still refused.
  await field.press("1");
  await expect(field).toHaveValue("10000000000000000000");
});

test("a required field holding only a minus sign blocks form submission", async ({ page }) => {
  await gotoPage(page, "number-input");
  const field = page.getByRole("spinbutton", { name: /Offset/ });
  await field.fill("");
  await field.pressSequentially("-");
  expect(await field.evaluate((el) => (el as HTMLInputElement).checkValidity())).toBe(false);
  await field.pressSequentially("5");
  expect(await field.evaluate((el) => (el as HTMLInputElement).checkValidity())).toBe(true);
});

type FieldProps = Pick<
  ComponentProps<typeof NumberInput>,
  "value" | "min" | "max" | "step" | "required" | "requiredMessage"
>;

/** Mounts a NumberInput in a form that Ctrl+S saves with requestSubmit(),
 * and returns what the form and onchange received. */
async function mountInForm(page: Page, props: FieldProps) {
  await gotoPage(page, "number-input");
  await page.evaluate(async (initial) => {
    const [{ mountReactive }, { default: Field }] = await Promise.all([
      import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
      import("/src/lib/components/NumberInput.svelte"),
    ]);
    const form = document.createElement("form");
    document.body.append(form);
    const log = { submitted: [] as unknown[], changed: [] as (number | null)[] };
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      log.submitted.push(new FormData(form).get("amount"));
    });
    form.addEventListener("keydown", (event) => {
      if (event.key !== "s" || !event.ctrlKey) return;
      event.preventDefault();
      form.requestSubmit();
    });
    const { update } = mountReactive(Field, form, {
      name: "amount",
      ariaLabel: "Amount",
      onchange: (value) => log.changed.push(value),
      ...initial,
    });
    window.__numberForm = {
      log,
      setValue: (value) => update({ value }),
      update,
    };
  }, props);
  return page.getByRole("spinbutton", { name: "Amount" });
}

const formLog = (page: Page) => page.evaluate(() => window.__numberForm!.log);

test("a typed number outside the range is not submitted before it is corrected", async ({
  page,
}) => {
  const field = await mountInForm(page, { min: 5, max: 25 });
  const message = () => field.evaluate((el) => (el as HTMLInputElement).validationMessage);

  await field.pressSequentially("28");
  await page.keyboard.press("Control+s");
  expect((await formLog(page)).submitted).toEqual([]);
  expect(await message()).toBe("Enter 25 or less.");

  await field.fill("3");
  await page.keyboard.press("Control+s");
  expect((await formLog(page)).submitted).toEqual([]);
  expect(await message()).toBe("Enter 5 or more.");

  await field.fill("28");
  await page.keyboard.press("Enter");
  await expect(field).toHaveValue("25");
  await page.keyboard.press("Control+s");
  expect((await formLog(page)).submitted.at(-1)).toBe("25");
});

test("an empty requiredMessage still blocks a lone minus sign", async ({ page }) => {
  const field = await mountInForm(page, { required: true, requiredMessage: "" });
  await field.pressSequentially("-");
  await page.keyboard.press("Control+s");
  expect((await formLog(page)).submitted).toEqual([]);
  expect(await field.evaluate((el) => (el as HTMLInputElement).validationMessage)).toBe(
    "Enter a number.",
  );
});

test("an edit back to the old number after a refresh is reported", async ({ page }) => {
  const field = await mountInForm(page, { value: 25 });
  await field.focus();
  await page.evaluate(() => window.__numberForm!.setValue(20));
  await expect(field).toHaveValue("20");
  await field.fill("25");
  await field.blur();
  await expect(field).toHaveValue("25");
  expect((await formLog(page)).changed).toEqual([25]);
});

for (const [reason, value] of [
  ["with decimals the step does not allow", 1.5],
  ["beyond the safe integers", 2 ** 53 + 2],
] as const) {
  test(`a form reset restores an original number ${reason}`, async ({ page }) => {
    const field = await mountInForm(page, { value });
    await field.fill("5");
    await field.blur();
    await expect(field).toHaveAttribute("aria-valuenow", "5");
    await page.evaluate(() => document.querySelector<HTMLFormElement>("body > form")!.reset());
    await expect(field).toHaveAttribute("aria-valuenow", String(value));
    await expect(field).toHaveValue(String(value));
  });
}

test("typing the original number again is still checked against the range", async ({ page }) => {
  const field = await mountInForm(page, { value: 30, max: 25 });
  await field.fill("3");
  await field.pressSequentially("0");
  await page.keyboard.press("Control+s");
  expect((await formLog(page)).submitted).toEqual([]);
});

test("a form sent on leaving the field holds the corrected number", async ({ page }) => {
  const field = await mountInForm(page, { value: 2, max: 3 });
  await field.evaluate((el) => {
    const form = el.closest("form")!;
    const { log, update } = window.__numberForm!;
    const send = (from: string) =>
      log.submitted.push(`${from} ${new FormData(form).get("amount") as string}`);
    update({ onchange: () => send("onchange") });
    form.addEventListener("focusout", () => send("blur"));
  });
  await field.fill("7");
  await field.blur();
  expect((await formLog(page)).submitted).toEqual(["onchange 3", "blur 3"]);
  // Corrected to the number it had before, which is no change to report.
  await field.fill("8");
  await field.blur();
  expect((await formLog(page)).submitted.slice(2)).toEqual(["blur 3"]);
});

test("a form can be submitted as soon as the field corrects its number", async ({ page }) => {
  const field = await mountInForm(page, { value: 2, max: 3 });
  await field.evaluate((el) => {
    const form = el.closest("form")!;
    window.__numberForm!.update({
      onchange: () => form.requestSubmit(),
      onblur: () => form.requestSubmit(),
    });
  });
  await field.fill("7");
  await field.blur();
  expect((await formLog(page)).submitted).toEqual(["3", "3"]);
});

test("a number that arrives while the field is disabled clears its message", async ({ page }) => {
  const field = await mountInForm(page, { max: 100 });
  const update = (props: FieldProps & { disabled?: boolean; readonly?: boolean }) =>
    page.evaluate((next) => window.__numberForm!.update(next), props);
  const message = () => field.evaluate((el) => (el as HTMLInputElement).validationMessage);
  for (const off of ["disabled", "readonly"] as const) {
    await field.fill("300");
    await expect.poll(message).toBe("Enter 100 or less.");
    await update({ [off]: true });
    await expect.poll(message).toBe("");
    await update({ value: off === "disabled" ? 50 : 60 });
    await expect(field).toHaveValue(off === "disabled" ? "50" : "60");
    await update({ [off]: false });
    await expect(field).toBeEditable();
    expect(await field.evaluate((el) => (el as HTMLInputElement).checkValidity())).toBe(true);
  }
});

test("the app's message stays when the field is disabled for a while", async ({ page }) => {
  const field = await mountInForm(page, { max: 100 });
  const update = (props: FieldProps & { disabled?: boolean }) =>
    page.evaluate((next) => window.__numberForm!.update(next), props);
  await field.fill("300");
  await field.evaluate((el) => (el as HTMLInputElement).setCustomValidity("Only 25 in stock"));
  await update({ disabled: true });
  await expect(field).toBeDisabled();
  await update({ value: 50 });
  await expect(field).toHaveValue("50");
  await update({ disabled: false });
  await expect(field).toBeEnabled();
  expect(await field.evaluate((el) => (el as HTMLInputElement).validationMessage)).toBe(
    "Only 25 in stock",
  );
});

test("the app's message stays when the app locks the field at once", async ({ page }) => {
  const field = await mountInForm(page, { max: 100 });
  for (const lock of ["disabled", "readonly"] as const) {
    await field.fill("300");
    await field.evaluate((el, lock) => {
      const { update } = window.__numberForm!;
      update({
        oninput: (value) => {
          if (value !== 28) return;
          (el as HTMLInputElement).setCustomValidity("Only 25 in stock");
          update({ [lock]: true });
        },
      });
    }, lock);
    await field.fill("28");
    await expect(field).not.toBeEditable();
    await page.evaluate((lock) => window.__numberForm!.update({ [lock]: false }), lock);
    await expect(field).toBeEditable();
    expect(await field.evaluate((el) => (el as HTMLInputElement).validationMessage)).toBe(
      "Only 25 in stock",
    );
    await field.evaluate((el) => (el as HTMLInputElement).setCustomValidity(""));
  }
});

test("the app can close the editor when the number changes", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await gotoPage(page, "number-input");
  await page.evaluate(async () => {
    const [{ mount }, { default: ClosedEditor }] = await Promise.all([
      import("/node_modules/.vite/deps/svelte.js"),
      import("/tests/browser/fixtures/ClosedEditor.svelte"),
    ]);
    const host = document.createElement("div");
    host.id = "editor";
    host.dataset["events"] = "";
    document.body.append(host);
    mount(ClosedEditor, {
      target: host,
      props: { report: (event: string) => void (host.dataset["events"] += `${event};`) },
    });
  });
  const field = page.getByRole("spinbutton", { name: "Quantity" });
  await field.fill("26");
  await page.keyboard.press("Tab");
  await expect(field).toHaveCount(0);
  await expect(page.locator("#editor")).toHaveAttribute("data-events", "change 26;blur;");
  expect(errors).toEqual([]);
});

test("a number that onchange puts back is reported each time", async ({ page }) => {
  await gotoPage(page, "number-input");
  await page.evaluate(async () => {
    const [{ mount }, { default: Fields }] = await Promise.all([
      import("/node_modules/.vite/deps/svelte.js"),
      import("/tests/browser/fixtures/SavedFields.svelte"),
    ]);
    const host = document.createElement("div");
    host.dataset["amounts"] = "";
    host.id = "saved";
    document.body.append(host);
    mount(Fields, {
      target: host,
      props: {
        onsave: () => {},
        oncolor: () => {},
        onamount: (amount: number | null) => void (host.dataset["amounts"] += `${amount};`),
      },
    });
  });
  const field = page.getByRole("spinbutton", { name: "Amount" });
  for (let i = 0; i < 2; i++) {
    await field.fill("26");
    await field.blur();
    await expect(field).toHaveValue("25");
  }
  await expect(page.locator("#saved")).toHaveAttribute("data-amounts", "26;26;");
  // Enter reports it, and leaving afterwards has nothing to add.
  await field.fill("27");
  await page.keyboard.press("Enter");
  await field.blur();
  await expect(page.locator("#saved")).toHaveAttribute("data-amounts", "26;26;27;");
  // A form sent on leaving holds what the app put back, not the corrected number.
  await field.evaluate((el) => {
    const input = el as HTMLInputElement;
    input.addEventListener("focusout", () => (input.dataset["left"] = input.value));
  });
  await field.fill("40");
  await field.blur();
  await expect(field).toHaveAttribute("data-left", "25");
});

test("a validation message that the app set stays", async ({ page }) => {
  const field = await mountInForm(page, { max: 100 });
  const message = () => field.evaluate((el) => (el as HTMLInputElement).validationMessage);
  // The app checks its stock while the field's own message goes away.
  await field.evaluate((el) =>
    window.__numberForm!.update({
      oninput: (value) => {
        if (value === 28) (el as HTMLInputElement).setCustomValidity("Only 25 in stock");
      },
    }),
  );
  await field.fill("300");
  await expect.poll(message).toBe("Enter 100 or less.");
  await field.fill("28");
  await page.keyboard.press("Control+s");
  expect(await message()).toBe("Only 25 in stock");
  expect((await formLog(page)).submitted).toEqual([]);

  // The field still shows and clears its own.
  await field.fill("300");
  await expect.poll(message).toBe("Enter 100 or less.");
  await field.fill("12");
  await expect.poll(message).toBe("");
});

test("a value set from outside replaces in-progress text", async ({ page }) => {
  await gotoPage(page, "number-input");
  const field = page.getByRole("spinbutton", { name: /Offset/ });
  await field.fill("");
  await field.pressSequentially("-");
  await expect(field).toHaveValue("-");
  // The buttons keep focus in the field, so no blur commit clears the "-".
  await page.getByRole("button", { name: "Set to 10" }).click();
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("10");
  await page.getByRole("button", { name: "Clear" }).click();
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("");
  await expect(page.getByTestId("offset-value")).toHaveText("value: null");
});

test("a value the app corrects in oninput shows at once", async ({ page }) => {
  await gotoPage(page, "number-input");
  const field = page.getByRole("spinbutton", { name: /Percent/ });
  await field.fill("");
  await field.pressSequentially("150");
  await expect(field).toHaveValue("100");
  await expect(field).toHaveAttribute("aria-valuenow", "100");
  await expect(page.getByTestId("percent-value")).toHaveText("value: 100 (number)");
});

test("a read-only field keeps an out-of-range value on blur", async ({ page }) => {
  await gotoPage(page, "number-input");
  const field = page.getByRole("spinbutton", { name: "Read-only number" });
  await field.focus();
  await field.press("ArrowUp");
  await field.press("Enter");
  await field.blur();
  await expect(field).toHaveValue("5000");
});

test("a minus sign and decimals are typed only where the range allows", async ({ page }) => {
  await gotoPage(page, "number-input");
  const offset = page.getByRole("spinbutton", { name: /Offset/ });
  await offset.fill("");
  await offset.pressSequentially("-7.5");
  await expect(offset).toHaveValue("-75");

  const ratio = page.getByRole("spinbutton", { name: /Ratio/ });
  await ratio.fill("");
  await ratio.pressSequentially("-.25");
  await expect(ratio).toHaveValue(".25");
  await expect(page.getByTestId("ratio-value")).toHaveText("value: 0.25 (number)");
});

test("arrow keys step from the value and commit each step", async ({ page }) => {
  await gotoPage(page, "number-input");
  const ratio = page.getByRole("spinbutton", { name: /Ratio/ });
  await ratio.press("ArrowUp");
  await ratio.press("ArrowUp");
  await expect(ratio).toHaveValue("0.7");
  await expect(page.getByTestId("ratio-value")).toHaveText("value: 0.7 (number)");
  await ratio.press("ArrowDown");
  await expect(ratio).toHaveAttribute("aria-valuenow", "0.6");

  const timeout = page.getByRole("spinbutton", { name: /Timeout/ });
  await timeout.press("ArrowDown");
  await expect(timeout).toHaveValue("29");
  await expect(page.getByTestId("change-count")).toHaveText("timeout changes committed: 1");
});

test("an empty field reports null and shows the invalid border", async ({ page }) => {
  await gotoPage(page, "number-input");
  const field = page.getByRole("spinbutton", { name: /Timeout/ });
  await field.fill("");
  await expect(page.getByTestId("timeout-value")).toHaveText("value: null");
  await expect(field).toHaveAttribute("aria-invalid", "true");
  const wrapper = page.locator(".kit-number-input").filter({ has: field });
  await expect(wrapper).toHaveCSS(
    "border-top-color",
    await resolvedStyle(page, "color", "var(--accent-red)"),
  );
});

test("leaving the field clamps to the range and commits once", async ({ page }) => {
  await gotoPage(page, "number-input");
  const field = page.getByRole("spinbutton", { name: /Timeout/ });
  await field.fill("5000");
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await field.blur();
  await expect(field).toHaveValue("3600");
  await expect(page.getByTestId("timeout-value")).toHaveText("value: 3600 (number)");
  await expect(page.getByTestId("change-count")).toHaveText("timeout changes committed: 1");

  await field.focus();
  await field.blur();
  await expect(page.getByTestId("change-count")).toHaveText("timeout changes committed: 1");

  // Arrow Up at max changes nothing, so it commits nothing.
  await field.press("ArrowUp");
  await expect(field).toHaveValue("3600");
  await expect(page.getByTestId("change-count")).toHaveText("timeout changes committed: 1");
});

test("leaving the field normalizes in-progress text", async ({ page }) => {
  await gotoPage(page, "number-input");
  const field = page.getByRole("spinbutton", { name: /Ratio/ });
  await field.fill("0.40");
  await field.press("Enter");
  await expect(field).toHaveValue("0.4");
});

test("a comma locale types and shows a comma, and takes a point as one", async ({ page }) => {
  await gotoPage(page, "number-input");
  const field = page.getByRole("spinbutton", { name: /Share/ });
  await field.fill("");
  await field.pressSequentially("0,25");
  await expect(field).toHaveValue("0,25");
  await expect(page.getByTestId("share-value")).toHaveText("value: 0.25 (number)");

  await field.fill("");
  await field.pressSequentially("0.75");
  await expect(field).toHaveValue("0,75");
  await expect(page.getByTestId("share-value")).toHaveText("value: 0.75 (number)");

  // A second separator of either kind is refused.
  await field.pressSequentially(",.");
  await expect(field).toHaveValue("0,75");

  await field.press("ArrowUp");
  await expect(field).toHaveValue("0,8");
  await expect(field).toHaveAttribute("aria-valuenow", "0.8");
});

test.describe("in a browser set to de-DE", () => {
  test.use({ locale: "de-DE" });

  test("a field without a locale prop uses the browser's separator", async ({ page }) => {
    await gotoPage(page, "number-input");
    const ratio = page.getByRole("spinbutton", { name: /Ratio/ });
    await expect(ratio).toHaveValue("0,5");
    await ratio.press("ArrowUp");
    await expect(ratio).toHaveValue("0,6");
  });
});

test("a decimal digit the number cannot hold is refused as it is typed", async ({ page }) => {
  const field = await mountInForm(page, { step: 0.00000001 });
  await field.pressSequentially("100000000.00000002");
  await expect(field).toHaveValue("100000000.0000000");
  await page.keyboard.press("Enter");
  await expect(field).toHaveValue("100000000");
  expect((await formLog(page)).submitted).toEqual(["100000000"]);
});

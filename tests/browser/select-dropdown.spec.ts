import { expect, test, type Page } from "@playwright/test";
import { gotoPage } from "./helpers";

// Opens the list with Beta highlighted and records each pick on the body.
async function openOnBeta(page: Page) {
  await gotoPage(page, "select-dropdown");
  const fixture = await page.evaluateHandle(async () => {
    const [{ mountReactive }, { default: SelectDropdown }] = await Promise.all([
      import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
      import("/src/lib/components/SelectDropdown.svelte"),
    ]);
    document.body.replaceChildren();
    return mountReactive(SelectDropdown, document.body, {
      value: "alpha",
      title: "Pick",
      options: [
        { value: "alpha", label: "Alpha" },
        { value: "beta", label: "Beta" },
      ],
      onchange: (value: string) => {
        document.body.dataset["value"] = value;
      },
    });
  });
  const trigger = page.getByRole("combobox", { name: "Pick: Alpha" });
  await trigger.press("Enter");
  await trigger.press("ArrowDown");
  return { fixture, trigger };
}

test("Enter picks the highlighted option after an earlier one arrives", async ({ page }) => {
  const { fixture, trigger } = await openOnBeta(page);
  await fixture.evaluate((dropdown) =>
    dropdown.update({
      options: [
        { value: "new", label: "New" },
        { value: "alpha", label: "Alpha" },
        { value: "beta", label: "Beta" },
      ],
    }),
  );
  await expect(page.getByRole("option", { name: "New" })).toBeVisible();
  await trigger.press("Enter");
  await expect(page.locator("body")).toHaveAttribute("data-value", "beta");
});

test("nothing is highlighted while the highlighted option is gone", async ({ page }) => {
  const { fixture, trigger } = await openOnBeta(page);
  const alpha = { value: "alpha", label: "Alpha" };
  const gamma = { value: "gamma", label: "Gamma" };
  const highlighted = page.locator(".kit-select-dropdown__option.highlighted");
  await fixture.evaluate((dropdown, options) => dropdown.update({ options }), [alpha, gamma]);
  await expect(highlighted).toHaveCount(0);
  await expect(trigger).not.toHaveAttribute("aria-activedescendant");

  await trigger.press("Enter");
  await expect(page.getByRole("listbox")).toBeVisible();
  await expect(page.locator("body")).not.toHaveAttribute("data-value");

  await fixture.evaluate(
    (dropdown, options) => dropdown.update({ options }),
    [alpha, { value: "beta", label: "Beta" }, gamma],
  );
  await expect(highlighted).toHaveText("Beta");

  await fixture.evaluate((dropdown, options) => dropdown.update({ options }), [alpha, gamma]);
  await trigger.press("ArrowUp");
  await expect(highlighted).toHaveText("Gamma");
});

test("the highlighted option stays in view when many arrive before it", async ({ page }) => {
  const { fixture } = await openOnBeta(page);
  const many = Array.from({ length: 40 }, (_, i) => ({ value: `new-${i}`, label: `New ${i}` }));
  const options = [...many, { value: "alpha", label: "Alpha" }, { value: "beta", label: "Beta" }];
  await fixture.evaluate((dropdown, next) => dropdown.update({ options: next }), options);
  const beta = page.getByRole("option", { name: "Beta" });
  await expect(beta).toBeInViewport({ ratio: 1 });

  // Hovering a row out of view, or passing the same values again, scrolls nothing.
  const list = page.getByRole("listbox");
  await list.evaluate((element) => (element.scrollTop = 0));
  const first = page.getByRole("option", { name: "New 0", exact: true });
  await beta.dispatchEvent("pointermove");
  await expect(beta).toHaveClass(/highlighted/);
  await fixture.evaluate((dropdown, next) => dropdown.update({ options: next }), [...options]);
  await expect(first).toBeInViewport({ ratio: 1 });
  await expect(beta).not.toBeInViewport();

  // Neither does an option arriving after the highlighted one.
  const appended = [...options, { value: "gamma", label: "Gamma" }];
  await fixture.evaluate((dropdown, next) => dropdown.update({ options: next }), appended);
  await expect(page.getByRole("option", { name: "Gamma" })).toBeAttached();
  await expect(first).toBeInViewport({ ratio: 1 });
  await expect(beta).not.toBeInViewport();
});

test("a resting pointer keeps the keyboard highlight when options move under it", async ({
  page,
}) => {
  const { fixture, trigger } = await openOnBeta(page);
  const highlighted = page.locator(".kit-select-dropdown__option.highlighted");
  await page.getByRole("option", { name: "Alpha" }).hover();
  await expect(highlighted).toHaveText("Alpha");
  await trigger.press("ArrowDown");
  await expect(highlighted).toHaveText("Beta");
  // Only the highlighted row looks highlighted, though the pointer is still on Alpha.
  await expect(page.getByRole("option", { name: "Alpha" })).toHaveCSS(
    "background-color",
    "rgba(0, 0, 0, 0)",
  );

  const options = ["New", "Alpha", "Beta"].map((label) => ({ value: label.toLowerCase(), label }));
  await fixture.evaluate((dropdown, next) => dropdown.update({ options: next }), options);
  // The browser reports the row that slid under the pointer after the next layout.
  await page.waitForFunction(() => document.querySelector('[role="option"]:hover'));
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 100))),
  );
  await expect(highlighted).toHaveText("Beta");
});

test("the current value is highlighted when options arrive after opening", async ({ page }) => {
  await gotoPage(page, "select-dropdown");
  const fixture = await page.evaluateHandle(async () => {
    const [{ mountReactive }, { default: SelectDropdown }] = await Promise.all([
      import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
      import("/src/lib/components/SelectDropdown.svelte"),
    ]);
    document.body.replaceChildren();
    return mountReactive(SelectDropdown, document.body, {
      value: "beta",
      title: "Pick",
      options: [] as { value: string; label: string }[],
      onchange: () => {},
    });
  });
  await page.getByRole("combobox", { name: "Pick: beta" }).press("Enter");
  await fixture.evaluate((dropdown) =>
    dropdown.update({
      options: [
        { value: "alpha", label: "Alpha" },
        { value: "beta", label: "Beta" },
      ],
    }),
  );
  await expect(page.locator(".kit-select-dropdown__option.highlighted")).toHaveText("Beta");
});

test("Home, End, and typing first letters navigate the open list and suppress app shortcuts", async ({
  page,
}) => {
  await gotoPage(page, "select-dropdown");
  await page.evaluate(async () => {
    const [{ mountReactive }, { default: SelectDropdown }, { appShortcuts, initShortcuts }] =
      await Promise.all([
        import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
        import("/src/lib/components/SelectDropdown.svelte"),
        import("/src/lib/utils/shortcuts.ts"),
      ]);
    document.body.replaceChildren();
    document.body.dataset["shortcutRuns"] = "0";
    initShortcuts();
    const bump = () => {
      document.body.dataset["shortcutRuns"] = String(
        Number(document.body.dataset["shortcutRuns"]) + 1,
      );
    };
    appShortcuts.register("e", bump);
    appShortcuts.register("z", bump);
    mountReactive(SelectDropdown, document.body, {
      value: "alpha",
      title: "Region",
      options: [
        { value: "disabled-first", label: "Aardvark", disabled: true },
        { value: "alpha", label: "Alpha" },
        { value: "east", label: "East" },
        { value: "earth", label: "Earth" },
        { value: "west", label: "West" },
        { value: "disabled-last", label: "Zephyr", disabled: true },
      ],
      onchange: (value: string) => {
        document.body.dataset["value"] = value;
      },
    });
  });

  const trigger = page.getByRole("combobox", { name: "Region: Alpha" });
  const highlighted = page.locator(".kit-select-dropdown__option.highlighted");
  await trigger.press("Enter");

  // End and Home skip disabled options at the ends.
  await trigger.press("End");
  await expect(highlighted).toHaveText("West");
  await trigger.press("Home");
  await expect(highlighted).toHaveText("Alpha");

  // Typing a prefix highlights matching option without firing the app's 'e' shortcut.
  await trigger.press("e");
  await expect(highlighted).toHaveText("East");
  await expect(page.locator("body")).toHaveAttribute("data-shortcut-runs", "0");

  // Continuing a multi-letter prefix stays on East for "ea" and moves to Earth for "ear".
  await trigger.press("a");
  await expect(highlighted).toHaveText("East");
  await trigger.press("r");
  await expect(highlighted).toHaveText("Earth");

  // Repeated single letter cycles matching options.
  await trigger.press("Home");
  await expect(highlighted).toHaveText("Alpha");
  await trigger.press("e");
  await expect(highlighted).toHaveText("East");
  await trigger.press("e");
  await expect(highlighted).toHaveText("Earth");

  // Typing a letter with no match still suppresses app shortcuts while open.
  await trigger.press("z");
  await expect(page.locator("body")).toHaveAttribute("data-shortcut-runs", "0");

  await trigger.press("Enter");
  await expect(page.locator("body")).toHaveAttribute("data-value", "earth");
});

test("picking the already-selected option closes the list without calling onchange", async ({
  page,
}) => {
  await gotoPage(page, "select-dropdown");
  await page.evaluate(async () => {
    const [{ mountReactive }, { default: SelectDropdown }] = await Promise.all([
      import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
      import("/src/lib/components/SelectDropdown.svelte"),
    ]);
    document.body.replaceChildren();
    document.body.dataset["changes"] = "0";
    mountReactive(SelectDropdown, document.body, {
      value: "alpha",
      title: "Pick",
      options: [
        { value: "alpha", label: "Alpha" },
        { value: "beta", label: "Beta" },
      ],
      onchange: (value: string) => {
        document.body.dataset["changes"] = String(Number(document.body.dataset["changes"]) + 1);
        document.body.dataset["value"] = value;
      },
    });
  });

  const trigger = page.getByRole("combobox", { name: "Pick: Alpha" });
  await trigger.press("Enter");
  await trigger.press("Enter");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await expect(page.locator("body")).toHaveAttribute("data-changes", "0");

  // Clicking the selected option also skips onchange.
  await trigger.click();
  await page.getByRole("option", { name: "Alpha" }).click();
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await expect(page.locator("body")).toHaveAttribute("data-changes", "0");

  // Choosing a different option calls onchange once.
  await trigger.click();
  await page.getByRole("option", { name: "Beta" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-changes", "1");
  await expect(page.locator("body")).toHaveAttribute("data-value", "beta");
});

test("long list in a short window caps height to its side and never covers the trigger", async ({
  page,
}) => {
  await page.setViewportSize({ width: 800, height: 600 });
  await gotoPage(page, "select-dropdown");
  await page.evaluate(async () => {
    const [{ mountReactive }, { default: SelectDropdown }] = await Promise.all([
      import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
      import("/src/lib/components/SelectDropdown.svelte"),
    ]);
    document.body.replaceChildren();
    const wrap = document.createElement("div");
    wrap.style.cssText = "position:fixed;left:40px;top:285px;width:200px";
    document.body.append(wrap);
    document.body.dataset["changes"] = "0";
    mountReactive(SelectDropdown, wrap, {
      value: "opt-1",
      title: "Many",
      options: Array.from({ length: 30 }, (_, i) => ({
        value: `opt-${i + 1}`,
        label: `Option ${i + 1}`,
      })),
      onchange: (value: string) => {
        document.body.dataset["changes"] = String(Number(document.body.dataset["changes"]) + 1);
        document.body.dataset["value"] = value;
      },
    });
  });

  const trigger = page.getByRole("combobox", { name: "Many: Option 1" });
  const triggerBox = await trigger.boundingBox();
  if (!triggerBox) throw new Error("Missing trigger");
  const cx = triggerBox.x + triggerBox.width / 2;
  const cy = triggerBox.y + triggerBox.height / 2;

  await page.mouse.click(cx, cy);
  const list = page.getByRole("listbox");
  await expect(list).toBeVisible();
  const listBox = await list.boundingBox();
  if (!listBox) throw new Error("Missing list");

  // List must stay inside the viewport and not overlap the trigger vertically.
  expect(listBox.y).toBeGreaterThanOrEqual(0);
  expect(listBox.y + listBox.height).toBeLessThanOrEqual(600);
  const overlapsTrigger =
    listBox.y < triggerBox.y + triggerBox.height && listBox.y + listBox.height > triggerBox.y;
  expect(overlapsTrigger).toBe(false);

  // Clicking the trigger's coordinates again closes the list without selecting an option.
  await page.mouse.click(cx, cy);
  await expect(list).toHaveCount(0);
  await expect(page.locator("body")).toHaveAttribute("data-changes", "0");
});

test("opening by click focuses the trigger even when mousedown does not focus buttons", async ({
  page,
}) => {
  await gotoPage(page, "select-dropdown");
  await page.evaluate(async () => {
    const [{ mountReactive }, { default: SelectDropdown }] = await Promise.all([
      import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
      import("/src/lib/components/SelectDropdown.svelte"),
    ]);
    document.body.replaceChildren();
    mountReactive(SelectDropdown, document.body, {
      value: "alpha",
      title: "Pick",
      options: [
        { value: "alpha", label: "Alpha" },
        { value: "beta", label: "Beta" },
        { value: "gamma", label: "Gamma" },
      ],
      onchange: (value: string) => {
        document.body.dataset["value"] = value;
      },
    });
    // Safari does not move focus to a button on mousedown; preventing
    // mousedown's default reproduces that in Chromium so only the component's
    // own focus() call can satisfy the assertion.
    const button = document.querySelector<HTMLButtonElement>(".kit-select-dropdown__trigger");
    button?.addEventListener("mousedown", (event) => event.preventDefault());
  });

  const trigger = page.getByRole("combobox", { name: "Pick: Alpha" });
  await trigger.click();
  await expect(trigger).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.locator("body")).toHaveAttribute("data-value", "beta");
});

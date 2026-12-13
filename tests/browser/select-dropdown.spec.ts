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

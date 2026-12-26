import { expect, test } from "@playwright/test";
import { gotoPage } from "./helpers.js";

// Values an app may repeat in a list prop. Svelte throws on a repeated
// `{#each}` key, and the list disappears or stops updating.

test("ChipStack expands to a list with repeated items", async ({ page }) => {
  await gotoPage(page, "chip-stack");
  await page.evaluate(async () => {
    const [{ mount, createRawSnippet }, { default: ChipStack }] = await Promise.all([
      import("/node_modules/.vite/deps/svelte.js"),
      import("/src/lib/components/ChipStack.svelte"),
    ]);
    mount(ChipStack, {
      target: document.body,
      props: {
        ariaLabel: "Topics",
        items: ["api", "docs", "api", "kit-repeat-2", "api"],
        maxVisible: 2,
        chip: createRawSnippet((item: () => unknown) => ({
          render: () => `<span data-topic>${String(item())}</span>`,
        })),
      },
    });
  });
  const stack = page.getByRole("group", { name: "Topics" });
  await expect(stack.locator("[data-topic]")).toHaveText(["api", "docs"]);
  await stack.getByRole("button", { name: "Show 3 more" }).click();
  await expect(stack.locator("[data-topic]")).toHaveText([
    "api",
    "docs",
    "api",
    "kit-repeat-2",
    "api",
  ]);
});

test("ColorInput keeps two swatches of the same color", async ({ page }) => {
  await gotoPage(page, "color-input");
  await page.evaluate(async () => {
    const [{ mountReactive }, { default: ColorInput }] = await Promise.all([
      import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
      import("/src/lib/components/ColorInput.svelte"),
    ]);
    const fixed = [
      { value: "#0072b2", label: "Ocean" },
      { value: "#e69f00", label: "Amber" },
    ];
    const host = document.createElement("div");
    document.body.append(host);
    // A "Recent" swatch follows the picked color, as an app would do.
    const view = mountReactive(ColorInput, host, {
      value: "#e63946",
      ariaLabel: "Label color",
      swatches: [{ value: "#e63946", label: "Recent" }, ...fixed],
      onchange: (value: string) =>
        view.update({ value, swatches: [{ value, label: "Recent" }, ...fixed] }),
    });
  });
  const field = page.getByRole("group", { name: "Label color" });
  const pressed = (label: string) => field.getByRole("button", { name: label, pressed: true });
  await field.getByRole("button", { name: "Ocean" }).click();
  await expect(pressed("Recent")).toBeVisible();
  await expect(pressed("Ocean")).toBeVisible();
  await field.getByRole("button", { name: "Amber" }).click();
  await expect(pressed("Amber")).toBeVisible();
  await expect(pressed("Ocean")).toHaveCount(0);
});

test("FilterDropdown opens with sections that share an empty or repeated title", async ({
  page,
}) => {
  await gotoPage(page, "filter-dropdown");
  await page.evaluate(async () => {
    const [{ mount }, { default: FilterDropdown }] = await Promise.all([
      import("/node_modules/.vite/deps/svelte.js"),
      import("/src/lib/components/FilterDropdown.svelte"),
    ]);
    const section = (title: string, label: string) => ({
      title,
      items: [{ id: label, label, active: false, onSelect() {} }],
    });
    mount(FilterDropdown, {
      target: document.body,
      props: {
        label: "Repeated titles",
        sections: [
          section("", "Open"),
          section("", "Closed"),
          section("Team", "Core"),
          section("Team", "Docs"),
        ],
      },
    });
  });
  await page.getByRole("button", { name: "Repeated titles" }).click();
  await expect(page.locator(".kit-filter-dropdown__item")).toHaveText([
    "Open",
    "Closed",
    "Core",
    "Docs",
  ]);
});

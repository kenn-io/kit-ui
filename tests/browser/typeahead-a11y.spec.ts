import { expect, test, type Page } from "@playwright/test";
import { createRequire } from "node:module";
import type { ComponentProps } from "svelte";
import type TypeaheadComponent from "../../src/lib/components/Typeahead.svelte";
import { gotoPage, setTheme } from "./helpers.js";

// axe-core against an open Typeahead (its combobox input and panel). Consumers run axe on their
// pages with a picker open, so every open state the component renders must
// pass on its own: the empty and loading popups (a listbox needs option
// children) and highlighted matches (normal-size text needs 4.5:1).

const axePath = createRequire(import.meta.url).resolve("axe-core/axe.min.js");

async function axeViolations(page: Page): Promise<string[]> {
  await page.addScriptTag({ path: axePath });
  return page.evaluate(async () => {
    const axe = (window as unknown as { axe: typeof import("axe-core") }).axe;
    const result = await axe.run(".kit-typeahead:has(.kit-typeahead__panel)", {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
    });
    return result.violations.flatMap((v) =>
      v.nodes.map((n) => `${v.id}: ${n.target.join(" ")} — ${n.failureSummary ?? ""}`),
    );
  });
}

type TypeaheadProps = ComponentProps<typeof TypeaheadComponent>;

async function mountTypeahead(
  page: Page,
  props: Pick<TypeaheadProps, "options" | "remote" | "loading" | "error">,
): Promise<void> {
  await gotoPage(page, "typeahead");
  await page.evaluate(async (props) => {
    const [{ mount }, { default: Typeahead }] = await Promise.all([
      import("/node_modules/.vite/deps/svelte.js"),
      import("/src/lib/components/Typeahead.svelte"),
    ]);
    document.body.replaceChildren();
    const target = document.createElement("div");
    document.body.append(target);
    mount(Typeahead, {
      target,
      props: {
        value: "",
        fallbackLabel: "Anyone",
        placeholder: "Find a person…",
        onselect: () => {},
        ...props,
      },
    });
  }, props);
  await page.getByRole("button", { name: "Find a person…" }).click();
  await expect(page.locator(".kit-typeahead__panel")).toBeVisible();
}

async function expectCollapsed(page: Page): Promise<void> {
  const input = page.getByRole("combobox", { name: "Find a person…" });
  await expect(input).toHaveAttribute("aria-expanded", "false");
  await expect(input).not.toHaveAttribute("aria-controls");
}

for (const dark of [false, true]) {
  const theme = dark ? "dark" : "light";

  test.describe(`${theme} theme`, () => {
    test("a loading popup with no options passes axe", async ({ page }) => {
      await mountTypeahead(page, { options: [], remote: true, loading: true });
      await setTheme(page, { dark });
      await expect(page.getByText("Loading…")).toBeVisible();
      await expectCollapsed(page);
      expect(await axeViolations(page)).toEqual([]);
    });

    test("an empty popup passes axe", async ({ page }) => {
      await mountTypeahead(page, { options: [], remote: true });
      await setTheme(page, { dark });
      await expect(page.getByText("No matches")).toBeVisible();
      await expectCollapsed(page);
      expect(await axeViolations(page)).toEqual([]);
    });

    test("a vetoed selection with no options passes axe", async ({ page }) => {
      await mountTypeahead(page, { options: [], remote: true, error: "Could not load people" });
      await setTheme(page, { dark });
      await expect(page.getByText("Could not load people")).toBeVisible();
      await expectCollapsed(page);
      expect(await axeViolations(page)).toEqual([]);
    });

    test("highlighted matches pass axe", async ({ page }) => {
      await gotoPage(page, "typeahead");
      await setTheme(page, { dark });
      await page.getByRole("button", { name: "Filter repositories…" }).click();
      await page.getByRole("combobox", { name: "Filter repositories…" }).fill("kenn");
      await expect(page.locator(".kit-typeahead__match").first()).toBeVisible();
      const input = page.getByRole("combobox", { name: "Filter repositories…" });
      await expect(input).toHaveAttribute("aria-expanded", "true");
      const listId = await input.getAttribute("aria-controls");
      await expect(page.locator(`[id="${listId}"]`)).toHaveAttribute("role", "listbox");
      expect(await axeViolations(page)).toEqual([]);
    });
  });
}

test("the trigger and the search input both read the picker's description", async ({ page }) => {
  await gotoPage(page, "typeahead");
  await page.evaluate(async () => {
    const [{ mount }, { default: Typeahead }] = await Promise.all([
      import("/node_modules/.vite/deps/svelte.js"),
      import("/src/lib/components/Typeahead.svelte"),
    ]);
    document.body.replaceChildren();
    const target = document.createElement("div");
    const error = document.createElement("span");
    error.id = "picker-error";
    error.textContent = "Could not save the team.";
    document.body.append(target, error);
    mount(Typeahead, {
      target,
      props: {
        options: [{ name: "a", label: "Alpha" }],
        value: "",
        fallbackLabel: "Anyone",
        placeholder: "Find a person…",
        ariaDescribedby: "picker-error",
        onselect: () => {},
      },
    });
  });
  const trigger = page.getByRole("button", { name: "Find a person…" });
  await expect(trigger).toHaveAccessibleDescription("Could not save the team.");
  await trigger.click();
  await expect(page.getByRole("combobox", { name: "Find a person…" })).toHaveAccessibleDescription(
    "Could not save the team.",
  );
});

import { expect, test } from "@playwright/test";
import examples from "../unit/textmatch-examples.json" with { type: "json" };
import { gotoPage } from "./helpers.js";

for (const control of ["typeahead", "dropdown", "palette"]) {
  test(`${control} matches the shared text examples`, async ({ page }) => {
    await gotoPage(page, "typeahead");
    await page.evaluate(
      async ({ control, labels }) => {
        const { mount } = await import("/node_modules/.vite/deps/svelte.js");
        const target = document.createElement("div");
        document.body.replaceChildren(target);
        const items = labels.map((label, i) => ({ label, id: String(i + 1) }));
        if (control === "typeahead") {
          const { default: Typeahead } = await import("/src/lib/components/Typeahead.svelte");
          const options = items.map(({ label, id }) => ({ label, name: id }));
          mount(Typeahead, {
            target,
            props: {
              options,
              value: "",
              fallbackLabel: "People",
              placeholder: "Search people",
              onselect: () => {},
            },
          });
        } else if (control === "dropdown") {
          const { default: FilterDropdown } =
            await import("/src/lib/components/FilterDropdown.svelte");
          const sections = [
            { items: items.map((item) => ({ ...item, active: false, onSelect: () => {} })) },
          ];
          mount(FilterDropdown, { target, props: { label: "People", searchable: true, sections } });
        } else {
          const { default: CommandPalette } =
            await import("/src/lib/components/CommandPalette.svelte");
          mount(CommandPalette, {
            target,
            props: { commands: items, open: true, onrun: () => {} },
          });
        }
      },
      { control, labels: [...new Set(examples.map((e) => e.text))] },
    );
    if (control !== "palette") await page.getByRole("button", { name: /People/ }).click();
    const input = page.locator("input:visible");
    for (const { query, text, match } of examples) {
      await input.fill(query);
      const row = page
        .getByRole(control === "dropdown" ? "button" : "option")
        .filter({ hasText: new RegExp(`^\\s*${text}\\s*$`) });
      await expect(row).toHaveCount(match ? 1 : 0);
      if (match && control !== "dropdown") await expect(row.locator("mark")).toHaveCount(1);
    }
  });
}

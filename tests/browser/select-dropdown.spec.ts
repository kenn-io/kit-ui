import { expect, test } from "@playwright/test";
import { gotoPage } from "./helpers";

test("Enter picks the highlighted option after an earlier one arrives", async ({ page }) => {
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

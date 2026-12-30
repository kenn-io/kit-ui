import { expect, test, type Page } from "@playwright/test";
import { gotoPage } from "./helpers.js";

// A long Typeahead or CommandPalette list renders its first 100 rows, and
// more as they are scrolled or moved to.

async function mountTypeahead(
  page: Page,
  count: number,
  props: { allowClear?: boolean; allowCustom?: boolean; value?: string } = {},
): Promise<void> {
  await gotoPage(page, "typeahead");
  await page.evaluate(
    async ([count, props]) => {
      const [{ mount }, { default: Typeahead }] = await Promise.all([
        import("/node_modules/.vite/deps/svelte.js"),
        import("/src/lib/components/Typeahead.svelte"),
      ]);
      const target = document.createElement("div");
      target.id = "long-list";
      document.body.replaceChildren(target);
      mount(Typeahead, {
        target,
        props: {
          options: Array.from({ length: count }, (_, i) => ({
            name: `option-${i + 1}`,
            label: `Option ${i + 1}`,
          })),
          fallbackLabel: "Any",
          placeholder: "Filter options",
          onselect: (value: string) => {
            target.dataset["value"] = value;
          },
          ...props,
        },
      });
    },
    [count, props] as const,
  );
  await page.locator(".kit-typeahead__trigger").click();
}

async function mountPalette(page: Page, count: number): Promise<void> {
  await gotoPage(page, "command-palette");
  await page.evaluate(async (count) => {
    const [{ mount }, { default: CommandPalette }] = await Promise.all([
      import("/node_modules/.vite/deps/svelte.js"),
      import("/src/lib/components/CommandPalette.svelte"),
    ]);
    const target = document.createElement("div");
    document.body.replaceChildren(target);
    mount(CommandPalette, {
      target,
      props: {
        open: true,
        commands: Array.from({ length: count }, (_, i) => ({
          id: `command-${i + 1}`,
          label: `Command ${i + 1}`,
          section: i < 150 ? "First" : "Second",
        })),
        onrun: ({ id }: { id: string }) => {
          target.id = `ran-${id}`;
        },
      },
    });
  }, count);
}

const options = (page: Page) => page.getByRole("option");
const scrollToEnd = (page: Page, scroller: string) =>
  page.locator(scroller).evaluate((el) => (el.scrollTop = el.scrollHeight));
const activeOption = (page: Page) =>
  page.getByRole("combobox").evaluate((input) => {
    const active = document.getElementById(input.getAttribute("aria-activedescendant")!);
    return active?.textContent?.trim();
  });

test("a long typeahead list renders more rows as the end comes near", async ({ page }) => {
  await mountTypeahead(page, 350);
  await expect(options(page)).toHaveCount(100);
  for (const count of [200, 300, 350]) {
    await scrollToEnd(page, ".kit-typeahead__body");
    await expect(options(page)).toHaveCount(count);
  }
  await expect(options(page).last()).toHaveText("Option 350");

  await page.getByRole("combobox").fill("option");
  await expect(options(page)).toHaveCount(100);
});

test("a long typeahead list tells assistive tech its full length", async ({ page }) => {
  await mountTypeahead(page, 350, { allowClear: true });
  await expect(options(page).first()).toHaveAttribute("aria-posinset", "1");
  await expect(options(page).last()).toHaveText("Option 100");
  await expect(options(page).last()).toHaveAttribute("aria-posinset", "101");
  await expect(options(page).last()).toHaveAttribute("aria-setsize", "351");

  // A list that renders whole needs no numbers.
  await page.getByRole("combobox").fill("option 35");
  await expect(options(page)).toHaveCount(3);
  await expect(options(page).first()).not.toHaveAttribute("aria-setsize");
});

test("arrow keys reach typeahead rows past the rendered ones", async ({ page }) => {
  await mountTypeahead(page, 350);
  for (let i = 0; i < 100; i += 1) await page.keyboard.press("ArrowDown");
  await expect.poll(() => activeOption(page)).toBe("Option 101");
  await page.keyboard.press("ArrowUp");
  await expect.poll(() => activeOption(page)).toBe("Option 100");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.locator("#long-list")).toHaveAttribute("data-value", "option-101");
});

test("a typeahead query finds an option that was not rendered", async ({ page }) => {
  await mountTypeahead(page, 350);
  await page.getByRole("combobox").fill("option 349");
  await expect(options(page)).toHaveText(["Option 349"]);
});

test("a custom typeahead value stays reachable without rendering every match", async ({ page }) => {
  await mountTypeahead(page, 350, { allowCustom: true });
  await page.getByRole("combobox").fill("option");
  await expect(options(page)).toHaveCount(101);
  await expect.poll(() => activeOption(page)).toBe('Use "option"');
  await expect(options(page).last()).toHaveAttribute("aria-posinset", "351");
  // Showing the marked custom row must not load rows that push it away.
  await page.evaluate(async () => {
    for (let i = 0; i < 5; i += 1) await new Promise(requestAnimationFrame);
  });
  await expect(options(page)).toHaveCount(101);
  await expect(options(page).last()).toBeInViewport();

  // The reader can still scroll for more.
  const list = page.locator(".kit-typeahead__body");
  await list.evaluate((el) => (el.scrollTop = 0));
  await expect(options(page).last()).not.toBeInViewport();
  await list.evaluate((el) => (el.scrollTop = el.scrollHeight - el.clientHeight - 20));
  await expect(options(page)).toHaveCount(201);
});

test("a long palette renders more commands, with their headings", async ({ page }) => {
  await mountPalette(page, 350);
  const headings = page.locator(".kit-command-palette__section");
  await expect(options(page)).toHaveCount(100);
  await expect(options(page).last()).toHaveAttribute("aria-posinset", "100");
  await expect(options(page).last()).toHaveAttribute("aria-setsize", "350");
  await expect(headings).toHaveText(["First"]);
  await scrollToEnd(page, ".kit-command-palette__list");
  await expect(options(page)).toHaveCount(200);
  await expect(headings).toHaveText(["First", "Second"]);
});

test("ArrowUp from the first palette command shows and runs the last", async ({ page }) => {
  await mountPalette(page, 350);
  await expect.poll(() => activeOption(page)).toBe("Command 1");
  await page.keyboard.press("ArrowUp");
  await expect.poll(() => activeOption(page)).toBe("Command 350");
  await expect(page.locator(".kit-command-palette__option.highlighted")).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(page.locator("#ran-command-350")).toBeAttached();
});

for (const [name, mount, scroller] of [
  ["typeahead", mountTypeahead, ".kit-typeahead__body"],
  ["palette", mountPalette, ".kit-command-palette__list"],
] as const) {
  test(`a new query in a scrolled ${name} list starts at its first match`, async ({ page }) => {
    await mount(page, 350);
    await scrollToEnd(page, scroller);
    await expect(options(page)).toHaveCount(200);
    await scrollToEnd(page, scroller);
    await expect(options(page)).toHaveCount(300);
    // Matches every option.
    await page.getByRole("combobox").fill("o");
    await expect(options(page)).toHaveCount(100);
    await expect(options(page).first()).toBeInViewport();
    expect(await page.locator(scroller).evaluate((el) => el.scrollTop)).toBe(0);
    // No more arrive until the reader asks for them.
    await page.evaluate(async () => {
      for (let i = 0; i < 5; i += 1) await new Promise(requestAnimationFrame);
    });
    await expect(options(page)).toHaveCount(100);
  });
}

test("moving back up a long palette keeps its rendered commands", async ({ page }) => {
  await mountPalette(page, 350);
  await page.keyboard.press("ArrowUp");
  await expect(options(page)).toHaveCount(350);
  const list = page.locator(".kit-command-palette__list");
  await list.evaluate((el) => (el.scrollTop -= 60 * 36));
  const before = await list.evaluate((el) => el.scrollTop);
  await list.hover();
  await expect.poll(() => activeOption(page)).not.toBe("Command 350");
  await expect(options(page)).toHaveCount(350);
  expect(await list.evaluate((el) => el.scrollTop)).toBe(before);
});

test("moving back up a long typeahead list keeps its rendered rows", async ({ page }) => {
  await mountTypeahead(page, 350);
  for (let i = 0; i < 100; i += 1) await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  await expect.poll(() => activeOption(page)).toBe("Option 100");
  await expect(options(page)).toHaveCount(200);
});

test("a long typeahead list opens at a choice far down and keeps it there", async ({ page }) => {
  await mountTypeahead(page, 350, { value: "option-250" });
  const chosen = page.getByRole("option", { name: "Option 250", exact: true });
  await expect(chosen).toBeInViewport();
  await expect(options(page)).toHaveCount(300);
  const list = page.locator(".kit-typeahead__body");
  // Pointing at a row in an earlier batch must not remove the later ones.
  await list.evaluate((el) => (el.scrollTop = 0));
  await options(page).nth(1).hover();
  await expect.poll(() => activeOption(page)).toBe("Option 2");
  await expect(options(page)).toHaveCount(300);
});

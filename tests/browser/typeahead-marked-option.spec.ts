import { expect, test, type Page } from "@playwright/test";
import type { ComponentProps } from "svelte";
import type Typeahead from "../../src/lib/components/Typeahead.svelte";
import { gotoPage } from "./helpers.js";

// Which option Enter takes, and what survives while the list is open.

type Options = ComponentProps<typeof Typeahead>["options"];
type Settings = Partial<
  Pick<
    ComponentProps<typeof Typeahead>,
    | "options"
    | "value"
    | "remote"
    | "loading"
    | "allowCustom"
    | "allowClear"
    | "highlightFirstOption"
  >
>;

declare global {
  interface Window {
    __typeahead?: { chosen: string[]; update: (next: Settings) => void };
  }
}

const named = (...names: string[]): Options => names.map((name) => ({ name, label: name }));

/** Mounts a Typeahead that records each choice, and focuses its trigger. */
async function mountTypeahead(page: Page, settings: Settings): Promise<void> {
  await gotoPage(page, "typeahead");
  await page.evaluate(async (initial) => {
    const [{ mountReactive }, { default: Typeahead }] = await Promise.all([
      import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
      import("/src/lib/components/Typeahead.svelte"),
    ]);
    const host = document.createElement("div");
    document.body.replaceChildren(host);
    const chosen: string[] = [];
    const { update } = mountReactive(Typeahead, host, {
      options: [],
      fallbackLabel: "Nothing chosen",
      placeholder: "Pick one",
      onselect: (name) => void chosen.push(name),
      ...initial,
    });
    window.__typeahead = { chosen, update };
  }, settings);
  await page.getByRole("button", { name: "Pick one" }).focus();
}

const update = (page: Page, next: Settings) =>
  page.evaluate((settings) => window.__typeahead!.update(settings), next);
const chosen = (page: Page) => page.evaluate(() => window.__typeahead!.chosen);
const field = (page: Page) => page.getByRole("combobox", { name: "Pick one" });
const option = (page: Page, name: string) => page.getByRole("option", { name, exact: true });

/** The text of the row the field names as active, or null with none. */
const marked = (page: Page) =>
  field(page).evaluate((input) => {
    const id = input.getAttribute("aria-activedescendant");
    return id === null ? null : (document.getElementById(id)?.textContent?.trim() ?? "missing row");
  });

for (const [query, earlier, phrase] of [
  ["john s", "Sam Johnson", "John Smith"],
  ["acme invoice", "Invoice, Acme", "Acme invoice"],
] as const) {
  test(`Enter prefers the phrase "${query}" over separate words`, async ({ page }) => {
    await mountTypeahead(page, { options: named(earlier, phrase) });
    await page.keyboard.press("ArrowDown");
    await field(page).fill(query);
    await expect(page.getByRole("option")).toHaveText([earlier, phrase]);
    await field(page).press("Enter");
    expect(await chosen(page)).toEqual([phrase]);
  });
}

for (const highlightFirstOption of [false, true]) {
  test(`Enter takes the phrase's row in a group, highlightFirstOption ${highlightFirstOption}`, async ({
    page,
  }) => {
    const group = { name: "ny", label: "New York", children: named("Alpha") };
    await mountTypeahead(page, {
      options: [...named("York, New"), group],
      highlightFirstOption,
    });
    await page.keyboard.press("ArrowDown");
    await field(page).fill("new york");
    await expect.poll(() => marked(page)).toContain(highlightFirstOption ? "Alpha" : "New York");
  });
}

test("Enter waits for remote results instead of taking a row of the last list", async ({
  page,
}) => {
  await mountTypeahead(page, { remote: true, options: named("KATA-3", "KATA-7") });
  await page.keyboard.press("ArrowDown");
  await page.keyboard.type("KATA-42");
  await expect.poll(() => marked(page)).toBeNull();
  await page.keyboard.press("Enter");
  expect(await chosen(page)).toEqual([]);
  await expect(field(page)).toHaveValue("KATA-42");

  await update(page, { options: named("KATA-42") });
  await expect.poll(() => marked(page)).toBe("KATA-42");
  await page.keyboard.press("Enter");
  expect(await chosen(page)).toEqual(["KATA-42"]);
});

test("a remote row the user moves to or names in full can be chosen at once", async ({ page }) => {
  await mountTypeahead(page, { remote: true, options: named("KATA-3", "KATA-7") });
  await page.keyboard.type("K");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Pick one" })).toBeFocused();

  await page.keyboard.type("KATA-7");
  await page.keyboard.press("Enter");
  expect(await chosen(page)).toEqual(["KATA-3", "KATA-7"]);
});

test("returning to the query the remote rows answer marks them again", async ({ page }) => {
  await mountTypeahead(page, { remote: true, options: named("old") });
  await page.keyboard.type("al");
  await update(page, { options: named("alpha", "also") });
  await expect.poll(() => marked(page)).toBe("alpha");

  await page.keyboard.type("x");
  await expect.poll(() => marked(page)).toBeNull();
  await page.keyboard.press("Backspace");
  await expect.poll(() => marked(page)).toBe("alpha");
});

test("a changed list keeps the option the user moved to", async ({ page }) => {
  await mountTypeahead(page, { options: named("docs", "frontend", "server") });
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => marked(page)).toBe("frontend");

  await update(page, { options: named("api", "docs", "frontend", "server") });
  await expect(option(page, "api")).toBeVisible();
  expect(await marked(page)).toBe("frontend");

  // Without that option, Enter does nothing and the arrows carry on from there.
  await update(page, { options: named("docs", "server") });
  await expect.poll(() => marked(page)).toBeNull();
  await page.keyboard.press("Enter");
  expect(await chosen(page)).toEqual([]);
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => marked(page)).toBe("server");
});

test("an option that arrives does not take the mark from the user's own text", async ({ page }) => {
  await mountTypeahead(page, { allowCustom: true, options: named("Blue") });
  await page.keyboard.type("am");
  await expect.poll(() => marked(page)).toBe('Use "am"');
  await update(page, { options: named("Amber", "Blue") });
  await expect(option(page, "Amber")).toBeVisible();
  await page.keyboard.press("Enter");
  expect(await chosen(page)).toEqual(["am"]);
});

test("opening marks the current choice and shows it, so Enter keeps it", async ({ page }) => {
  const zones = Array.from({ length: 60 }, (_, index) => `Zone ${index}`);
  await mountTypeahead(page, { options: named(...zones), value: "Zone 45" });
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => marked(page)).toBe("Zone 45");
  await expect(option(page, "Zone 45")).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Enter");
  expect(await chosen(page)).toEqual(["Zone 45"]);
});

test("Enter takes nothing in place of a current choice that left the list", async ({ page }) => {
  await mountTypeahead(page, { options: named("docs", "server"), value: "server" });
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => marked(page)).toBe("server");
  await update(page, { options: named("docs", "web") });
  await expect(option(page, "web")).toBeVisible();
  expect(await marked(page)).toBeNull();
  await page.keyboard.press("Enter");
  expect(await chosen(page)).toEqual([]);
});

test("Enter takes nothing when a remote refresh drops the current choice", async ({ page }) => {
  await mountTypeahead(page, { remote: true, options: named("docs", "server"), value: "server" });
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => marked(page)).toBe("server");
  await update(page, { options: named("docs", "web") });
  await expect(option(page, "web")).toBeVisible();
  expect(await marked(page)).toBeNull();
  await page.keyboard.press("Enter");
  expect(await chosen(page)).toEqual([]);
});

test("Enter never replaces a choice that the list does not show", async ({ page }) => {
  // The choice was never listed, then arrives from the app, and leaves again.
  await mountTypeahead(page, { remote: true, options: named("docs", "server") });
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => marked(page)).toBe("docs");
  await update(page, { value: "server" });
  await expect.poll(() => marked(page)).toBe("server");
  await update(page, { options: named("docs", "web") });
  await expect.poll(() => marked(page)).toBeNull();
  await page.keyboard.press("Enter");

  // Results replace the list before it was drawn.
  await page.keyboard.press("Escape");
  await update(page, { options: named("docs", "server"), loading: true });
  await page.keyboard.press("ArrowDown");
  await expect(field(page)).toBeFocused();
  await update(page, { options: named("docs", "web"), loading: false });
  await expect(option(page, "web")).toBeVisible();
  expect(await marked(page)).toBeNull();
  await page.keyboard.press("Enter");
  expect(await chosen(page)).toEqual([]);

  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  expect(await chosen(page)).toEqual(["docs"]);
});

test("a marked option that leaves and returns is in view again", async ({ page }) => {
  const zones = Array.from({ length: 60 }, (_, index) => `Zone ${index}`);
  await mountTypeahead(page, { allowClear: true, options: named(...zones), value: "Zone 45" });
  await page.keyboard.press("ArrowDown");
  await expect(option(page, "Zone 45")).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("ArrowDown");
  await update(page, { options: [] });
  await expect(page.getByRole("option")).toHaveCount(1);
  await update(page, { options: named(...zones) });
  await expect.poll(() => marked(page)).toBe("Zone 46");
  await expect(option(page, "Zone 46")).toBeInViewport({ ratio: 1 });
});

test("a search typed and cleared again still protects the current choice", async ({ page }) => {
  await mountTypeahead(page, { remote: true, options: named("docs", "server"), value: "server" });
  await page.keyboard.press("ArrowDown");
  await page.keyboard.type("w");
  await page.keyboard.press("Backspace");
  await expect.poll(() => marked(page)).toBe("server");
  await update(page, { options: named("docs", "web") });
  await expect(option(page, "web")).toBeVisible();
  expect(await marked(page)).toBeNull();
});

test("the marked option stays in view when the list changes", async ({ page }) => {
  const zones = Array.from({ length: 60 }, (_, index) => `Zone ${index}`);
  await mountTypeahead(page, { remote: true, options: named(...zones), value: "Zone 45" });
  await page.keyboard.press("ArrowDown");
  await expect(option(page, "Zone 45")).toBeInViewport({ ratio: 1 });
  await page.keyboard.type("city");
  const cities = zones.map((name) => name.replace("Zone", "City"));
  await update(page, { options: named(...cities) });
  await expect.poll(() => marked(page)).toBe("City 0");
  await expect(option(page, "City 0")).toBeInViewport({ ratio: 1 });

  await page.keyboard.press("ArrowDown");
  const more = Array.from({ length: 30 }, (_, index) => `Annex ${index}`);
  await update(page, { options: named(...more, ...cities) });
  await expect(option(page, "City 1")).toBeInViewport({ ratio: 1 });

  // The arrows carry on from where the option last was.
  await update(page, { options: named(...more, "City 0", "City 2") });
  await expect.poll(() => marked(page)).toBeNull();
  await page.keyboard.press("ArrowDown");
  expect(await marked(page)).toBe("City 2");
});

test("a refresh that moves nothing leaves the scroll position alone", async ({ page }) => {
  const names = Array.from({ length: 60 }, (_, index) => `Zone ${index}`);
  await mountTypeahead(page, { options: named(...names) });
  await page.keyboard.press("ArrowDown");
  await expect(option(page, "Zone 0")).toBeInViewport({ ratio: 1 });
  await option(page, "Zone 50").evaluate((row) => row.scrollIntoView());
  await update(page, { options: named(...names, "Zone 60") });
  await expect(option(page, "Zone 60")).toBeAttached();
  await expect(option(page, "Zone 50")).toBeInViewport();
});

test("a refresh does not scroll back to a row the pointer passed", async ({ page }) => {
  const names = Array.from({ length: 60 }, (_, index) => `Zone ${index}`);
  await mountTypeahead(page, { remote: true, options: named(...names), value: "elsewhere" });
  await page.keyboard.press("ArrowDown");
  await expect(option(page, "Zone 2")).toBeVisible();
  await option(page, "Zone 2").hover();
  await expect.poll(() => marked(page)).toBe("Zone 2");
  await option(page, "Zone 50").evaluate((row) => row.scrollIntoView());
  await update(page, { options: named(...names, "Zone 60") });
  await expect(option(page, "Zone 60")).toBeAttached();
  await expect(option(page, "Zone 50")).toBeInViewport();
});

test("a remote option named in full marks the collapsed group that holds it", async ({ page }) => {
  await mountTypeahead(page, {
    remote: true,
    options: [
      { name: "id-1", label: "Summer trip 2025" },
      {
        name: "past",
        label: "Past",
        expanded: false,
        children: [{ name: "id-2", label: "Summer trip" }],
      },
    ],
  });
  await page.keyboard.type("Summer trip");
  await expect.poll(() => marked(page)).toBe("Past");
});

// The app gives each group a name that the user never sees.
const fruit = {
  name: "produce",
  label: "Fruit",
  children: [
    { name: "apple", label: "Apple" },
    { name: "box", label: "produce" },
  ],
};

test("an option named in full is marked, also when a group's hidden name is the same", async ({
  page,
}) => {
  await mountTypeahead(page, { options: [fruit] });
  await page.keyboard.press("ArrowDown");
  await page.keyboard.type("produce");
  await expect.poll(() => marked(page)).toBe("produce");
  await page.keyboard.press("Enter");
  expect(await chosen(page)).toEqual(["box"]);
});

test("a group's hidden name can be chosen as a custom value", async ({ page }) => {
  await mountTypeahead(page, {
    allowCustom: true,
    options: [{ ...fruit, children: fruit.children.slice(0, 1) }],
  });
  await page.keyboard.press("ArrowDown");
  await page.keyboard.type("produce");
  await expect.poll(() => marked(page)).toBe('Use "produce"');
  await page.keyboard.press("Enter");
  expect(await chosen(page)).toEqual(["produce"]);

  // The closed button names what was chosen, not the group.
  await update(page, { value: "produce" });
  await expect(page.getByRole("button", { name: "Pick one: produce" })).toBeVisible();
});

test("with no match, the clear row is left without the mark", async ({ page }) => {
  await mountTypeahead(page, {
    options: named("docs"),
    allowClear: true,
    highlightFirstOption: true,
  });
  await page.keyboard.type("zzz");
  await expect(page.getByRole("option")).toHaveText(["None"]);
  expect(await marked(page)).toBeNull();
});

test("a current choice inside a collapsed group marks the group", async ({ page }) => {
  await mountTypeahead(page, {
    value: "berlin",
    options: [
      { name: "abidjan", label: "Abidjan" },
      {
        name: "europe",
        label: "Europe",
        expanded: false,
        children: [{ name: "berlin", label: "Berlin" }],
      },
    ],
  });
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => marked(page)).toBe("Europe");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("treeitem", { name: "Berlin" })).toBeVisible();
  expect(await marked(page)).toBe("Europe");
});

test("the arrow keys scroll the list, and a resting pointer does not take the mark", async ({
  page,
}) => {
  const names = Array.from({ length: 24 }, (_, index) => `Option ${index + 1}`);
  await mountTypeahead(page, { options: named(...names) });
  await page.keyboard.press("ArrowDown");
  await option(page, "Option 3").hover();
  await expect.poll(() => marked(page)).toBe("Option 3");

  for (let press = 0; press < 15; press += 1) await page.keyboard.press("ArrowDown");
  await expect(option(page, "Option 18")).toBeInViewport({ ratio: 1 });
  // Rows have moved under the pointer by now, which has not moved itself.
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );
  expect(await marked(page)).toBe("Option 18");
});

test("typing an option's whole label offers that option and no custom value", async ({ page }) => {
  await mountTypeahead(page, {
    allowCustom: true,
    options: [
      { name: "id-1", label: "Summer trip 2025" },
      { name: "id-2", label: "Summer trip" },
    ],
  });
  await page.keyboard.type("Summer trip");
  await expect(page.getByRole("option")).toHaveText(["Summer trip 2025", "Summer trip"]);
  await page.keyboard.press("Enter");
  expect(await chosen(page)).toEqual(["id-2"]);
});

test("switching to another window keeps the search open", async ({ page }) => {
  await mountTypeahead(page, { options: named("Option 1", "Option 2") });
  await page.keyboard.type("option 1");
  // Playwright keeps every page focused, so report the switch the way Chromium
  // does: the field stays the active element of a document without focus.
  await field(page).evaluate((input) => {
    document.hasFocus = () => false;
    input.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    document.hasFocus = () => true;
  });
  await page.keyboard.type("0");
  await expect(field(page)).toHaveValue("option 10");

  await field(page).evaluate((input) => (input as HTMLInputElement).blur());
  await expect(field(page)).toHaveCount(0);
});

for (const remote of [false, true]) {
  test(`Enter keeps the choice when a ${remote ? "remote" : "local"} search finds nothing`, async ({
    page,
  }) => {
    await mountTypeahead(page, {
      remote,
      allowClear: true,
      options: named("Alpha", "Beta"),
      value: "Beta",
    });
    await page.keyboard.press("ArrowDown");
    await page.keyboard.type("zzz");
    if (remote) await update(page, { options: [] });
    await expect(option(page, "Beta")).toBeHidden();
    await expect.poll(() => marked(page)).toBeNull();
    await page.keyboard.press("Enter");
    expect(await chosen(page)).toEqual([]);
    await expect(field(page)).toHaveValue("zzz");

    // The clear row is still there for a reader who moves to it.
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    expect(await chosen(page)).toEqual([""]);
  });
}

test("a letter typed with AltGr opens the list, and a shortcut is left to the app", async ({
  page,
}) => {
  await mountTypeahead(page, { options: named("Gdańsk", "Łódź") });
  // As Windows may report AltGr: Ctrl and Alt held together.
  const press = (modifierAltGraph: boolean) =>
    page.getByRole("button", { name: "Pick one" }).evaluate(
      (el, altGraph) =>
        el.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Ł",
            ctrlKey: true,
            altKey: true,
            modifierAltGraph: altGraph,
            bubbles: true,
            cancelable: true,
          }),
        ),
      modifierAltGraph,
    );
  expect(await press(false)).toBe(true);
  await expect(field(page)).toHaveCount(0);
  expect(await press(true)).toBe(false);
  await expect(field(page)).toHaveValue("Ł");
  await expect(option(page, "Łódź")).toBeVisible();
  await expect(option(page, "Gdańsk")).toHaveCount(0);
});

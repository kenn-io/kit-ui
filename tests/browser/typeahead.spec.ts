import { expect, test, type Page } from "@playwright/test";
import { gotoPage } from "./helpers.js";

// Typeahead acceptance (docs/components/typeahead.md): the ry18 extensions
// (clear row, custom values, meta search, veto/error, header snippet,
// loading row, forced placement) and the t662 grouped-option tree.

async function mountNestedRepositoryTypeahead(
  page: Page,
  overrides: { highlightFirstOption?: boolean } = {},
): Promise<void> {
  await gotoPage(page, "typeahead");
  await page.evaluate(async (overrides) => {
    const [{ mount }, { default: Typeahead }] = await Promise.all([
      import("/node_modules/.vite/deps/svelte.js"),
      import("/src/lib/components/Typeahead.svelte"),
    ]);
    const target = document.createElement("div");
    target.id = "nested-typeahead-fixture";
    document.body.append(target);
    mount(Typeahead, {
      target,
      props: {
        options: [
          {
            name: "github.com",
            label: "github.com",
            children: [
              {
                name: "github.com/kenn-io",
                label: "kenn-io",
                children: [
                  { name: "github.com/kenn-io/forge", label: "Forge" },
                  { name: "github.com/kenn-io/agentsview", label: "agentsview" },
                ],
              },
            ],
          },
        ],
        value: "",
        fallbackLabel: "All repositories",
        placeholder: "Filter nested repositories…",
        onselect: (value: string) => {
          target.dataset["value"] = value;
        },
        ...overrides,
      },
    });
  }, overrides);
}

// If the component's preferred desktop width becomes a hard minimum again,
// narrow sidebars force the whole page to scroll horizontally at high zoom.
test("shrinks to a narrow container without widening the document", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await gotoPage(page, "typeahead");
  const desktopWidth = await page.evaluate(async () => {
    const [{ mount }, { default: Typeahead }] = await Promise.all([
      import("/node_modules/.vite/deps/svelte.js"),
      import("/src/lib/components/Typeahead.svelte"),
    ]);
    document.body.replaceChildren();
    document.body.style.margin = "0";
    const target = document.createElement("div");
    target.id = "responsive-typeahead-fixture";
    target.style.width = "400px";
    document.body.append(target);
    const consumerStyles = document.createElement("style");
    consumerStyles.textContent = `
      :where(#responsive-typeahead-fixture, #responsive-typeahead-fixture *) {
        box-sizing: content-box;
      }
    `;
    document.head.append(consumerStyles);
    mount(Typeahead, {
      target,
      props: {
        options: [{ name: "reset-password", label: "Reset password" }],
        value: "reset-password",
        fallbackLabel: "Choose an option",
        placeholder: "Filter options…",
        onselect: () => undefined,
      },
    });
    return target.querySelector(".kit-typeahead")!.getBoundingClientRect().width;
  });

  expect(desktopWidth).toBe(300);

  const narrowLayout = await page.evaluate(() => {
    document.documentElement.style.zoom = "2";
    const target = document.querySelector<HTMLElement>("#responsive-typeahead-fixture")!;
    target.style.width = "148px";
    target.style.marginLeft = "212px";
    const typeahead = target.querySelector<HTMLElement>(".kit-typeahead")!;
    const trigger = target.querySelector<HTMLElement>(".kit-typeahead__trigger")!;
    return {
      containerWidth: target.getBoundingClientRect().width,
      layoutRight: target.getBoundingClientRect().right,
      typeaheadWidth: typeahead.getBoundingClientRect().width,
      triggerWidth: trigger.getBoundingClientRect().width,
      documentWidth: document.documentElement.scrollWidth,
    };
  });

  expect(narrowLayout.typeaheadWidth).toBeLessThanOrEqual(narrowLayout.containerWidth);
  expect(narrowLayout.triggerWidth).toBeLessThanOrEqual(narrowLayout.containerWidth);
  expect(narrowLayout.documentWidth).toBeLessThanOrEqual(narrowLayout.layoutRight);
});

test("typing on the focused trigger opens search and keeps every character", async ({ page }) => {
  await gotoPage(page, "typeahead");
  const trigger = page.getByRole("button", { name: "Filter repositories…" });
  await trigger.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(trigger).toBeFocused();
  await page.keyboard.type("Agents");

  const input = page.getByRole("combobox", { name: "Filter repositories…" });
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("Agents");
  await expect(page.getByRole("option", { name: "kenn-io/agentsview" })).toBeVisible();
  await expect(page.getByRole("option", { name: "kenn-io/forge" })).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(page.locator('[data-demo="repo-value"]')).toHaveText("kenn-io/agentsview");
  await expect(trigger).toBeFocused();
});

test("typing to open reports the initial query to remote consumers", async ({ page }) => {
  await gotoPage(page, "typeahead");
  const trigger = page.getByRole("button", { name: "Search remote options…" });
  await trigger.focus();
  await page.keyboard.type("z");
  await expect(page.getByRole("combobox", { name: "Search remote options…" })).toHaveValue("z");
  await expect(page.locator('[data-demo="remote-query"]')).toHaveText("z");
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(page.locator('[data-demo="remote-query"]')).toHaveText("(empty)");
});

test("typing one character can select a custom value alongside matching options", async ({
  page,
}) => {
  await gotoPage(page, "typeahead");
  await page.getByRole("button", { name: "owner: Anyone" }).focus();
  await page.keyboard.type("p");
  await expect(page.getByRole("option", { name: 'Use "p"' })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.locator('[data-demo="owner-value"]')).toHaveText("p");
});

for (const key of ["Enter", "Space", "ArrowDown", "ArrowUp"]) {
  test(`${key} opens the focused trigger with an empty search`, async ({ page }) => {
    await gotoPage(page, "typeahead");
    await page.getByRole("button", { name: "Filter repositories…" }).focus();
    await page.keyboard.press(key);
    const input = page.getByRole("combobox", { name: "Filter repositories…" });
    await expect(input).toBeFocused();
    await expect(input).toHaveValue("");
  });
}

test("shortcut chords leave the focused trigger closed", async ({ page }) => {
  await gotoPage(page, "typeahead");
  const trigger = page.getByRole("button", { name: "Filter repositories…" });
  await trigger.focus();
  for (const key of ["Control+a", "Meta+a", "Alt+a"]) {
    await page.keyboard.press(key);
    await expect(trigger).toBeFocused();
    await expect(page.getByRole("combobox", { name: "Filter repositories…" })).toHaveCount(0);
  }
});

test("filters, highlights matches, and selects", async ({ page }) => {
  await gotoPage(page, "typeahead");
  await page.getByRole("button", { name: "Filter repositories…" }).click();

  const input = page.getByRole("combobox", { name: "Filter repositories…" });
  await expect(input).toBeFocused();
  await input.fill("agents");
  await expect(page.locator(".kit-typeahead__match")).toHaveText("agents");
  await page.keyboard.press("Enter");
  await expect(page.locator('[data-demo="repo-value"]')).toHaveText("kenn-io/agentsview");
});

test("a right click leaves the list open, and a click with no press selects", async ({ page }) => {
  await gotoPage(page, "typeahead");
  await page.getByRole("button", { name: "Filter repositories…" }).click();
  const value = page.locator('[data-demo="repo-value"]');
  const before = await value.textContent();
  const option = page.getByRole("option", { name: /agentsview/ });

  await option.click({ button: "right" });
  await expect(page.getByRole("combobox", { name: "Filter repositories…" })).toBeFocused();
  await expect(option).toBeVisible();
  await expect(value).toHaveText(before!);

  // Assistive tools activate an element with a click and no mouse press.
  await option.evaluate((el) => (el as HTMLElement).click());
  await expect(value).toHaveText("kenn-io/agentsview");
  await expect(option).toHaveCount(0);
});

test("forwards consumer attributes to the search input", async ({ page }) => {
  await gotoPage(page, "typeahead");
  await page.getByRole("button", { name: "Filter repositories…" }).click();

  await expect(page.getByRole("combobox", { name: "Filter repositories…" })).toHaveAttribute(
    "spellcheck",
    "false",
  );
});

test("opts the search input out of password manager autofill", async ({ page }) => {
  await gotoPage(page, "typeahead");
  await page.getByRole("button", { name: "Search remote options…" }).click();

  const input = page.getByRole("combobox", { name: "Search remote options…" });
  await expect(input).toHaveAttribute("autocomplete", "off");
  await expect(input).toHaveAttribute("data-1p-ignore", "true");
  await expect(input).toHaveAttribute("data-bwignore", "true");
  await expect(input).toHaveAttribute("data-lpignore", "true");
  await expect(input).toHaveAttribute("data-form-type", "other");
});

test("remote mode reports queries without filtering caller-supplied options", async ({ page }) => {
  await gotoPage(page, "typeahead");
  await page.getByRole("button", { name: "Search remote options…" }).click();

  const input = page.getByRole("combobox", { name: "Search remote options…" });
  await expect(page.locator('[data-demo="remote-query"]')).toHaveText("(empty)");
  await input.fill("does not match the result");
  await expect(page.locator('[data-demo="remote-query"]')).toHaveText("does not match the result");
  await expect(page.getByRole("option", { name: "Server result" })).toBeVisible();

  await page.getByRole("option", { name: "Server result" }).click();
  await expect(page.locator('[data-demo="remote-value"]')).toHaveText("server-result");
  await expect(page.locator('[data-demo="remote-query"]')).toHaveText("(empty)");
  await expect(page.getByRole("button", { name: "Search remote options…" })).toContainText(
    "Server result",
  );
});

test("remote results move Enter past the clear row after an empty loading state", async ({
  page,
}) => {
  await gotoPage(page, "typeahead");
  await page.getByRole("button", { name: "Search remote options…" }).click();

  const input = page.getByRole("combobox", { name: "Search remote options…" });
  await input.fill("async");
  await expect(page.getByRole("option", { name: "New result" })).toBeVisible();
  await page.keyboard.press("Enter");

  await expect(page.locator('[data-demo="remote-value"]')).toHaveText("shared-result");
});

test("Enter keeps the choice when remote results without it arrive after opening", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-01-15T08:00:00Z") });
  await gotoPage(page, "typeahead");
  await page.clock.pauseAt(new Date("2026-01-15T09:00:00Z"));
  const trigger = page.getByRole("button", { name: "Search remote options…" });
  await trigger.click();
  await page.getByRole("combobox", { name: "Search remote options…" }).fill("async-open");
  await page.keyboard.press("Escape");

  // A duplicate close can start the response timer before the picker reopens.
  await expect(trigger).toBeFocused();
  await page.clock.runFor(200);
  await trigger.click();
  await page.clock.runFor(100);
  await expect(page.getByRole("option", { name: "New result" })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.locator('[data-demo="remote-value"]')).toHaveText("server-result");

  // The first two rows are the clear row and the new result.
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.locator('[data-demo="remote-value"]')).toHaveText("shared-result");
});

test("remote mode retains a controlled preselection when opening clears its options", async ({
  page,
}) => {
  await gotoPage(page, "typeahead");
  const trigger = page.getByRole("button", { name: "Search remote options…" });
  await expect(trigger).toContainText("Server result");

  await trigger.click();
  await expect(page.locator('[data-demo="remote-query"]')).toHaveText("(empty)");
  await page.keyboard.press("Escape");

  await expect(trigger).toContainText("Server result");
});

test("remote mode refreshes the selected label from an intermediate result set", async ({
  page,
}) => {
  await gotoPage(page, "typeahead");
  const trigger = page.getByRole("button", { name: "Search remote options…" });
  await trigger.click();
  const input = page.getByRole("combobox", { name: "Search remote options…" });

  await input.fill("updated");
  await expect(page.getByRole("option", { name: "Updated server result" })).toBeVisible();
  await input.fill("other");
  await expect(page.getByRole("option", { name: "Other result" })).toBeVisible();
  await page.keyboard.press("Escape");

  await expect(trigger).toContainText("Updated server result");
});

test("remote mode retains the label when async selection succeeds after closing", async ({
  page,
}) => {
  await gotoPage(page, "typeahead");
  const trigger = page.getByRole("button", { name: "Search remote options…" });
  await trigger.click();
  await page.getByRole("combobox", { name: "Search remote options…" }).fill("slow");

  await page.getByRole("option", { name: "Slow result" }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator('[data-demo="remote-value"]')).toHaveText("slow-result");

  await expect(trigger).toContainText("Slow result");
});

test("an older async selection cannot replace a newer label for the same option", async ({
  page,
}) => {
  // Keep the older selection pending until the newer one has completed.
  await page.clock.install({ time: new Date("2026-01-15T08:00:00Z") });
  await gotoPage(page, "typeahead");
  await page.clock.pauseAt(new Date("2026-01-15T09:00:00Z"));
  const trigger = page.getByRole("button", { name: "Search remote options…" });
  await trigger.click();
  const input = page.getByRole("combobox", { name: "Search remote options…" });

  await input.fill("old");
  await page.getByRole("option", { name: "Old result" }).click();
  await input.fill("new");
  await page.getByRole("option", { name: "New result" }).click();
  await expect(page.locator('[data-demo="remote-value"]')).toHaveText("shared-result");
  await page.clock.runFor(300);

  await expect(trigger).toContainText("New result");
});

test("a pending selection does not close a new search", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-01-15T08:00:00Z") });
  await gotoPage(page, "typeahead");
  await page.clock.pauseAt(new Date("2026-01-15T09:00:00Z"));
  const trigger = page.getByRole("button", { name: "Search remote options…" });
  await trigger.click();
  const input = page.getByRole("combobox", { name: "Search remote options…" });

  await input.fill("old");
  await page.getByRole("option", { name: "Old result" }).click();
  await input.fill("new");
  await page.clock.runFor(300);

  await expect(input).toHaveValue("new");
  await page.getByRole("option", { name: "New result" }).click();
  await expect(trigger).toContainText("New result");
});

test("typing on a custom trigger keeps a new search open while a selection finishes", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-01-15T08:00:00Z") });
  await gotoPage(page, "typeahead");
  await page.evaluate(async () => {
    const [{ mount, createRawSnippet }, { default: Typeahead }] = await Promise.all([
      import("/node_modules/.vite/deps/svelte.js"),
      import("/src/lib/components/Typeahead.svelte"),
    ]);
    const target = document.createElement("div");
    document.body.append(target);
    mount(Typeahead, {
      target,
      props: {
        options: [
          { name: "old", label: "Old choice" },
          { name: "new", label: "New choice" },
        ],
        fallbackLabel: "Choose",
        placeholder: "Search choices",
        // Hold the selection until the test advances the browser clock.
        onselect: () => new Promise<void>((resolve) => setTimeout(resolve, 300)),
        trigger: createRawSnippet(
          (props: () => import("../../src/lib/components/typeahead.js").TypeaheadTriggerProps) => ({
            render: () => '<button type="button">Open choices</button>',
            setup: (element) => props().attachment(element as HTMLButtonElement),
          }),
        ),
      },
    });
  });
  await page.clock.pauseAt(new Date("2026-01-15T09:00:00Z"));
  const trigger = page.getByRole("button", { name: "Open choices" });
  await trigger.click();
  const input = page.getByRole("combobox", { name: "Search choices" });
  await input.fill("old");
  await page.getByRole("option", { name: "Old choice" }).click();
  await page.keyboard.press("Shift+Tab");
  await expect(trigger).toBeFocused();
  await page.keyboard.press("n");
  await page.clock.runFor(300);

  await expect(input).toHaveValue("n");
  await expect(page.getByRole("option", { name: "New choice" })).toBeVisible();
});

test("remote grouped results retain keyboard expansion while a query is present", async ({
  page,
}) => {
  await gotoPage(page, "typeahead");
  await page.getByRole("button", { name: "Search remote options…" }).click();

  const input = page.getByRole("combobox", { name: "Search remote options…" });
  await input.fill("group");
  const group = page.getByRole("treeitem", { name: "Server group" });
  await expect(group).toHaveAttribute("aria-expanded", "false");
  await group.hover();
  await page.keyboard.press("ArrowRight");

  await expect(group).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("treeitem", { name: "Server child" })).toBeVisible();
});

async function openOwnerPicker(page: Page) {
  await gotoPage(page, "typeahead");
  const trigger = page.getByRole("button", { name: /^owner:/ });
  await trigger.click();
  return { trigger, input: page.getByRole("combobox", { name: "Filter owners…" }) };
}

test("search matches words across the option label and meta in any order", async ({ page }) => {
  const { input } = await openOwnerPicker(page);
  await input.fill("open 42 marius");
  await expect(page.getByRole("option", { name: /^marius/ })).toBeVisible();
  await expect(page.getByRole("option", { name: /^sam/ })).toBeHidden();
});

test("clear row selects the empty value and meta text is searched", async ({ page }) => {
  const { trigger, input } = await openOwnerPicker(page);
  // Meta ("on leave") is searched; the matching row is dana's.
  await input.fill("leave");
  const options = page.locator(".kit-typeahead__option");
  // The clear row stays put above the single meta match and the custom row.
  await expect(options).toHaveCount(3);
  await expect(options.nth(0)).toHaveText("None");
  await expect(page.getByRole("option", { name: 'Use "leave"' })).toBeVisible();
  await page.getByRole("option", { name: /dana/ }).click();
  await expect(page.locator('[data-demo="owner-value"]')).toHaveText("dana");

  await trigger.click();
  await page.locator(".kit-typeahead__option", { hasText: "None" }).click();
  await expect(page.locator('[data-demo="owner-value"]')).toHaveText("(none)");
});

test("a custom value coexists with partial matches and Enter commits it", async ({ page }) => {
  await gotoPage(page, "typeahead");
  await page.getByRole("button", { name: /^owner:/ }).click();
  const input = page.getByRole("combobox", { name: "Filter owners…" });
  await input.fill("project-al");

  // The custom value is a highlighted row named by aria-activedescendant —
  // Enter commits exactly what a screen reader hears as active, never a
  // hidden fallback.
  const customRow = page.getByRole("option", { name: 'Use "project-al"' });
  await expect(customRow).toBeVisible();
  const activeId = await input.getAttribute("aria-activedescendant");
  await expect(page.locator(`[id="${activeId}"]`)).toContainText('Use "project-al"');
  await page.keyboard.press("Enter");
  await expect(page.locator('[data-demo="owner-value"]')).toHaveText("project-al");
});

test("Enter honors a deliberately highlighted clear row while filtering", async ({ page }) => {
  await gotoPage(page, "typeahead");
  await page.getByRole("button", { name: /^owner:/ }).click();
  const input = page.getByRole("combobox", { name: "Filter owners…" });
  await input.fill("dana");
  await page.keyboard.press("Enter");
  await expect(page.locator('[data-demo="owner-value"]')).toHaveText("dana");

  // ArrowUp from the first match onto the clear row: the active descendant
  // says "None", so Enter must clear — not select the match below it.
  await page.getByRole("button", { name: /^owner:/ }).click();
  await input.fill("dana");
  await page.keyboard.press("ArrowUp");
  const activeId = await input.getAttribute("aria-activedescendant");
  await expect(page.locator(`[id="${activeId}"]`)).toHaveText("None");
  await page.keyboard.press("Enter");
  await expect(page.locator('[data-demo="owner-value"]')).toHaveText("(none)");
});

test("multiple choices keep the list open and mark each chosen row", async ({ page }) => {
  await gotoPage(page, "typeahead");
  const trigger = page.getByRole("button", { name: "Filter labels…: bug" });
  await trigger.click();

  const input = page.getByRole("combobox", { name: "Filter labels…" });
  const list = page.getByRole("listbox", { name: "Filter labels…" });
  await expect(list).toHaveAttribute("aria-multiselectable", "true");
  const chosenRows = list.locator('[role="option"][aria-selected="true"]');
  const chosen = chosenRows.locator(".kit-typeahead__option-label");
  await expect(chosen).toHaveText(["bug"]);

  // Enter chooses the highlighted match; the list and the query stay.
  await input.fill("perf");
  await page.keyboard.press("Enter");
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("perf");
  await expect(page.locator('[data-demo="labels-value"]')).toHaveText("bug, performance");

  await input.fill("");
  await expect(chosen).toHaveText(["bug", "performance"]);
  await expect(list.locator(".kit-typeahead__check svg")).toHaveCount(2);

  // Choosing a chosen row removes it, by mouse too.
  await list.getByRole("option", { name: /^bug/ }).click();
  await expect(page.locator('[data-demo="labels-value"]')).toHaveText("performance");
  await expect(chosen).toHaveText(["performance"]);

  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Filter labels…: performance" })).toBeFocused();
});

test("the clear row chooses none in multiple mode", async ({ page }) => {
  await gotoPage(page, "typeahead");
  await page.getByRole("button", { name: "Filter labels…: bug" }).click();
  const list = page.getByRole("listbox", { name: "Filter labels…" });
  await list.getByRole("option", { name: /^docs/ }).click();
  await page.keyboard.press("Escape");

  const trigger = page.getByRole("button", { name: "Filter labels…: 2 selected" });
  await trigger.click();
  await list.getByRole("option", { name: "Any label" }).click();
  await expect(page.locator('[data-demo="labels-value"]')).toHaveText("(none)");
  await expect(list.getByRole("option", { name: "Any label" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
});

test("remote multiple choices keep the remaining label after its row is gone", async ({ page }) => {
  await gotoPage(page, "typeahead");
  await page.evaluate(async () => {
    const { mount } = await import("/node_modules/.vite/deps/svelte.js");
    const { default: Fixture } =
      await import("/tests/browser/fixtures/RemoteMultipleTypeahead.svelte");
    document.body.replaceChildren();
    mount(Fixture, { target: document.body });
  });
  await page.getByRole("button", { name: "Remote labels: 2 selected" }).click();
  await expect(page.getByRole("option", { name: "Alpha" })).toBeVisible();
  await page.getByRole("combobox", { name: "Remote labels" }).fill("be");
  await page.getByRole("option", { name: "Beta" }).click();
  await expect(page.locator('[data-fixture="remote-values"]')).toHaveText("alpha");
  await page.keyboard.press("Escape");

  // Alpha's row left the list when the query narrowed to Beta, and the
  // closed source lists nothing, yet the trigger still names it.
  await expect(page.getByRole("button", { name: "Remote labels: Alpha" })).toBeVisible();
});

test("a vetoed selection keeps the list open and shows the error row", async ({ page }) => {
  await gotoPage(page, "typeahead");
  await page.getByRole("button", { name: "Filter branches…" }).click();
  await page.locator(".kit-typeahead__option", { hasText: "locked/prod" }).click();

  await expect(page.locator(".kit-typeahead__status--error")).toHaveText("That branch is locked");
  await expect(page.getByRole("combobox", { name: "Filter branches…" })).toBeVisible();
  await expect(page.locator('[data-demo="branch-value"]')).toHaveText("main");

  // The error row is announced (role=alert) but does not stand in for the
  // options: they stay selectable so the user can retry, which is where the
  // caller clears the error.
  await expect(page.locator(".kit-typeahead__status--error")).toHaveAttribute("role", "alert");
  const release = page.locator(".kit-typeahead__option", { hasText: "release" });
  await expect(release).toBeVisible();
  await release.click();
  await expect(page.locator('[data-demo="branch-value"]')).toHaveText("release");
  await expect(page.locator(".kit-typeahead__status--error")).toHaveCount(0);
});

// The error sits outside the listbox, so it must share the options' scroll
// area: a long message on a short window would otherwise push the panel past
// its height cap and squeeze the options out of reach.
test("a long error scrolls with the options inside the panel's height", async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 360 });
  await gotoPage(page, "typeahead");
  await page.evaluate(async () => {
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
        options: Array.from({ length: 12 }, (_, i) => ({ name: `opt-${i}`, label: `Option ${i}` })),
        value: "",
        fallbackLabel: "None",
        placeholder: "Pick one…",
        error: "Could not save this choice. ".repeat(30),
        onselect: (value: string) => {
          target.dataset["value"] = value;
        },
      },
    });
  });
  await page.getByRole("button", { name: "Pick one…" }).click();

  const panel = page.locator(".kit-typeahead__panel");
  const panelBox = (await panel.boundingBox())!;
  expect(panelBox.height).toBeLessThanOrEqual(360 / 2 + 1);

  const last = page.getByRole("option", { name: "Option 11" });
  await last.scrollIntoViewIfNeeded();
  await last.click();
  await expect(page.locator("body > div")).toHaveAttribute("data-value", "opt-11");
});

test("tabbing out of a focusable header control dismisses the panel", async ({ page }) => {
  await gotoPage(page, "typeahead");
  await page.getByRole("button", { name: "Filter refs…" }).click();
  await expect(page.locator(".kit-typeahead__panel")).toBeVisible();

  // Focus the header tab (inside the panel) then tab away — focusout on the
  // container must close the panel even though blur was on the header button.
  await page.locator('[data-demo="ref-tabs"] button', { hasText: "Branches" }).focus();
  await expect(page.locator(".kit-typeahead__panel")).toBeVisible();
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
  await expect(page.locator(".kit-typeahead__panel")).toHaveCount(0);
});

test("Escape inside a header control closes the panel and refocuses the trigger", async ({
  page,
}) => {
  await gotoPage(page, "typeahead");
  await page.getByRole("button", { name: "Filter refs…" }).click();
  await expect(page.locator(".kit-typeahead__panel")).toBeVisible();

  // Escape must work from any focused descendant, not just the input, and
  // must hand focus back to the trigger instead of dropping it on <body>.
  await page.locator('[data-demo="ref-tabs"] button', { hasText: "Branches" }).focus();
  await page.keyboard.press("Escape");
  await expect(page.locator(".kit-typeahead__panel")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Filter refs…" })).toBeFocused();
});

test("popup semantics match flat and grouped option shapes", async ({ page }) => {
  await gotoPage(page, "typeahead");

  await page.getByRole("button", { name: "Filter repositories…" }).click();
  const flatInput = page.getByRole("combobox", { name: "Filter repositories…" });
  await expect(flatInput).toHaveAttribute("aria-haspopup", "listbox");
  const flatListId = await flatInput.getAttribute("aria-controls");
  await expect(page.locator(`[id="${flatListId}"]`)).toHaveAttribute("role", "listbox");
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Filter grouped repos…" }).click();
  const input = page.getByRole("combobox", { name: "Filter grouped repos…" });
  await expect(input).toHaveAttribute("aria-haspopup", "tree");
  const listId = await input.getAttribute("aria-controls");
  await expect(page.locator(`[id="${listId}"]`)).toHaveAttribute("role", "tree");

  const github = page.getByRole("treeitem", { name: "github.com" });
  await expect(github).toHaveAttribute("aria-level", "1");
  await expect(github).toHaveAttribute("aria-posinset", "1");
  await expect(github).toHaveAttribute("aria-setsize", "2");

  const gitlab = page.getByRole("treeitem", { name: "gitlab.com" });
  await expect(gitlab).toHaveAttribute("aria-posinset", "2");
  await expect(gitlab).toHaveAttribute("aria-setsize", "2");

  const forge = page.getByRole("treeitem", { name: "kenn-io/forge" });
  await expect(forge).toHaveAttribute("aria-level", "2");
  await expect(forge).toHaveAttribute("aria-posinset", "1");
  await expect(forge).toHaveAttribute("aria-setsize", "2");

  const agentsview = page.getByRole("treeitem", { name: "kenn-io/agentsview" });
  await expect(agentsview).toHaveAttribute("aria-level", "2");
  await expect(agentsview).toHaveAttribute("aria-posinset", "2");
  await expect(agentsview).toHaveAttribute("aria-setsize", "2");
});

test("grouped hierarchy preserves keyboard navigation", async ({ page }) => {
  await gotoPage(page, "typeahead");
  await page.getByRole("button", { name: "Filter grouped repos…" }).click();

  const input = page.getByRole("combobox", { name: "Filter grouped repos…" });
  const github = page.getByRole("treeitem", { name: "github.com" });
  await github.hover();
  await page.keyboard.press("ArrowLeft");
  await expect(github).toHaveAttribute("aria-expanded", "false");
  await page.keyboard.press("ArrowRight");
  await expect(github).toHaveAttribute("aria-expanded", "true");

  await page.keyboard.press("ArrowDown");
  const leafId = await input.getAttribute("aria-activedescendant");
  await expect(page.locator(`[id="${leafId}"]`)).toContainText("kenn-io/forge");
  await page.keyboard.press("ArrowLeft");
  const parentId = await input.getAttribute("aria-activedescendant");
  await expect(page.locator(`[id="${parentId}"]`)).toContainText("github.com");
});

test("collapsed groups expand and select by mouse", async ({ page }) => {
  await gotoPage(page, "typeahead");
  await page.getByRole("button", { name: "Filter grouped repos…" }).click();

  const gitlab = page.getByRole("treeitem", { name: "gitlab.com" });
  const mirror = page.getByRole("treeitem", { name: "kenn-io/mirror" });
  await expect(gitlab).toHaveAttribute("aria-expanded", "false");
  await expect(mirror).toHaveCount(0);

  await gitlab.click();
  await expect(gitlab).toHaveAttribute("aria-expanded", "true");
  await expect(mirror).toBeVisible();
  await mirror.click();
  await expect(page.locator('[data-demo="grouped-value"]')).toHaveText("gitlab.com/kenn-io/mirror");
});

// If nested labels drift from their group label, a short hierarchy reads like
// unrelated indentation levels instead of one section with selectable rows.
test("nested leaves align with their group label", async ({ page }) => {
  await gotoPage(page, "typeahead");
  await page.getByRole("button", { name: "Filter grouped repos…" }).click();

  const groupLabel = page
    .getByRole("treeitem", { name: "github.com" })
    .locator(".kit-typeahead__option-label");
  const leafLabel = page
    .getByRole("treeitem", { name: "kenn-io/forge" })
    .locator(".kit-typeahead__option-label");
  const groupBox = await groupLabel.boundingBox();
  const leafBox = await leafLabel.boundingBox();

  expect(groupBox).not.toBeNull();
  expect(leafBox).not.toBeNull();
  expect(Math.abs(groupBox!.x - leafBox!.x)).toBeLessThan(1);
});

test("filtering forces groups open and keeps matching subtrees", async ({ page }) => {
  await gotoPage(page, "typeahead");
  await page.getByRole("button", { name: "Filter grouped repos…" }).click();
  await page.getByRole("combobox", { name: "Filter grouped repos…" }).fill("mirror");

  const options = page.locator(".kit-typeahead__option");
  await expect(options).toHaveCount(2);
  await expect(options.nth(0)).toContainText("gitlab.com");
  await expect(options.nth(1)).toContainText("kenn-io/mirror");
});

test("nested repository groups expose deep levels and parent navigation", async ({ page }) => {
  await mountNestedRepositoryTypeahead(page);
  const fixture = page.locator("#nested-typeahead-fixture");
  await fixture.getByRole("button", { name: "Filter nested repositories…" }).click();
  const input = fixture.getByRole("combobox", { name: "Filter nested repositories…" });
  const organization = fixture.getByRole("treeitem", { name: "kenn-io" });
  const forge = fixture.getByRole("treeitem", { name: "Forge" });
  await expect(organization).toHaveAttribute("aria-level", "2");
  await expect(forge).toHaveAttribute("aria-level", "3");

  await organization.hover();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowLeft");
  const parentId = await input.getAttribute("aria-activedescendant");
  await expect(page.locator(`[id="${parentId}"]`)).toContainText("kenn-io");
});

test("filtering nested repository groups keeps ancestry and selects the leaf", async ({ page }) => {
  for (const highlightFirstOption of [false, true]) {
    await page.goto("about:blank");
    await mountNestedRepositoryTypeahead(page, { highlightFirstOption });
    const fixture = page.locator("#nested-typeahead-fixture");
    await fixture.getByRole("button", { name: "Filter nested repositories…" }).click();
    const input = fixture.getByRole("combobox", { name: "Filter nested repositories…" });
    if (highlightFirstOption) {
      await expect(fixture.getByRole("treeitem", { name: "Forge", exact: true })).toHaveClass(
        /highlighted/,
      );
    }
    await input.fill("a");
    const rows = fixture.locator(".kit-typeahead__option");
    await expect(rows).toHaveCount(3);
    if (!highlightFirstOption) {
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowDown");
    }
    await expect(fixture.getByRole("treeitem", { name: "agentsview", exact: true })).toHaveClass(
      /highlighted/,
    );
    await page.keyboard.press("Enter");
    await expect(fixture).toHaveAttribute("data-value", "github.com/kenn-io/agentsview");
  }
});

for (const { remote, expanded, query, selected } of [
  { remote: false, expanded: true, query: "", selected: "alpha" },
  { remote: true, expanded: true, query: "alpha", selected: "alpha" },
  { remote: true, expanded: false, query: "unmatched", selected: "unmatched" },
]) {
  test(`grouped ${remote ? "remote" : "local"} ${expanded ? "expanded" : "collapsed"} options arriving after opening start on the first choice`, async ({
    page,
  }) => {
    await gotoPage(page, "typeahead");
    const fixture = await page.evaluateHandle(async (remote) => {
      const [{ mountReactive }, { default: Typeahead }] = await Promise.all([
        import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
        import("/src/lib/components/Typeahead.svelte"),
      ]);
      document.body.replaceChildren();
      return mountReactive(Typeahead, document.body, {
        options: [],
        loading: true,
        remote,
        highlightFirstOption: true,
        allowCustom: true,
        allowClear: true,
        fallbackLabel: "Choose an option",
        placeholder: "Grouped choices",
        onselect: (name: string) => {
          document.body.dataset["value"] = name;
        },
      });
    }, remote);
    await page.getByRole("button", { name: "Grouped choices" }).click();
    const input = page.getByRole("combobox", { name: "Grouped choices" });
    await expect(page.getByText("Loading…", { exact: true })).toBeVisible();
    if (query) await input.fill(query);
    await fixture.evaluate(
      (component, expanded) =>
        component.update({
          options: [
            {
              name: "group",
              label: "Group",
              expanded,
              children: [{ name: "alpha", label: "Alpha" }],
            },
          ],
          loading: false,
        }),
      expanded,
    );
    await expect(
      page.getByRole("treeitem", { name: expanded ? "Alpha" : 'Use "unmatched"', exact: true }),
    ).toBeVisible();
    await input.press("Enter");
    await expect(page.locator("body")).toHaveAttribute("data-value", selected);
  });
}

test("the panel aligns with a wider anchor and follows its resize", async ({ page }) => {
  await gotoPage(page, "typeahead");
  await page.evaluate(async () => {
    const [{ mount }, { default: Typeahead }] = await Promise.all([
      import("/node_modules/.vite/deps/svelte.js"),
      import("/src/lib/components/Typeahead.svelte"),
    ]);
    document.body.replaceChildren();
    const anchor = document.createElement("div");
    anchor.id = "panel-anchor-fixture";
    anchor.style.cssText =
      "position: fixed; left: 40px; top: 40px; width: 480px; height: 80px; display: flex; justify-content: flex-end; align-items: flex-start;";
    document.body.append(anchor);
    mount(Typeahead, {
      target: anchor,
      props: {
        options: [{ name: "forge", label: "Forge" }],
        fallbackLabel: "All repositories",
        placeholder: "Filter anchored repositories…",
        panelAnchor: anchor,
        onselect: () => undefined,
      },
    });
  });
  const anchor = page.locator("#panel-anchor-fixture");
  const trigger = anchor.getByRole("button");
  const triggerBox = (await trigger.boundingBox())!;
  const anchorBox = (await anchor.boundingBox())!;
  expect(triggerBox.x).toBeGreaterThan(anchorBox.x);
  await trigger.click();
  const panel = page.locator(".kit-typeahead__panel");
  await expect(panel).toBeVisible();
  const panelBox = (await panel.boundingBox())!;
  expect(Math.abs(panelBox.x - anchorBox.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(panelBox.width - anchorBox.width)).toBeLessThanOrEqual(1);
  expect(panelBox.y).toBeCloseTo(triggerBox.y + triggerBox.height + 2, 0);
  await anchor.evaluate((element) => {
    element.style.width = "600px";
  });
  await expect.poll(async () => (await panel.boundingBox())!.width).toBeCloseTo(600, 0);
  expect(Math.abs((await panel.boundingBox())!.x - anchorBox.x)).toBeLessThanOrEqual(1);
});

test("header snippet drives the option source through the loading row", async ({ page }) => {
  await gotoPage(page, "typeahead");
  await page.getByRole("button", { name: "Filter refs…" }).click();

  // placement="top": the panel sits above the trigger.
  const input = page.getByRole("combobox", { name: "Filter refs…" });
  const panel = page.locator(".kit-typeahead__panel");
  const inputBox = (await input.boundingBox())!;
  const panelBox = (await panel.boundingBox())!;
  expect(panelBox.y + panelBox.height).toBeLessThanOrEqual(inputBox.y + 1);

  await expect(page.locator(".kit-typeahead__option", { hasText: "main" })).toBeVisible();
  await page.locator('[data-demo="ref-tabs"] button', { hasText: "Tags" }).click();
  await expect(page.locator(".kit-typeahead__status")).toHaveText("Loading…");
  const tag = page.locator(".kit-typeahead__option", { hasText: "v1.0.0" });
  await expect(tag).toBeVisible();
  await tag.click();
  await expect(page.locator('[data-demo="ref-value"]')).toHaveText("v1.0.0");
});

// A compact trigger over long labels (a time zone picker) asks for a wider
// list through --typeahead-panel-min-width. The list must open at that width
// and still sit inside the viewport when the trigger hugs the right edge.
test("a wider list stays inside the viewport beside the right edge", async ({ page }) => {
  await page.setViewportSize({ width: 600, height: 800 });
  await gotoPage(page, "typeahead");
  await page.evaluate(async () => {
    const [{ mount }, { default: Typeahead }] = await Promise.all([
      import("/node_modules/.vite/deps/svelte.js"),
      import("/src/lib/components/Typeahead.svelte"),
    ]);
    document.body.replaceChildren();
    document.body.style.margin = "0";
    const target = document.createElement("div");
    target.id = "wide-panel-fixture";
    target.style.cssText =
      "position: fixed; right: 8px; top: 40px; width: 120px; --typeahead-min-width: 0; --typeahead-panel-min-width: 18rem;";
    document.body.append(target);
    mount(Typeahead, {
      target,
      props: {
        options: [
          { name: "America/Argentina/Buenos_Aires", label: "America/Argentina/Buenos_Aires" },
          { name: "Europe/Berlin", label: "Europe/Berlin" },
        ],
        value: "Europe/Berlin",
        fallbackLabel: "Server time",
        placeholder: "Time zone",
        onselect: () => undefined,
      },
    });
  });

  const trigger = page.getByRole("button", { name: "Time zone: Europe/Berlin", exact: true });
  await expect(trigger).toBeVisible();
  await trigger.click();
  const panel = page.locator(".kit-typeahead__panel");
  await expect(panel).toBeVisible();
  const box = (await panel.boundingBox())!;
  const rootFontSize = await page.evaluate(() =>
    parseFloat(getComputedStyle(document.documentElement).fontSize),
  );
  expect(box.width).toBeGreaterThanOrEqual(18 * rootFontSize - 1);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(600);
  await expect(page.getByRole("option", { name: "America/Argentina/Buenos_Aires" })).toBeVisible();
});

// With nothing selected the trigger shows the fallback label, which names
// the effective state ("Server time" is what a schedule really uses), so the
// spoken name carries it too. Without a fallback there is nothing to add.
test("the closed trigger speaks the fallback label, or only the placeholder without one", async ({
  page,
}) => {
  await gotoPage(page, "typeahead");
  await page.evaluate(async () => {
    const [{ mount }, { default: Typeahead }] = await Promise.all([
      import("/node_modules/.vite/deps/svelte.js"),
      import("/src/lib/components/Typeahead.svelte"),
    ]);
    for (const [id, fallbackLabel] of [
      ["bare-trigger-fixture", ""],
      ["fallback-trigger-fixture", "Server time"],
    ] as const) {
      const target = document.createElement("div");
      target.id = id;
      document.body.append(target);
      mount(Typeahead, {
        target,
        props: {
          options: [{ name: "a", label: "Alpha" }],
          value: "",
          fallbackLabel,
          placeholder: id === "bare-trigger-fixture" ? "Pick one" : "Time zone",
          onselect: () => undefined,
        },
      });
    }
  });
  await expect(
    page.locator("#bare-trigger-fixture").getByRole("button", { name: "Pick one", exact: true }),
  ).toBeVisible();
  await expect(
    page
      .locator("#fallback-trigger-fixture")
      .getByRole("button", { name: "Time zone: Server time", exact: true }),
  ).toBeVisible();
});

test("optional icons follow options and the selected value through search", async ({ page }) => {
  await gotoPage(page, "typeahead");
  const picker = page.getByTestId("typeahead-icons");
  const trigger = picker.getByRole("button", { name: "Search agents: Claude" });
  await expect(trigger.locator(".kit-harness-icon--claude")).toBeVisible();
  const selectedLabelLeft = await trigger
    .locator(".kit-typeahead__value-text")
    .evaluate((el) => el.getBoundingClientRect().left);
  await trigger.click();
  const labelPositions = await picker
    .locator(".kit-typeahead__option-label")
    .evaluateAll((labels) => labels.map((el) => el.getBoundingClientRect().left));
  expect(labelPositions).toHaveLength(3);
  expect(new Set(labelPositions).size).toBe(1);
  const emptyOption = picker.getByRole("option", { name: "Custom", exact: true });
  await expect(emptyOption.locator("svg")).toHaveCount(0);
  await emptyOption.click();
  await expect(picker.getByRole("button", { name: "Search agents: Custom" })).toBeVisible();
  expect(
    await picker
      .locator(".kit-typeahead__value-text")
      .evaluate((el) => el.getBoundingClientRect().left),
  ).toBe(selectedLabelLeft);
  await picker.getByRole("button", { name: "Search agents: Custom" }).click();
  await expect(
    picker
      .getByRole("option", { name: "Claude", exact: true })
      .locator(".kit-harness-icon--claude"),
  ).toBeVisible();
  await picker.getByRole("combobox").fill("cod");
  await expect(picker.getByRole("option")).toHaveCount(1);
  await expect(
    picker.getByRole("option", { name: "Codex", exact: true }).locator(".kit-harness-icon--openai"),
  ).toBeVisible();
  await picker.getByRole("combobox").press("Enter");
  await expect(
    picker
      .getByRole("button", { name: "Search agents: Codex" })
      .locator(".kit-harness-icon--openai"),
  ).toBeVisible();
});

// The "Open from a button the app renders" demo hands the attachment to an IconButton.
test.describe("trigger button the app renders", () => {
  // The compact-trigger demo's built-in button shares this name.
  const appTrigger = (page: Page, name = "Time zone: Server time") =>
    page.locator(".kit-typeahead--custom-trigger").getByRole("button", { name, exact: true });

  test("opens the search in a popover beside the button and selects", async ({ page }) => {
    await gotoPage(page, "typeahead");
    const button = appTrigger(page);
    await expect(button).toHaveAttribute("aria-haspopup", "listbox");
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await button.click();

    await expect(button).toBeVisible();
    await expect(button).toHaveAttribute("aria-expanded", "true");
    const input = page.getByRole("combobox", { name: "Time zone" });
    await expect(input).toBeFocused();
    await expect(page.locator(".kit-typeahead__panel .kit-typeahead__input")).toHaveCount(1);
    await expect(button).toHaveAttribute(
      "aria-controls",
      (await input.getAttribute("aria-controls"))!,
    );

    await input.fill("tok");
    await page.keyboard.press("Enter");
    await expect(page.locator('[data-demo="icon-zone-value"]')).toHaveText("Asia/Tokyo");
    const chosen = appTrigger(page, "Time zone: Asia/Tokyo");
    await expect(chosen).toBeFocused();
    await expect(chosen).toHaveAttribute("aria-expanded", "false");
    await expect(chosen).not.toHaveAttribute("aria-controls");
    await expect(page.getByRole("listbox")).toHaveCount(0);
  });

  test("Escape closes the list and returns focus to the button", async ({ page }) => {
    await gotoPage(page, "typeahead");
    const button = appTrigger(page);
    await button.focus();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("combobox", { name: "Time zone" })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("listbox")).toHaveCount(0);
    await expect(button).toBeFocused();
    await expect(page.locator('[data-demo="icon-zone-value"]')).toHaveText("(server time)");
  });

  test("typing on the focused button opens search with that character", async ({ page }) => {
    await gotoPage(page, "typeahead");
    await appTrigger(page).focus();
    await page.keyboard.press("b");
    const input = page.getByRole("combobox", { name: "Time zone" });
    await expect(input).toHaveValue("b");
    await expect(page.getByRole("option", { name: /Europe\/Berlin/ })).toBeVisible();
  });

  test("clicking the button again closes the list", async ({ page }) => {
    await gotoPage(page, "typeahead");
    const button = appTrigger(page);
    await button.click();
    await expect(page.getByRole("listbox")).toBeVisible();
    await button.click();
    await expect(page.getByRole("listbox")).toHaveCount(0);
    await expect(button).toHaveAttribute("aria-expanded", "false");
  });

  test("the popover stays inside the window from a corner button", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 480 });
    await gotoPage(page, "typeahead");
    const button = appTrigger(page);
    await page.locator(".kit-typeahead--custom-trigger").evaluate((el) => {
      (el as HTMLElement).style.cssText = "position: fixed; right: 4px; bottom: 4px;";
    });
    await button.click();
    const panel = page.locator(".kit-typeahead__panel");
    await expect(panel).toBeVisible();
    const box = (await panel.boundingBox())!;
    const trigger = (await button.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(360);
    expect(box.y + box.height).toBeLessThanOrEqual(trigger.y);
  });

  test("the popover hangs off the button inside a scaled toolbar", async ({ page }) => {
    await gotoPage(page, "typeahead");
    await page.locator(".kit-typeahead--custom-trigger").evaluate((el) => {
      (el as HTMLElement).style.cssText =
        "position: fixed; left: 200px; top: 100px; transform: scale(0.8);";
    });
    const button = appTrigger(page);
    const trigger = (await button.boundingBox())!;
    await button.click();
    const panel = page.locator(".kit-typeahead__panel");
    await expect(panel).toBeVisible();
    const box = (await panel.boundingBox())!;
    expect(box.x).toBeCloseTo(trigger.x, 0);
    expect(box.y).toBeCloseTo(trigger.y + trigger.height + 4 * 0.8, 0);
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(button).toBeFocused();
  });

  test("Escape on the button after Shift+Tab closes only the list", async ({ page }) => {
    await gotoPage(page, "typeahead");
    const button = appTrigger(page);
    await button.click();
    await page.keyboard.press("Shift+Tab");
    await expect(button).toBeFocused();
    await expect(page.getByRole("listbox")).toBeVisible();
    // Stands in for an enclosing dialog that closes on Escape.
    await page.evaluate(() => {
      (window as Window & { escapes?: number }).escapes = 0;
      window.addEventListener("keydown", (event) => {
        if (event.key === "Escape") (window as Window & { escapes?: number }).escapes! += 1;
      });
    });
    await page.keyboard.press("Escape");
    await expect(page.getByRole("listbox")).toHaveCount(0);
    await expect(button).toBeFocused();
    expect(await page.evaluate(() => (window as Window & { escapes?: number }).escapes)).toBe(0);
  });

  test("a button marked aria-disabled does not open the list", async ({ page }) => {
    await gotoPage(page, "typeahead");
    const button = appTrigger(page);
    await button.evaluate((el) => el.setAttribute("aria-disabled", "true"));
    await button.click({ force: true });
    await button.focus();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("b");
    await expect(page.getByRole("listbox")).toHaveCount(0);
    await expect(button).toHaveAttribute("aria-expanded", "false");
  });

  test("a click closes the list in browsers that do not focus a pressed button", async ({
    page,
  }) => {
    await gotoPage(page, "typeahead");
    const button = appTrigger(page);
    await button.click();
    await expect(page.getByRole("listbox")).toBeVisible();
    // Safari and Firefox on macOS leave focus on nothing when a button is
    // pressed. Reproduce that default action unless the page prevented it.
    await page.evaluate(() => {
      window.addEventListener("mousedown", (event) => {
        if (event.defaultPrevented) return;
        event.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur();
      });
    });
    await button.click();
    await expect(page.getByRole("listbox")).toHaveCount(0);
    await expect(button).toBeFocused();
  });

  test("the list fits a narrow window inside a CSS-zoomed area", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 480 });
    await gotoPage(page, "typeahead");
    const picker = page.locator(".kit-typeahead--custom-trigger");
    await picker.evaluate((el) => {
      (el as HTMLElement).style.cssText = "position: fixed; left: 4px; top: 4px; zoom: 2;";
    });
    await appTrigger(page).click();
    const box = (await page.locator(".kit-typeahead__panel").boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(360);
  });

  test("a trigger wider than the window keeps the list on screen", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 480 });
    await gotoPage(page, "typeahead");
    const button = appTrigger(page);
    await page.locator(".kit-typeahead--custom-trigger").evaluate((el) => {
      (el as HTMLElement).style.cssText = "position: fixed; left: 0; top: 4px;";
    });
    await button.evaluate((el) => {
      el.style.width = "500px";
    });
    await button.click({ position: { x: 20, y: 10 } });
    const box = (await page.locator(".kit-typeahead__panel").boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(360);
  });
});

// The built-in trigger is as wide as its widest label in real text, and the
// list opens at the trigger's width. Each case mounts its own Typeaheads in a
// shrink-to-fit row with no width floor, so only the labels size them.
test.describe("width from the labels", () => {
  type Option = {
    name: string;
    label: string;
    displayLabel?: string;
    meta?: string;
    children?: Option[];
  };
  type Fixture = {
    labels: string[];
    options?: Option[];
    value?: string;
    fallbackLabel?: string;
    multiple?: boolean;
    values?: string[];
    allowCustom?: boolean;
    triggerPrefix?: string;
    allowClear?: boolean;
    clearLabel?: string;
    remote?: boolean;
    style?: string;
  };

  async function mountChips(page: Page, fixtures: Fixture[]): Promise<void> {
    await gotoPage(page, "typeahead");
    await page.evaluate(async (fixtures) => {
      const [{ mountReactive }, { default: Typeahead }] = await Promise.all([
        import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
        import("/src/lib/components/Typeahead.svelte"),
      ]);
      document.body.replaceChildren();
      const chips: unknown[] = [];
      Object.assign(window, { chips });
      fixtures.forEach((fixture, i) => {
        const target = document.createElement("div");
        target.id = `chip-${i}`;
        target.style.cssText = `position:absolute;left:40px;top:${40 + i * 60}px;display:flex;--typeahead-min-width:0;--typeahead-max-width:none;${fixture.style ?? ""}`;
        document.body.append(target);
        let values: string[] = fixture.values ?? [];
        const chip = mountReactive(Typeahead, target, {
          options: fixture.options ?? fixture.labels.map((label) => ({ name: label, label })),
          value: fixture.value ?? "",
          multiple: fixture.multiple ?? false,
          allowCustom: fixture.allowCustom ?? false,
          triggerPrefix: fixture.triggerPrefix,
          allowClear: fixture.allowClear ?? false,
          clearLabel: fixture.clearLabel,
          remote: fixture.remote ?? false,
          values,
          fallbackLabel: fixture.fallbackLabel ?? "Any",
          placeholder: `Chip ${i}`,
          onselect: (next: string) => {
            if (!fixture.multiple) return void chip.update({ value: next });
            values = values.includes(next) ? values.filter((v) => v !== next) : [...values, next];
            chip.update({ values });
          },
        });
        chips.push(chip);
      });
    }, fixtures);
  }

  // Changes a mounted chip's props, as its app would.
  const updateChip = (page: Page, i: number, props: Record<string, unknown>) =>
    page.evaluate(
      ({ i, props }) =>
        (window as unknown as { chips: { update: (next: object) => void }[] }).chips[i]!.update(
          props,
        ),
      { i, props },
    );

  const chipWidth = async (page: Page, i: number) =>
    (await page.locator(`#chip-${i} .kit-typeahead`).boundingBox())!.width;

  // The label cell is the widest label's text plus the --space-2 slack.
  async function expectCellFits(page: Page, i: number, widest: string): Promise<void> {
    const { cell, text, slack } = await page.evaluate(
      ({ i, widest }) => {
        const cell = document.querySelector(`#chip-${i} .kit-typeahead__value-text`)!;
        const probe = document.createElement("span");
        probe.textContent = widest;
        probe.style.cssText = "position:absolute;white-space:nowrap";
        cell.append(probe);
        const text = probe.getBoundingClientRect().width;
        probe.remove();
        const slack = parseFloat(
          getComputedStyle(document.documentElement).getPropertyValue("--space-2"),
        );
        return { cell: cell.getBoundingClientRect().width, text, slack };
      },
      { i, widest },
    );
    expect(cell).toBeCloseTo(text + slack, 0);
  }

  test("a chip is as wide as its widest label's real text", async ({ page }) => {
    // Four W's are wider than eight i's in any proportional font; a reserve
    // counted in characters gets this backwards.
    await mountChips(page, [
      { labels: ["WWWW"], fallbackLabel: "" },
      { labels: ["iiiiiiii"], fallbackLabel: "" },
    ]);
    expect(await chipWidth(page, 0)).toBeGreaterThan(await chipWidth(page, 1));

    await expectCellFits(page, 0, "WWWW");
  });

  const projects: Option[] = [
    { name: "a", label: "web", meta: "12" },
    { name: "b", label: "an-unusually-long-project-name", meta: "1,204" },
  ];

  // The widest open row's own width, with the row's padding and no stretch.
  const widestRowWidth = (page: Page) =>
    page.evaluate(() =>
      Math.max(
        ...[...document.querySelectorAll(".kit-typeahead__option")].map((row) => {
          const copy = row.cloneNode(true) as HTMLElement;
          copy.style.cssText = "position:absolute;width:max-content";
          row.parentElement!.append(copy);
          const width = copy.getBoundingClientRect().width;
          copy.remove();
          return width;
        }),
      ),
    );

  // Whether each closed chip's own text overflows its box: the label
  // ellipsizes or the shown row spills.
  const clippedText = (page: Page, i: number) =>
    page.evaluate((i) => {
      const chip = document.querySelector(`#chip-${i} .kit-typeahead`)!;
      const shown = chip.querySelector<HTMLElement>(".kit-typeahead__shown")!;
      const label = chip.querySelector<HTMLElement>(".kit-typeahead__value-label")!;
      return {
        label: label.scrollWidth > label.clientWidth,
        shown: shown.scrollWidth > shown.clientWidth,
        width: label.clientWidth,
      };
    }, i);

  const inputWidth = async (page: Page) =>
    (await page.locator(".kit-typeahead__input").boundingBox())!.width;
  const listWidth = async (page: Page) =>
    (await page.locator(".kit-typeahead__panel").boundingBox())!.width;

  // A filter chip's trigger text, and whether it wears the active style.
  const chipState = (page: Page, i: number) =>
    page.locator(`#chip-${i} .kit-typeahead__trigger`).evaluate((el) => {
      const probe = document.createElement("span");
      probe.style.color = "var(--accent-blue)";
      el.parentElement!.append(probe);
      const accent = getComputedStyle(probe).color;
      probe.remove();
      for (const animation of el.getAnimations()) animation.finish();
      const style = getComputedStyle(el);
      return {
        text: el.querySelector<HTMLElement>(".kit-typeahead__shown")!.textContent!.trim(),
        active: style.color === accent && style.borderTopColor === accent,
      };
    });

  async function addSibling(page: Page) {
    await page.evaluate(() => {
      const sibling = document.createElement("span");
      sibling.id = "sibling";
      sibling.textContent = "next";
      document.getElementById("chip-0")!.append(sibling);
    });
    return page.locator("#sibling");
  }

  test("a filter chip with nothing picked shows its label only", async ({ page }) => {
    await mountChips(page, [
      { labels: ["web"], triggerPrefix: "Project:", fallbackLabel: "All projects" },
      // An "All" option named "" is nothing picked too.
      {
        labels: [],
        options: [
          { name: "", label: "All projects" },
          { name: "web", label: "web" },
        ],
        triggerPrefix: "Project: ",
      },
      { labels: ["web"], triggerPrefix: "Project:", multiple: true },
    ]);
    for (const [i, fallback] of ["All projects", "Any", "Any"].entries()) {
      expect(await chipState(page, i)).toEqual({ text: "Project", active: false });
      await expect(page.locator(`#chip-${i} .kit-typeahead__trigger`)).toHaveAccessibleName(
        `Project: ${fallback}`,
      );
    }
  });

  test("a filter chip shows a value it cannot name as picked", async ({ page }) => {
    const value = "a-project-the-options-do-not-list";
    await mountChips(page, [
      // Restored from a URL before any remote results.
      { labels: [], remote: true, value, triggerPrefix: "Project:" },
      // Options still loading.
      { labels: [], value, triggerPrefix: "Project:" },
      // The pick is gone from the options.
      { labels: ["web"], multiple: true, values: [value], triggerPrefix: "Project:" },
    ]);
    for (const i of [0, 1, 2]) {
      expect(await chipState(page, i)).toEqual({ text: value, active: true });
      expect(await clippedText(page, i)).toMatchObject({ label: false, shown: false });
      await expect(page.locator(`#chip-${i} .kit-typeahead__trigger`)).toHaveAccessibleName(
        `Project: ${value}`,
      );
    }
  });

  test("a filter chip with several picks says which filter it is", async ({ page }) => {
    await mountChips(page, [
      { labels: [], options: shortRows, multiple: true, triggerPrefix: "Project:" },
    ]);
    const closed = await chipWidth(page, 0);
    await page.locator("#chip-0 .kit-typeahead__trigger").click();
    await page.getByRole("option", { name: "a", exact: true }).click();
    await page.getByRole("option", { name: "b", exact: true }).click();
    await page.keyboard.press("Escape");
    await expect(page.locator(".kit-typeahead__panel")).toBeHidden();
    expect(await chipState(page, 0)).toEqual({ text: "Project: 2", active: true });
    expect((await clippedText(page, 0)).label).toBe(false);
    expect(await chipWidth(page, 0)).toBe(closed);
  });

  test("changing the prefix of an open control switches its box", async ({ page }) => {
    await mountChips(page, [
      {
        labels: ["an-unusually-long-project-name-that-outgrows-the-chip"],
        triggerPrefix: "Project:",
        style: "--typeahead-max-width:100px",
      },
    ]);
    await page.locator("#chip-0 .kit-typeahead__trigger").click();
    await expect(page.locator(".kit-typeahead__panel")).toBeVisible();
    const wide = await inputWidth(page);
    expect(wide).toBeGreaterThan(200);

    await updateChip(page, 0, { triggerPrefix: "" });
    await expect.poll(() => inputWidth(page)).toBe(100);
    expect(await listWidth(page)).toBe(100);
    await expect(page.getByRole("combobox")).toHaveCSS("position", "absolute");

    await updateChip(page, 0, { triggerPrefix: "Project:" });
    await expect.poll(() => inputWidth(page)).toBe(wide);
    expect(await listWidth(page)).toBe(wide);
  });

  test("a remote filter chip keeps its width while a search loads", async ({ page }) => {
    const options = [{ name: "a", label: "an-unusually-long-server-project-name-with-a-tail" }];
    await mountChips(page, [{ labels: [], options, remote: true, triggerPrefix: "Project:" }]);
    await page.locator("#chip-0 .kit-typeahead__trigger").click();
    await expect(page.locator(".kit-typeahead__panel")).toBeVisible();
    const wide = await inputWidth(page);

    await updateChip(page, 0, { loading: true, options: [] });
    await expect(page.locator(".kit-typeahead__status")).toBeVisible();
    expect(await inputWidth(page)).toBe(wide);
    expect(await listWidth(page)).toBe(wide);

    await updateChip(page, 0, { loading: false, options: [{ name: "b", label: "b" }] });
    await expect.poll(() => inputWidth(page)).toBeLessThan(wide);
  });

  const manyProjects = (count: number, widest: string): Option[] => [
    { name: widest, label: widest, meta: "1,204" },
    ...Array.from({ length: count - 1 }, (_, i) => ({ name: `p${i}`, label: `p${i}`, meta: "1" })),
  ];

  for (const count of [2, 40]) {
    test(`a filter chip with ${count} options shows only the pick, whole, at one width`, async ({
      page,
    }) => {
      const widest = "an-unusually-long-project-name-with-wide-glyphs-WWWW";
      await mountChips(page, [
        { labels: [], options: manyProjects(count, widest), triggerPrefix: "Project:" },
      ]);
      const sibling = await addSibling(page);
      const beside = await sibling.boundingBox();
      const closed = await chipWidth(page, 0);
      for (const label of ["p0", widest]) {
        await page.locator("#chip-0 .kit-typeahead__trigger").click();
        await page.getByRole("option", { name: new RegExp(`^${label}`) }).click();
        await expect(page.locator(".kit-typeahead__panel")).toBeHidden();
        await expect(page.getByRole("button", { name: `Project: ${label}` })).toBeVisible();
        expect(await chipState(page, 0)).toEqual({ text: label, active: true });
        expect(await clippedText(page, 0)).toMatchObject({ label: false, shown: false });
        expect(await chipWidth(page, 0)).toBe(closed);
        expect(await sibling.boundingBox()).toEqual(beside);
      }
    });

    // The chip's maximum width leaves it narrower than the widest row.
    for (const cap of ["none", "140px"]) {
      test(`an open filter chip with ${count} options and a ${cap} cap draws one box over its spot`, async ({
        page,
      }) => {
        await mountChips(page, [
          {
            labels: [],
            options: manyProjects(count, "an-unusually-long-project-name"),
            triggerPrefix: "Project:",
            style: `--typeahead-max-width:${cap}`,
          },
        ]);
        const sibling = await addSibling(page);
        const beside = await sibling.boundingBox();
        const chip = (await page.locator("#chip-0 .kit-typeahead").boundingBox())!;

        await page.locator("#chip-0 .kit-typeahead__trigger").click();
        const panel = page.locator(".kit-typeahead__panel");
        await expect(panel).toBeVisible();
        const input = (await page.locator(".kit-typeahead__input").boundingBox())!;
        const list = (await panel.boundingBox())!;
        expect(input.x).toBeCloseTo(chip.x, 0);
        expect(input.y).toBeCloseTo(chip.y, 0);
        expect(list.x).toBeCloseTo(input.x, 0);
        expect(list.width).toBeCloseTo(input.width, 0);
        expect(input.width).toBeGreaterThanOrEqual(chip.width - 0.5);
        const row = await widestRowWidth(page);
        expect(list.width - 4).toBeGreaterThanOrEqual(row);
        // No empty band: the box is the chip's width or hugs the widest row.
        expect(list.width).toBeLessThan(Math.max(chip.width, row + 4) + 4);
        await expectRowsFit(page);
        expect(await sibling.boundingBox()).toEqual(beside);

        await page.keyboard.press("Escape");
        await expect(panel).toBeHidden();
        expect(await chipWidth(page, 0)).toBe(chip.width);
        expect(await sibling.boundingBox()).toEqual(beside);
      });
    }
  }

  test("an open filter chip beside the right edge stays inside the window", async ({ page }) => {
    await mountChips(page, [
      {
        labels: ["an-unusually-long-project-name-that-outgrows-the-chip"],
        triggerPrefix: "Project:",
        style: "left:auto;right:8px;width:120px;--typeahead-max-width:120px",
      },
    ]);
    await page.locator("#chip-0 .kit-typeahead__trigger").click();
    await expect(page.locator(".kit-typeahead__panel")).toBeVisible();
    const input = (await page.locator(".kit-typeahead__input").boundingBox())!;
    const list = (await page.locator(".kit-typeahead__panel").boundingBox())!;
    expect(input.width).toBeGreaterThan(120);
    expect(list.width).toBeCloseTo(input.width, 0);
    expect(list.x).toBeCloseTo(input.x, 0);
    expect(input.x + input.width).toBeLessThanOrEqual(1280 - 8 + 0.5);
    await expectRowsFit(page);
  });

  test("the open filter chip keeps its minimum width", async ({ page }) => {
    await mountChips(page, [
      {
        labels: [],
        options: [{ name: "a", label: "a" }],
        triggerPrefix: "Project:",
        style: "width:400px;--typeahead-min-width:180px",
      },
    ]);
    await page.locator("#chip-0 .kit-typeahead__trigger").click();
    await expect(page.locator(".kit-typeahead__panel")).toBeVisible();
    expect(await inputWidth(page)).toBe(180);
    expect(await listWidth(page)).toBe(180);
  });

  test("filtering a filter chip to a short row leaves no unused band", async ({ page }) => {
    await mountChips(page, [
      {
        labels: ["an-unusually-long-project-name-that-outgrows-the-chip", "web"],
        triggerPrefix: "Project:",
        style: "--typeahead-max-width:100px",
      },
    ]);
    await page.locator("#chip-0 .kit-typeahead__trigger").click();
    await expect(page.locator(".kit-typeahead__panel")).toBeVisible();
    const wide = await inputWidth(page);
    expect(wide).toBeGreaterThan(200);

    await page.getByRole("combobox").fill("web");
    await expect.poll(() => inputWidth(page)).toBe(100);
    expect(await listWidth(page)).toBe(100);

    await page.getByRole("combobox").fill("");
    await expect.poll(() => inputWidth(page)).toBe(wide);
    expect(await listWidth(page)).toBe(wide);
  });

  for (const triggerPrefix of ["Project:", undefined]) {
    const kind = triggerPrefix ? "filter chip" : "plain trigger";
    test(`an open ${kind} stays on its spot inside a transformed toolbar`, async ({ page }) => {
      await mountChips(page, [
        { labels: ["web", "docs"], triggerPrefix, style: "transform:translate(190px,30px)" },
      ]);
      const trigger = page.locator("#chip-0 .kit-typeahead__trigger");
      const chip = (await trigger.boundingBox())!;
      await trigger.click();
      const panel = page.locator(".kit-typeahead__panel");
      await expect(panel).toBeVisible();
      const input = (await page.locator(".kit-typeahead__input").boundingBox())!;
      const list = (await panel.boundingBox())!;
      expect(input.x).toBeCloseTo(chip.x, 0);
      expect(input.y).toBeCloseTo(chip.y, 0);
      expect(list.x).toBeCloseTo(chip.x, 0);
      expect(list.y).toBeCloseTo(chip.y + chip.height + 2, 0);
    });
  }

  for (const triggerPrefix of ["Project:", undefined]) {
    const kind = triggerPrefix ? "filter chip" : "plain trigger";
    test(`an open ${kind} covers its spot inside a scaled toolbar`, async ({ page }) => {
      const fixture = { labels: ["web", "docs"], triggerPrefix, style: "transform:scale(0.8)" };
      await mountChips(page, [
        fixture,
        { ...fixture, style: "left:240px;top:40px;transform:scale(0.8)" },
      ]);
      const neighbor = page.locator("#chip-0 .kit-typeahead");
      const beside = await neighbor.boundingBox();
      const trigger = page.locator("#chip-1 .kit-typeahead__trigger");
      const chip = (await trigger.boundingBox())!;
      await trigger.click();
      const panel = page.locator(".kit-typeahead__panel");
      await expect(panel).toBeVisible();
      const input = (await page.locator(".kit-typeahead__input").boundingBox())!;
      const list = (await panel.boundingBox())!;
      expect(input.x).toBeCloseTo(chip.x, 0);
      expect(input.y).toBeCloseTo(chip.y, 0);
      expect(input.height).toBeCloseTo(chip.height, 0);
      expect(list.x).toBeCloseTo(input.x, 0);
      expect(list.width).toBeCloseTo(input.width, 0);
      // The 2px gap scales with the toolbar.
      expect(list.y).toBeCloseTo(chip.y + chip.height + 2 * 0.8, 0);
      expect(await neighbor.boundingBox()).toEqual(beside);
      await page.getByRole("option", { name: "docs" }).click();
      await expect(panel).toBeHidden();
      await expect(trigger).toContainText("docs");
    });
  }

  test("a remote filter chip widens its box to results wider than the chip", async ({ page }) => {
    await mountChips(page, [
      {
        labels: ["an-unusually-long-server-project-name-with-a-long-tail", "web"],
        remote: true,
        allowClear: true,
        clearLabel: "All",
        triggerPrefix: "Project:",
      },
    ]);
    const closed = await chipWidth(page, 0);
    await page.locator("#chip-0 .kit-typeahead__trigger").click();
    await expect(page.locator(".kit-typeahead__panel")).toBeVisible();
    expect(await inputWidth(page)).toBeGreaterThan(closed);
    expect(await listWidth(page)).toBeCloseTo(await inputWidth(page), 0);
    await expectRowsFit(page);
    expect(await chipWidth(page, 0)).toBe(closed);
  });

  const shortRows: Option[] = [
    { name: "a", label: "a" },
    { name: "b", label: "b" },
  ];

  test("a chosen label fills the free space of a chip held open by its minimum width", async ({
    page,
  }) => {
    await mountChips(page, [
      {
        labels: [],
        options: [
          { name: "alpha", label: "alpha" },
          { name: "beta", label: "beta" },
        ],
        triggerPrefix: "Project:",
        fallbackLabel: "",
        style: "width:400px;--typeahead-min-width:180px",
      },
    ]);
    const closed = await chipWidth(page, 0);
    await page.locator("#chip-0 .kit-typeahead__trigger").click();
    await page.getByRole("option", { name: "alpha" }).click();
    await expect(page.locator(".kit-typeahead__panel")).toBeHidden();
    expect(await chipWidth(page, 0)).toBe(closed);
    expect((await clippedText(page, 0)).label).toBe(false);
    // The label's box spans the chip's free space, not just its own text.
    const free = await page.evaluate(() => {
      const chip = document.querySelector("#chip-0 .kit-typeahead")!;
      const label = chip.querySelector<HTMLElement>(".kit-typeahead__value-label")!;
      const trigger = chip.querySelector<HTMLElement>(".kit-typeahead__trigger")!;
      return trigger.getBoundingClientRect().right - label.getBoundingClientRect().right;
    });
    expect(free).toBeLessThan(40);
  });

  test("a list with no rows still shows its fallback", async ({ page }) => {
    await mountChips(page, [{ labels: [], fallbackLabel: "Nothing here" }]);
    const state = await clippedText(page, 0);
    expect(state.width).toBeGreaterThan(0);
    expect(state.label).toBe(false);
  });

  test("multiple mode keeps its summary readable with short options", async ({ page }) => {
    await mountChips(page, [{ labels: [], options: shortRows, multiple: true }]);
    const closed = await chipWidth(page, 0);
    await page.locator("#chip-0 .kit-typeahead__trigger").click();
    await page.getByRole("option", { name: "a" }).click();
    await page.getByRole("option", { name: "b" }).click();
    await page.keyboard.press("Escape");
    await expect(page.locator(".kit-typeahead__panel")).toBeHidden();
    await expect(page.locator("#chip-0 .kit-typeahead__value-label")).toHaveText("2 selected");
    expect((await clippedText(page, 0)).label).toBe(false);
    expect(await chipWidth(page, 0)).toBe(closed);
  });

  test("a custom value wider than the rows shows whole on its chip", async ({ page }) => {
    await mountChips(page, [
      {
        labels: [],
        options: shortRows,
        allowCustom: true,
        value: "a-custom-project-name-no-row-has",
        triggerPrefix: "Project: ",
      },
    ]);
    expect((await clippedText(page, 0)).label).toBe(false);
  });

  test("a trigger with no prefix shows a chosen label whole under a larger control font", async ({
    page,
  }) => {
    await mountChips(page, [
      {
        labels: [],
        options: [
          { name: "a", label: "a" },
          { name: "b", label: "a much longer chosen label" },
        ],
        fallbackLabel: "",
        style: "--typeahead-control-font-size:28px;",
      },
    ]);
    await page.locator("#chip-0 .kit-typeahead__trigger").click();
    await page.getByRole("option", { name: "a much longer chosen label" }).click();
    await expect(page.locator(".kit-typeahead__panel")).toBeHidden();
    expect((await clippedText(page, 0)).label).toBe(false);
  });

  test("an open multiple chip keeps the width of the custom value it opened with", async ({
    page,
  }) => {
    await mountChips(page, [
      {
        labels: [],
        options: shortRows,
        multiple: true,
        allowCustom: true,
        values: ["a-custom-project-name-no-row-has"],
        triggerPrefix: "Project: ",
      },
    ]);
    await page.locator("#chip-0 .kit-typeahead__trigger").click();
    await expect(page.locator(".kit-typeahead__panel")).toBeVisible();
    const open = await chipWidth(page, 0);
    await page.getByRole("option", { name: "a", exact: true }).click();
    expect(await chipWidth(page, 0)).toBe(open);
  });

  test("a chip keeps its width when chosen and while open, and its list matches it", async ({
    page,
  }) => {
    await mountChips(page, [{ labels: ["web", "api", "docs-site"], fallbackLabel: "All" }]);
    await expectCellFits(page, 0, "docs-site");
    const closed = await chipWidth(page, 0);
    await page.getByRole("button", { name: "Chip 0: All" }).click();
    const panel = page.locator(".kit-typeahead__panel");
    await expect(panel).toBeVisible();
    expect(await chipWidth(page, 0)).toBe(closed);
    expect((await panel.boundingBox())!.width).toBeCloseTo(closed, 0);
    await page.getByRole("option", { name: "docs-site", exact: true }).click();
    await expect(panel).toBeHidden();
    await expect(page.getByRole("button", { name: "Chip 0: docs-site" })).toBeVisible();
    expect(await chipWidth(page, 0)).toBe(closed);
  });

  test("a short wide label among many longer narrow ones sets the width", async ({ page }) => {
    // Six W's are wider than any of these labels, though each has more
    // characters, so picking sizers by character count drops it.
    const wide = "WWWWWW";
    const labels = Array.from({ length: 24 }, (_, i) => `ill-${"i".repeat(4 + (i % 4))}-${i}`);
    labels.splice(12, 0, wide);
    await mountChips(page, [{ labels, fallbackLabel: "" }]);
    await expectCellFits(page, 0, wide);
    const closed = await chipWidth(page, 0);
    await page.getByRole("button", { name: "Chip 0" }).click();
    await page.getByRole("option", { name: wide, exact: true }).click();
    await expect(page.locator(".kit-typeahead__panel")).toBeHidden();
    await expect(page.getByRole("button", { name: `Chip 0: ${wide}` })).toBeVisible();
    expect(await chipWidth(page, 0)).toBe(closed);
  });

  // A long list keeps at most its 32 widest trigger labels and 32 widest
  // rows as sizers, plus the fixed fallback, clear, and multiple-choice
  // labels.
  const sizerCount = (page: Page, i: number) =>
    page.locator(`#chip-${i} .kit-typeahead__sizer`).count();

  test("a very long list sizes from a few of its widest labels", async ({ page }) => {
    const widestLabel = "project-with-the-longest-name";
    const labels = Array.from({ length: 3000 }, (_, i) => `project-${i}`);
    labels.splice(1500, 0, widestLabel);
    await mountChips(page, [{ labels, fallbackLabel: "" }]);
    expect(await sizerCount(page, 0)).toBeLessThanOrEqual(128);
    await expectCellFits(page, 0, widestLabel);
  });

  test("a very long list keeps a short run of wide capitals that outgrows longer labels", async ({
    page,
  }) => {
    // Twelve narrow letters each, so every one has twice the characters of
    // the six W's and is still narrower.
    const wide = "WWWWWW";
    const labels = Array.from({ length: 3000 }, (_, i) =>
      i.toString(2).padStart(12, "0").replaceAll("0", "i").replaceAll("1", "l"),
    );
    labels.splice(2000, 0, wide);
    await mountChips(page, [{ labels, fallbackLabel: "" }]);
    expect(await sizerCount(page, 0)).toBeLessThanOrEqual(128);
    await expectCellFits(page, 0, wide);
  });

  test("a very long proportional list keeps a short label wider than every longer one", async ({
    page,
  }) => {
    // Each Q is wider than a digit, so seven of them outgrow every
    // eight-digit label, though they have fewer characters and no letter a
    // per-character estimate would count wide.
    const wide = "QQQQQQQ";
    const labels = Array.from({ length: 40 }, (_, i) => String(10_000_000 + i));
    labels.splice(20, 0, wide);
    await mountChips(page, [{ labels, fallbackLabel: "", style: "font-family:Arial" }]);
    await expectCellFits(page, 0, wide);
    const closed = await chipWidth(page, 0);
    await page.getByRole("button", { name: "Chip 0" }).click();
    await page.getByRole("combobox").fill("Q");
    await page.getByRole("option", { name: wide, exact: true }).click();
    await expect(page.locator(".kit-typeahead__panel")).toBeHidden();
    await expect(page.getByRole("button", { name: `Chip 0: ${wide}` })).toBeVisible();
    expect(await chipWidth(page, 0)).toBe(closed);
  });

  test("a very long monospace list keeps a long narrow label that outgrows wider-looking ones", async ({
    page,
  }) => {
    // In a monospace font every character is as wide as any other, so the
    // eighteen narrow letters outgrow each nine-character label, though
    // weighted per letter, every one of those looks wider.
    const narrow = "ill".repeat(6);
    const labels = Array.from({ length: 3000 }, (_, i) => `WWWWW${String(i).padStart(4, "0")}`);
    labels.splice(1000, 0, narrow);
    await mountChips(page, [{ labels, fallbackLabel: "", style: "font-family:monospace" }]);
    expect(await sizerCount(page, 0)).toBeLessThanOrEqual(128);
    await expectCellFits(page, 0, narrow);
    const closed = await chipWidth(page, 0);
    await page.getByRole("button", { name: "Chip 0" }).click();
    await page.getByRole("combobox").fill(narrow);
    await page.getByRole("option", { name: narrow, exact: true }).click();
    await expect(page.locator(".kit-typeahead__panel")).toBeHidden();
    await expect(page.getByRole("button", { name: `Chip 0: ${narrow}` })).toBeVisible();
    expect(await chipWidth(page, 0)).toBe(closed);
  });

  test("a very long list re-ranks its labels when the font family changes without a font load", async ({
    page,
  }) => {
    // In monospace the eight-digit labels are widest, so the six W's are
    // left out; in Arial the W's are widest. No font loads between the two.
    const wide = "WWWWWW";
    const labels = Array.from({ length: 3000 }, (_, i) => String(10_000_000 + i));
    labels.splice(1500, 0, wide);
    await mountChips(page, [{ labels, fallbackLabel: "", style: "font-family:monospace" }]);
    await page.evaluate(() => {
      document.getElementById("chip-0")!.style.fontFamily = "Arial";
    });
    await expect.poll(() => sizerCount(page, 0)).toBeLessThanOrEqual(128);
    await expect
      .poll(async () => {
        try {
          await expectCellFits(page, 0, wide);
          return true;
        } catch {
          return false;
        }
      })
      .toBe(true);
  });

  test("a multiple-choice list fits its widest row beside the check column", async ({ page }) => {
    const labels = ["web", "WWWWWWWWWW", "api"];
    await mountChips(page, [{ labels, fallbackLabel: "", multiple: true }]);
    await page.getByRole("button", { name: "Chip 0" }).click();
    for (const label of labels) {
      const option = page.getByRole("option", { name: label, exact: true });
      const fits = await option
        .locator(".kit-typeahead__option-label")
        .evaluate((el) => el.scrollWidth <= el.clientWidth);
      expect(fits, label).toBe(true);
    }
  });

  test("a row whose label or meta outgrows every trigger label fits the list", async ({ page }) => {
    // The trigger shows only "B" or "C", so measuring trigger text alone
    // opens a list too narrow for these rows. Each chip has one wide part,
    // so the meta chip fits only if the meta is measured.
    await mountChips(page, [
      {
        labels: [],
        options: [
          { name: "a", label: "web" },
          { name: "b", label: "WWWWWWWWWWWW", displayLabel: "B" },
        ],
        fallbackLabel: "",
      },
      {
        labels: [],
        options: [
          { name: "a", label: "web" },
          { name: "c", label: "api", displayLabel: "C", meta: "WWWWWWWWWW" },
        ],
        fallbackLabel: "",
      },
    ]);
    for (const i of [0, 1]) {
      await page.getByRole("button", { name: `Chip ${i}` }).click();
      await expectRowsFit(page);
      await page.keyboard.press("Escape");
      await expect(page.locator(".kit-typeahead__panel")).toBeHidden();
    }
  });

  async function expectRowsFit(page: Page): Promise<void> {
    const rows = page.locator(".kit-typeahead__option");
    await expect(rows.first()).toBeVisible();
    const fit = await rows.evaluateAll((els) =>
      els.flatMap((row) => {
        const rowBox = row.getBoundingClientRect();
        return [
          ...row.querySelectorAll(".kit-typeahead__option-label, .kit-typeahead__option-meta"),
        ].map((el) => ({
          text: el.textContent!.trim(),
          fits:
            el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= rowBox.right,
        }));
      }),
    );
    expect(fit.length).toBeGreaterThan(0);
    for (const part of fit) expect(part.fits, part.text).toBe(true);
  }

  test("reopening a chip whose custom label outgrows every option keeps its width", async ({
    page,
  }) => {
    await mountChips(page, [
      { labels: ["web", "api"], value: "a-much-longer-custom-value", allowCustom: true },
    ]);
    const closed = await chipWidth(page, 0);
    await page.getByRole("button", { name: "Chip 0: a-much-longer-custom-value" }).click();
    await expect(page.locator(".kit-typeahead__panel")).toBeVisible();
    expect(await chipWidth(page, 0)).toBe(closed);
    await page.keyboard.press("Escape");
    await expect(page.locator(".kit-typeahead__panel")).toBeHidden();
    expect(await chipWidth(page, 0)).toBe(closed);
  });

  test("the list fits its widest row when the control uses smaller type", async ({ page }) => {
    await mountChips(page, [
      {
        labels: ["web", "a-rather-long-project-name-here", "api"],
        fallbackLabel: "",
        style: "--typeahead-control-font-size:8px",
      },
    ]);
    await page.getByRole("button", { name: "Chip 0" }).click();
    await expectRowsFit(page);
  });

  test("group and nested rows fit their text beside the disclosure and indent", async ({
    page,
  }) => {
    // A group's chevron, and a leaf's indent two levels down, each add more
    // than the trigger's own padding and chevron leave spare. Each has its
    // own chip, so a wide group can't size the list for a broken indent.
    const wide = "W".repeat(24);
    await mountChips(page, [
      {
        labels: [],
        options: [{ name: "group", label: wide, children: [{ name: "a", label: "a" }] }],
        fallbackLabel: "",
      },
      {
        labels: [],
        options: [
          {
            name: "root",
            label: "root",
            children: [{ name: "b", label: "b", children: [{ name: "leaf", label: wide }] }],
          },
        ],
        fallbackLabel: "",
      },
    ]);
    for (const i of [0, 1]) {
      await page.getByRole("button", { name: `Chip ${i}` }).click();
      await expectRowsFit(page);
      await page.keyboard.press("Escape");
      await expect(page.locator(".kit-typeahead__panel")).toBeHidden();
    }
  });
});

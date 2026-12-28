import { expect, test, type Page } from "@playwright/test";
import { gotoPage } from "./helpers.js";

// Keys an input method owns while it composes text (docs/utilities.md,
// isComposingKey): Enter confirms a candidate, Escape cancels it, arrows
// move between candidates. Components that act on these keys must leave
// them alone, or confirming a Japanese word also picks the highlighted
// option. Chromium reports composition with isComposing; Safari ends it
// with a keydown whose isComposing is false but whose keyCode is 229.

const SIGNALS = ["isComposing", "keyCode229"] as const;
type Signal = (typeof SIGNALS)[number];

/** Dispatches a composing keydown on the focused element. Returns whether
 * something cancelled it and whether it reached the window. */
async function composeKey(
  page: Page,
  key: string,
  signal: Signal,
): Promise<{ prevented: boolean; reachedWindow: boolean }> {
  return page.evaluate(
    ({ key, signal }) => {
      const target = document.activeElement;
      if (!target) throw new Error("nothing has focus");
      let reachedWindow = false;
      const listen = (event: Event) => {
        if (event === dispatched) reachedWindow = true;
      };
      const dispatched = new KeyboardEvent("keydown", {
        key,
        bubbles: true,
        cancelable: true,
        composed: true,
        isComposing: signal === "isComposing",
      });
      if (signal === "keyCode229") Object.defineProperty(dispatched, "keyCode", { value: 229 });
      window.addEventListener("keydown", listen);
      target.dispatchEvent(dispatched);
      window.removeEventListener("keydown", listen);
      return { prevented: dispatched.defaultPrevented, reachedWindow };
    },
    { key, signal },
  );
}

for (const signal of SIGNALS) {
  test(`Typeahead leaves composing keys to the input method (${signal})`, async ({ page }) => {
    await gotoPage(page, "typeahead");
    await page.evaluate(async () => {
      const [{ mount }, { default: Typeahead }] = await Promise.all([
        import("/node_modules/.vite/deps/svelte.js"),
        import("/src/lib/components/Typeahead.svelte"),
      ]);
      const target = document.createElement("div");
      target.id = "ime-typeahead";
      document.body.append(target);
      mount(Typeahead, {
        target,
        props: {
          options: [
            { name: "alpha", label: "Alpha" },
            { name: "beta", label: "Beta" },
          ],
          value: "",
          fallbackLabel: "",
          placeholder: "IME options…",
          onselect: (value: string) => {
            target.dataset["value"] = value;
          },
        },
      });
    });
    const host = page.locator("#ime-typeahead");
    await host.locator(".kit-typeahead__trigger").click();
    const input = page.getByRole("combobox", { name: "IME options…" });
    await expect(input).toBeFocused();
    await page.keyboard.press("ArrowDown");
    const active = await input.getAttribute("aria-activedescendant");
    expect(active).toBeTruthy();
    await expect(page.locator(`[id="${active}"]`)).toContainText("Beta");

    for (const key of ["ArrowDown", "Enter", "Escape"]) {
      const result = await composeKey(page, key, signal);
      expect(result.prevented, key).toBe(false);
    }
    await expect(input).toHaveAttribute("aria-activedescendant", active!);
    await expect(page.getByRole("listbox")).toBeVisible();
    expect(await host.getAttribute("data-value")).toBeNull();
    // The input claimed Escape before; an enclosing Modal or popover must
    // not close in its place while the input method cancels.
    expect((await composeKey(page, "Escape", signal)).reachedWindow).toBe(false);

    await page.keyboard.press("Enter");
    await expect(host).toHaveAttribute("data-value", "beta");
  });

  test(`MentionTextarea leaves composing keys to the input method (${signal})`, async ({
    page,
  }) => {
    await gotoPage(page, "mention-textarea");
    const textarea = page.getByRole("textbox", { name: "Task description" });
    await textarea.pressSequentially("#");
    const menu = page.locator(".kit-mention__menu");
    const options = menu.locator(".kit-mention__option");
    await expect(options).toHaveCount(5);
    await expect(options.nth(0)).toHaveAttribute("aria-selected", "true");

    for (const key of ["ArrowDown", "ArrowUp", "Enter", "Tab", "Escape"]) {
      const result = await composeKey(page, key, signal);
      expect(result.prevented, key).toBe(false);
    }
    await expect(options.nth(0)).toHaveAttribute("aria-selected", "true");
    await expect(menu).toBeVisible();
    await expect(textarea).toHaveValue("#");

    await page.keyboard.press("Enter");
    await expect(menu).not.toBeVisible();
    await expect(textarea).not.toHaveValue("#");
  });

  test(`CommandPalette leaves composing keys to the input method (${signal})`, async ({ page }) => {
    await gotoPage(page, "command-palette");
    await page.evaluate(async () => {
      const { mountCommandPalette } =
        await import("/tests/browser/fixtures/mount-command-palette.svelte.ts");
      const fixture = mountCommandPalette({
        open: true,
        commands: [
          { id: "first", label: "First command" },
          { id: "second", label: "Second command" },
        ],
        onrun: (command) => (fixture.host.dataset["ran"] = command.id),
      });
    });
    const input = page.getByRole("combobox", { name: "Command palette" });
    await expect(input).toBeFocused();
    const active = await input.getAttribute("aria-activedescendant");
    expect(active).toBeTruthy();

    for (const key of ["ArrowDown", "Enter", "Escape"]) {
      const result = await composeKey(page, key, signal);
      expect(result.prevented, key).toBe(false);
    }
    await expect(input).toHaveAttribute("aria-activedescendant", active!);
    await expect(input).toBeVisible();
    const host = page.getByTestId("mounted-palette");
    expect(await host.getAttribute("data-ran")).toBeNull();
    expect((await composeKey(page, "Escape", signal)).reachedWindow).toBe(false);

    await page.keyboard.press("Enter");
    await expect(host).toHaveAttribute("data-ran", "first");
  });

  test(`FindBar leaves composing keys to the input method (${signal})`, async ({ page }) => {
    await gotoPage(page, "find-bar");
    await page.evaluate(async () => {
      const [{ mount }, { default: FindBar }] = await Promise.all([
        import("/node_modules/.vite/deps/svelte.js"),
        import("/src/lib/components/FindBar.svelte"),
      ]);
      const target = document.createElement("div");
      target.id = "ime-find-bar";
      document.body.append(target);
      const record = (call: string) => {
        target.dataset["calls"] = `${target.dataset["calls"] ?? ""}${call};`;
      };
      mount(FindBar, {
        target,
        props: {
          inputAriaLabel: "IME find",
          matchCount: 0,
          currentIndex: 0,
          autofocus: true,
          onnext: () => record("next"),
          onclose: () => record("close"),
        },
      });
    });
    const input = page.getByRole("textbox", { name: "IME find" });
    await expect(input).toBeFocused();
    const host = page.locator("#ime-find-bar");

    for (const key of ["Enter", "Escape"]) {
      const result = await composeKey(page, key, signal);
      expect(result.prevented, key).toBe(false);
    }
    expect(await host.getAttribute("data-calls")).toBeNull();
    expect((await composeKey(page, "Escape", signal)).reachedWindow).toBe(false);

    await page.keyboard.press("Enter");
    await expect(host).toHaveAttribute("data-calls", "next;");
  });

  test(`SearchInput keeps its text on a composing Escape (${signal})`, async ({ page }) => {
    await gotoPage(page, "text-input");
    await page.evaluate(async () => {
      const [{ mount }, { default: SearchInput }] = await Promise.all([
        import("/node_modules/.vite/deps/svelte.js"),
        import("/src/lib/components/SearchInput.svelte"),
      ]);
      const target = document.createElement("div");
      document.body.append(target);
      mount(SearchInput, { target, props: { value: "かな", ariaLabel: "IME search" } });
    });
    const input = page.getByRole("searchbox", { name: "IME search" });
    await input.focus();

    const result = await composeKey(page, "Escape", signal);
    expect(result.prevented).toBe(false);
    // The field claimed Escape before; a dialog around it stays open.
    expect(result.reachedWindow).toBe(false);
    await expect(input).toHaveValue("かな");

    await page.keyboard.press("Escape");
    await expect(input).toHaveValue("");
  });

  test(`NumberInput leaves composing keys to the input method (${signal})`, async ({ page }) => {
    await gotoPage(page, "number-input");
    await page.evaluate(async () => {
      const [{ mount }, { default: NumberInput }] = await Promise.all([
        import("/node_modules/.vite/deps/svelte.js"),
        import("/src/lib/components/NumberInput.svelte"),
      ]);
      const target = document.createElement("div");
      target.id = "ime-number";
      document.body.append(target);
      mount(NumberInput, {
        target,
        props: {
          value: 5,
          ariaLabel: "IME number",
          onchange: (value: number | null) => {
            target.dataset["changes"] = `${target.dataset["changes"] ?? ""}${value};`;
          },
        },
      });
    });
    const input = page.getByRole("spinbutton", { name: "IME number" });
    const host = page.locator("#ime-number");
    await input.focus();

    for (const key of ["ArrowUp", "ArrowDown"]) {
      const result = await composeKey(page, key, signal);
      expect(result.prevented, key).toBe(false);
    }
    await expect(input).toHaveValue("5");

    await input.fill("7");
    expect((await composeKey(page, "Enter", signal)).prevented).toBe(false);
    expect(await host.getAttribute("data-changes")).toBeNull();

    await page.keyboard.press("Enter");
    await expect(host).toHaveAttribute("data-changes", "7;");
    await page.keyboard.press("ArrowUp");
    await expect(input).toHaveValue("8");
  });
}

test("SearchInput keeps candidates local until accepted", async ({ page }) => {
  await gotoPage(page, "text-input");
  const result = await page.evaluate(async () => {
    const [{ mount, tick }, { default: SearchInput }] = await Promise.all([
      import("/node_modules/.vite/deps/svelte.js"),
      import("/src/lib/components/SearchInput.svelte"),
    ]);
    const target = document.createElement("div");
    document.body.append(target);
    const calls: string[] = [];
    let query = "";
    mount(SearchInput, {
      target,
      props: {
        get value() {
          return query;
        },
        set value(next: string) {
          query = next;
        },
        oninput: (next: string) => calls.push(next),
      },
    });
    await tick();
    const input = target.querySelector("input")!;
    input.focus();
    function edit(text: string, isComposing: boolean) {
      input.value = text;
      input.dispatchEvent(new InputEvent("input", { bubbles: true, isComposing }));
    }
    input.dispatchEvent(new CompositionEvent("compositionstart"));
    edit("に", true);
    await tick();
    const draft = { query, displayed: input.value, calls: [...calls] };
    edit("日", true);
    input.dispatchEvent(new CompositionEvent("compositionend"));
    edit("日", false);
    const accepted = { query, calls: [...calls] };
    input.dispatchEvent(new CompositionEvent("compositionstart"));
    edit("日ほ", true);
    input.value = "日";
    input.dispatchEvent(new CompositionEvent("compositionend"));
    edit("日", false);
    edit("日!", false);
    return { draft, accepted, query, calls };
  });
  expect(result).toEqual({
    draft: { query: "", displayed: "に", calls: [] },
    accepted: { query: "日", calls: ["日"] },
    query: "日!",
    calls: ["日", "日!"],
  });
});

test.describe("SearchInput in a form", () => {
  test.beforeEach(async ({ page }) => {
    await gotoPage(page, "text-input");
    await page.evaluate(async () => {
      const [{ mount }, { default: SearchForm }] = await Promise.all([
        import("/node_modules/.vite/deps/svelte.js"),
        import("/tests/browser/fixtures/SearchForm.svelte"),
      ]);
      const target = document.createElement("div");
      target.id = "search-form";
      document.body.append(target);
      mount(SearchForm, { target });
    });
  });

  test("an app update replaces the unfinished word", async ({ page }) => {
    const form = page.locator("#search-form");
    const input = form.locator("input");
    await input.press("End");
    const session = await page.context().newCDPSession(page);
    await session.send("Input.imeSetComposition", {
      text: "に",
      selectionStart: 1,
      selectionEnd: 1,
    });
    await expect(input).toHaveValue("aに");
    await form.getByText("Clear query").evaluate((button: HTMLButtonElement) => button.click());
    await session.send("Input.insertText", { text: "日" });
    await expect(input).toHaveValue("日");
    await expect(form.locator("output")).toHaveText("日:日");
  });

  test("typing after a reset during composition updates the query", async ({ page }) => {
    const form = page.locator("#search-form form");
    const input = form.locator("input");
    await input.press("End");
    await input.press("b");
    const session = await page.context().newCDPSession(page);
    await session.send("Input.imeSetComposition", {
      text: "に",
      selectionStart: 1,
      selectionEnd: 1,
    });
    await expect(input).toHaveValue("abに");
    await form.evaluate((node: HTMLFormElement) => node.reset());
    await input.pressSequentially("cd");
    await expect(input).toHaveValue("acd");
    await expect(form.locator("output")).toHaveText("acd:acd");
  });

  test("reset reports the default even without edits", async ({ page }) => {
    await page.locator("#search-form form").evaluate((form: HTMLFormElement) => form.reset());
    await expect(page.locator("#search-form output")).toHaveText("a:a");
  });
});

test("SearchInput swaps the key hint for the clear button while composing", async ({ page }) => {
  await gotoPage(page, "text-input");
  await page.evaluate(async () => {
    const [{ mount }, { default: SearchInput }] = await Promise.all([
      import("/node_modules/.vite/deps/svelte.js"),
      import("/src/lib/components/SearchInput.svelte"),
    ]);
    const target = document.createElement("div");
    target.id = "ime-hint";
    document.body.append(target);
    mount(SearchInput, { target, props: { keys: ["K"], ariaLabel: "IME hint" } });
  });
  const host = page.locator("#ime-hint");
  const input = host.getByRole("searchbox", { name: "IME hint" });
  await input.focus();
  const session = await page.context().newCDPSession(page);
  await session.send("Input.imeSetComposition", {
    text: "に",
    selectionStart: 1,
    selectionEnd: 1,
  });
  await expect(input).toHaveValue("に");
  await expect(host.getByRole("button", { name: "Clear search" })).toBeVisible();
  await expect(host.locator(".kit-kbd-badge")).toHaveCount(0);
});

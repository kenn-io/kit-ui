import { expect, test, type Page } from "@playwright/test";
import { gotoPage, resolvedStyle, useTheme } from "./helpers.js";

// An embedding host picks a named theme by defining
// globalThis.__KIT_UI_HOST_THEME__ before the app runs. The theme store
// applies it only while the app has no named theme of its own.

async function hostTheme(page: Page, name: string): Promise<void> {
  await page.addInitScript((value) => {
    (globalThis as { __KIT_UI_HOST_THEME__?: string }).__KIT_UI_HOST_THEME__ = value;
  }, name);
}

// The host's live value: a theme name, or a theme defined in kit-ui tokens.
type HostValue = string | null | { name: string; tokens: unknown };

async function hostChoice(page: Page, choice: HostValue): Promise<void> {
  await page.addInitScript((initial) => {
    const listeners = new Set<(value: unknown) => void>();
    Object.assign(globalThis, {
      __KIT_UI_HOST_THEME__: "quiet",
      __KIT_UI_HOST_THEME_CHOICE__: {
        subscribe(run: (value: unknown) => void) {
          listeners.add(run);
          run(initial);
          return () => listeners.delete(run);
        },
      },
      hostListeners: listeners,
    });
  }, choice);
}

async function setHostChoice(page: Page, value: HostValue): Promise<void> {
  await page.evaluate((next) => {
    const listeners = Reflect.get(globalThis, "hostListeners") as Set<(v: unknown) => void>;
    for (const run of listeners) run(next);
  }, value);
}

async function addStyle(page: Page, css: string): Promise<void> {
  await page.evaluate((text) => {
    const style = document.createElement("style");
    style.textContent = text;
    document.head.append(style);
  }, css);
}

const palette = (name: string) =>
  `:root[data-kit-theme="${name}"] { --kit-theme-name: ${name}; --bg-primary: rgb(1, 2, 3) }`;

const root = (page: Page) => page.locator("html");

test("a host theme change updates open Mermaid diagrams", async ({ page }) => {
  await hostChoice(page, "quiet");
  await gotoPage(page, "mermaid");
  const svg = page
    .locator("pre.mermaid.kit-mermaid-viewer .kit-mermaid-viewer__viewport svg")
    .first();
  await svg.waitFor({ timeout: 15_000 });
  await addStyle(
    page,
    ':root[data-kit-theme="special"] { --kit-theme-name: special; --mermaid-node-bg: #ff0000; }',
  );
  await setHostChoice(page, "special");
  await expect(root(page)).toHaveAttribute("data-kit-theme", "special");
  await expect(svg.locator("style")).toContainText("#ff0000");
});

test("head mutations recheck the host theme", async ({ page }) => {
  await hostChoice(page, "special");
  await gotoPage(page, "chip");
  await addStyle(
    page,
    ':root[data-kit-theme="special"]:has(head meta[name="palette-enabled"]) { --kit-theme-name: special; }',
  );
  await expect(root(page)).toHaveAttribute("data-kit-theme", "quiet");
  await page.evaluate(() => {
    const meta = document.createElement("meta");
    meta.name = "palette-enabled";
    document.head.append(meta);
  });
  await expect(root(page)).toHaveAttribute("data-kit-theme", "special");
});

test("title changes do not recheck the host theme", async ({ page }) => {
  await hostChoice(page, "missing");
  await gotoPage(page, "chip");
  const changes = await page.evaluate(async () => {
    let count = 0;
    const observer = new MutationObserver((records) => (count += records.length));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-kit-theme"],
    });
    document.title = "(1) Inbox";
    const text = document.querySelector("title")?.firstChild as Text;
    text.data = "(2) Inbox";
    await new Promise((resolve) => setTimeout(resolve));
    return count;
  });
  expect(changes).toBe(0);
});

test("the host choice applies when loaded and follows changes", async ({ page }) => {
  await hostChoice(page, "slate");
  await gotoPage(page, "chip");
  await expect(root(page)).toHaveAttribute("data-kit-theme", "slate");
  await page.getByRole("radio", { name: "Dark" }).click();
  await expect(root(page)).toHaveClass(/\bdark\b/);
  await expect(root(page)).toHaveAttribute("data-kit-theme", "slate");
  await setHostChoice(page, "manila");
  await expect(root(page)).toHaveAttribute("data-kit-theme", "manila");
});

test("every built-in theme is detected", async ({ page }) => {
  await hostChoice(page, null);
  await gotoPage(page, "chip");
  const names = await page.evaluate(async () => {
    const { KIT_THEMES } = await import("/src/lib/stores/theme.svelte.ts");
    return KIT_THEMES.map((theme) => theme.name);
  });
  for (const name of names) {
    await setHostChoice(page, name);
    await expect(root(page)).toHaveAttribute("data-kit-theme", name);
    expect(
      await root(page).evaluate((element) =>
        getComputedStyle(element).getPropertyValue("--kit-theme-name").trim(),
      ),
    ).toBe(name);
  }
});

test("a live host wins over the app's theme until cleanup", async ({ page }) => {
  await hostChoice(page, "slate");
  await page.addInitScript(() => localStorage.setItem("kit-ui-theme-name", "gallery"));
  await gotoPage(page, "chip");
  await expect(root(page)).toHaveAttribute("data-kit-theme", "slate");
  await setHostChoice(page, null);
  await expect(root(page)).toHaveAttribute("data-kit-theme", "quiet");
  expect(await page.evaluate(() => localStorage.getItem("kit-ui-theme-name"))).toBe("gallery");
  const listeners = await page.evaluate(async () => {
    const theme = await import("/src/lib/stores/theme.svelte.ts");
    theme.initTheme();
    const count = (Reflect.get(globalThis, "hostListeners") as Set<unknown>).size;
    theme.cleanupTheme();
    return [count, (Reflect.get(globalThis, "hostListeners") as Set<unknown>).size];
  });
  expect(listeners).toEqual([1, 0]);
  await expect(root(page)).toHaveAttribute("data-kit-theme", "gallery");
  expect(await page.evaluate(() => localStorage.getItem("kit-ui-theme-name"))).toBe("gallery");
});

test("stylesheet changes apply only active matching markers", async ({ page }) => {
  await page.route("https://themes.example/**", async (route) => {
    await route.fulfill({ contentType: "text/css", body: palette("remote") });
  });
  await hostChoice(page, "ocean");
  await gotoPage(page, "chip");
  await addStyle(page, `@supports (not-a-property: 1) { ${palette("ocean")} }`);
  await addStyle(page, `@media print { ${palette("ocean")} }`);
  await addStyle(page, ':root[data-kit-theme="ocean"] .card { color: red }');
  await expect(root(page)).toHaveAttribute("data-kit-theme", "quiet");
  await addStyle(
    page,
    `:root[data-kit-theme="unmarked"] { --bg-primary: rgb(4, 5, 6); --kit-theme-name: another }`,
  );
  await setHostChoice(page, "unmarked");
  await expect(root(page)).toHaveAttribute("data-kit-theme", "quiet");
  await addStyle(page, `:root { &[data-kit-theme="nested"] { --kit-theme-name: nested } }`);
  await setHostChoice(page, "nested");
  await expect(root(page)).toHaveAttribute("data-kit-theme", "nested");
  const changes = await page.evaluate(() => {
    const observer = new MutationObserver(() => {});
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-kit-theme"],
    });
    const listeners = Reflect.get(globalThis, "hostListeners") as Set<(v: string | null) => void>;
    for (const run of listeners) run("nested");
    const count = observer.takeRecords().length;
    observer.disconnect();
    return count;
  });
  expect(changes).toBe(0);

  await page.evaluate((css) => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    document.adoptedStyleSheets.push(sheet);
  }, palette("adopted"));
  await setHostChoice(page, "adopted");
  await expect(root(page)).toHaveAttribute("data-kit-theme", "adopted");
  await setHostChoice(page, "imported");
  await addStyle(page, `@import url("data:text/css,${encodeURIComponent(palette("imported"))}");`);
  await expect(root(page)).toHaveAttribute("data-kit-theme", "imported");
  await setHostChoice(page, "inline");
  await addStyle(page, palette("inline"));
  await expect(root(page)).toHaveAttribute("data-kit-theme", "inline");

  await setHostChoice(page, "remote");
  await page.evaluate(() => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://themes.example/theme.css";
    document.head.append(link);
  });
  await expect(root(page)).toHaveAttribute("data-kit-theme", "remote");

  await setHostChoice(page, "enabled");
  await page.evaluate(async (css) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.media = "print";
    link.href = `data:text/css,${encodeURIComponent(css)}`;
    await new Promise<void>((resolve) => {
      link.onload = () => resolve();
      document.head.append(link);
    });
  }, palette("enabled"));
  await page.locator('link[media="print"]').evaluate((link: HTMLLinkElement) => {
    link.media = "all";
  });
  await expect(root(page)).toHaveAttribute("data-kit-theme", "enabled");
});

test("a failing host subscription leaves the app's theme intact", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("kit-ui-theme", "dark");
    localStorage.setItem("kit-ui-theme-name", "gallery");
    Object.assign(globalThis, {
      __KIT_UI_HOST_THEME__: "quiet",
      __KIT_UI_HOST_THEME_CHOICE__: {
        subscribe() {
          throw new Error("unavailable");
        },
      },
    });
  });
  await gotoPage(page, "chip");
  await expect(root(page)).toHaveClass(/\bdark\b/);
  await expect(root(page)).toHaveAttribute("data-kit-theme", "gallery");
});

test("without a host theme the default pair stays unthemed", async ({ page }) => {
  await gotoPage(page, "chip");
  await expect(root(page)).not.toHaveAttribute("data-kit-theme");
});

test("the host theme applies and survives mode changes", async ({ page }) => {
  await hostTheme(page, "quiet");
  await gotoPage(page, "chip");
  await expect(root(page)).toHaveAttribute("data-kit-theme", "quiet");

  // Changing the mode reapplies the root classes; the host theme stays.
  await page.getByRole("radio", { name: "Dark" }).click();
  await expect(root(page)).toHaveClass(/\bdark\b/);
  await expect(root(page)).toHaveAttribute("data-kit-theme", "quiet");
  await page.getByRole("radio", { name: "Light" }).click();
  await expect(root(page)).not.toHaveClass(/\bdark\b/);
  await expect(root(page)).toHaveAttribute("data-kit-theme", "quiet");
});

test("the app's own theme wins over the host theme until it clears it", async ({ page }) => {
  await hostTheme(page, "quiet");
  await gotoPage(page, "chip");

  await page.evaluate(() => localStorage.setItem("kit-ui-theme-name", "gallery"));
  await page.reload();
  await expect(root(page)).toHaveAttribute("data-kit-theme", "gallery");

  await page.evaluate(() => localStorage.removeItem("kit-ui-theme-name"));
  await page.reload();
  await expect(root(page)).toHaveAttribute("data-kit-theme", "quiet");
});

test("a persisted unknown theme keeps the default dark chrome", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("kit-ui-theme", "dark");
    localStorage.setItem("kit-ui-theme-name", "retired-theme");
  });
  await page.goto("/?app-sidebar-frame=reports/overview");
  await page.locator(".frame__main").waitFor();

  await expect(root(page)).toHaveAttribute("data-kit-theme", "retired-theme");
  await expect(page.locator(".kit-app-sidebar")).toHaveCSS("background-color", "rgb(12, 13, 16)");
  await expect(page.getByRole("link", { name: "Reports", exact: true })).toHaveCSS(
    "background-color",
    "rgb(29, 31, 40)",
  );

  await page.goto("/#table");
  await page.locator(".content__heading").waitFor();
  await expect(root(page)).toHaveAttribute("data-kit-theme", "retired-theme");
  await expect(page.locator(".content__body .kit-th").first()).toHaveCSS(
    "background-color",
    "rgb(24, 26, 32)",
  );

  await useTheme(page, "control-room");
  await expect(root(page)).toHaveAttribute("data-kit-theme", "control-room");
  expect(await resolvedStyle(page, "background-color", "var(--bg-primary)")).toBe(
    "rgb(10, 15, 22)",
  );
  await expect(page.locator(".content__body .kit-th").first()).toHaveCSS(
    "background-color",
    await resolvedStyle(page, "background-color", "var(--bg-inset)"),
  );
});

test("a blank host theme is ignored", async ({ page }) => {
  await page.addInitScript(() => {
    (globalThis as { __KIT_UI_HOST_THEME__?: unknown }).__KIT_UI_HOST_THEME__ = "";
  });
  await gotoPage(page, "chip");
  await expect(root(page)).not.toHaveAttribute("data-kit-theme");
});

// A host theme kit-ui does not ship, defined in kit-ui's tokens.
const harbor = {
  name: "harbor",
  tokens: {
    light: { "--bg-primary": "#e9eef2", "--text-primary": "#17191c" },
    dark: { "--bg-primary": "#1a2128", "--text-primary": "#eef1f4" },
  },
};

const token = (page: Page, name: string) =>
  root(page).evaluate((element, property) => {
    return getComputedStyle(element).getPropertyValue(property).trim();
  }, name);

test("host-supplied kenn tokens apply when no same-name built-in exists", async ({ page }) => {
  await hostChoice(page, { ...harbor, name: "kenn" });
  await gotoPage(page, "chip");
  await expect(root(page)).toHaveAttribute("data-kit-theme", "kenn");
  await expect.poll(() => token(page, "--bg-primary")).toBe("#e9eef2");
  expect(await token(page, "--kit-theme-name")).toBe("");
  await page.getByRole("radio", { name: "Dark" }).click();
  await expect(root(page)).toHaveClass(/\bdark\b/);
  await expect.poll(() => token(page, "--bg-primary")).toBe("#1a2128");
  await setHostChoice(page, null);
  await expect(root(page)).toHaveAttribute("data-kit-theme", "quiet");
  expect(await token(page, "--bg-primary")).not.toBe("#1a2128");
});

test("the app's own theme of the same name wins over the host's tokens", async ({ page }) => {
  await hostChoice(page, { ...harbor, name: "slate" });
  await gotoPage(page, "chip");
  await expect(root(page)).toHaveAttribute("data-kit-theme", "slate");
  // themes.css ships Slate, so the page keeps Slate's own ground.
  expect(await token(page, "--bg-primary")).toBe("#e8eeee");
  expect(await page.evaluate(() => document.adoptedStyleSheets.length)).toBe(0);
});

test("an app theme that loads later replaces the host's tokens", async ({ page }) => {
  await hostChoice(page, harbor);
  await gotoPage(page, "chip");
  await expect.poll(() => token(page, "--bg-primary")).toBe("#e9eef2");
  await addStyle(page, palette("harbor"));
  await expect.poll(() => token(page, "--bg-primary")).toBe("rgb(1, 2, 3)");
  expect(await page.evaluate(() => document.adoptedStyleSheets.length)).toBe(0);
});

test("host tokens beat kit-ui's tokens and the app's kit.app layer, not unlayered rules", async ({
  page,
}) => {
  await hostChoice(page, harbor);
  await gotoPage(page, "chip");
  await addStyle(page, "@layer kit.app { :root { --bg-primary: rgb(9, 9, 9) } }");
  await expect.poll(() => token(page, "--bg-primary")).toBe("#e9eef2");
  await addStyle(page, ":root { --bg-primary: rgb(4, 5, 6) }");
  await expect.poll(() => token(page, "--bg-primary")).toBe("rgb(4, 5, 6)");
});

test("stored mode and high contrast of the wrong shape leave the defaults", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("kit-ui-theme", "sepia");
    localStorage.setItem("kit-ui-theme-high-contrast", "yes");
  });
  await gotoPage(page, "chip");
  await expect(root(page)).not.toHaveClass(/\bhigh-contrast\b/);
  expect(await page.evaluate(() => document.documentElement.classList.contains("dark"))).toBe(
    await page.evaluate(() => matchMedia("(prefers-color-scheme: dark)").matches),
  );
});

test("initTheme and setThemeMode run inside an effect without looping", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await gotoPage(page, "chip");
  await page.evaluate(async () => {
    const [{ mount }, { default: Fixture }] = await Promise.all([
      import("/node_modules/.vite/deps/svelte.js"),
      import("/tests/browser/fixtures/ThemeInitEffect.svelte"),
    ]);
    mount(Fixture, { target: document.body });
    await new Promise((settle) => setTimeout(settle, 100));
  });
  expect(errors).toEqual([]);
  await expect(root(page)).toHaveClass(/\bdark\b/);
  expect(await page.evaluate(() => localStorage.getItem("kit-ui-test-effect-theme"))).toBe("dark");
});

test("initTheme, setHighContrast, and setThemeName run inside an effect without looping", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await gotoPage(page, "chip");
  await page.evaluate(async () => {
    const [{ mount }, { default: Fixture }] = await Promise.all([
      import("/node_modules/.vite/deps/svelte.js"),
      import("/tests/browser/fixtures/ThemeInitEffectAppearance.svelte"),
    ]);
    mount(Fixture, { target: document.body });
    await new Promise((settle) => setTimeout(settle, 100));
  });
  expect(errors).toEqual([]);
  await expect(root(page)).toHaveClass(/\bdark\b/);
  await expect(root(page)).toHaveClass(/\bhigh-contrast\b/);
  await expect(root(page)).toHaveAttribute("data-kit-theme", "harbor");
  const saved = await page.evaluate(() => [
    localStorage.getItem("kit-ui-test-effect-appearance-name"),
    localStorage.getItem("kit-ui-test-effect-appearance-high-contrast"),
  ]);
  expect(saved).toEqual(["harbor", "true"]);

  // The effect doesn't rerun on later preference changes; they still apply.
  await page.evaluate(async () => {
    const { setThemeMode, setHighContrast } = await import("/src/lib/stores/theme.svelte.ts");
    setThemeMode("light");
    setHighContrast(false);
    await new Promise((settle) => setTimeout(settle, 100));
  });
  expect(errors).toEqual([]);
  await expect(root(page)).not.toHaveClass(/\bdark\b/);
  await expect(root(page)).not.toHaveClass(/\bhigh-contrast\b/);
  await expect(root(page)).toHaveAttribute("data-kit-theme", "harbor");
});

test("another tab's theme choices change this tab's appearance", async ({ page, context }) => {
  await page.addInitScript(() => localStorage.setItem("kit-ui-theme", "light"));
  await gotoPage(page, "chip");
  await expect(root(page)).not.toHaveClass(/\bdark\b/);
  const other = await context.newPage();
  await gotoPage(other, "chip");
  await other.evaluate(() => {
    localStorage.setItem("kit-ui-theme", "dark");
    localStorage.setItem("kit-ui-theme-high-contrast", "true");
    localStorage.setItem("kit-ui-theme-name", "harbor");
  });
  await expect(root(page)).toHaveClass(/\bdark\b/);
  await expect(root(page)).toHaveClass(/\bhigh-contrast\b/);
  await expect(root(page)).toHaveAttribute("data-kit-theme", "harbor");
  await other.evaluate(() => localStorage.clear());
  await expect(root(page)).not.toHaveClass(/\bhigh-contrast\b/);
  await expect(root(page)).not.toHaveAttribute("data-kit-theme", "harbor");
  await other.close();
});

test("another tab's changes leave the theme alone before initTheme and after cleanupTheme", async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem("kit-ui-theme", "light"));
  await gotoPage(page, "chip");
  await expect(root(page)).not.toHaveClass(/\bdark\b/);
  const change = (mode: string) =>
    page.evaluate((value) => {
      const event = new Event("storage");
      Object.assign(event, {
        key: "kit-ui-theme",
        newValue: value,
        storageArea: localStorage,
      });
      localStorage.setItem("kit-ui-theme", value);
      globalThis.dispatchEvent(event);
    }, mode);
  await page.evaluate(async () => (await import("/src/lib/stores/theme.svelte.ts")).cleanupTheme());
  await change("dark");
  await expect(root(page)).not.toHaveClass(/\bdark\b/);
  await page.evaluate(async () => (await import("/src/lib/stores/theme.svelte.ts")).initTheme());
  await expect(root(page)).toHaveClass(/\bdark\b/);
  await change("light");
  await expect(root(page)).not.toHaveClass(/\bdark\b/);
});

test("a per-tab theme stays in session storage and ignores other tabs", async ({ page }) => {
  await gotoPage(page, "chip");
  await page.evaluate(async () => {
    const { initTheme, setThemeMode, setHighContrast, setThemeName } =
      await import("/src/lib/stores/theme.svelte.ts");
    initTheme({ storageKey: "kit-ui-test-tab-theme", storage: "session" });
    setThemeMode("dark");
    setHighContrast(true);
    setThemeName("harbor");
  });
  const stored = (area: "localStorage" | "sessionStorage") =>
    page.evaluate(
      (name) =>
        ["", "-high-contrast", "-name"].map((suffix) =>
          window[name].getItem(`kit-ui-test-tab-theme${suffix}`),
        ),
      area,
    );
  expect(await stored("sessionStorage")).toEqual(["dark", "true", "harbor"]);
  expect(await stored("localStorage")).toEqual([null, null, null]);
  // Another tab writing the same keys to local storage changes nothing here.
  await page.evaluate(() => {
    const changes: [string, string][] = [
      ["", "light"],
      ["-high-contrast", "false"],
      ["-name", "other"],
    ];
    for (const [suffix, value] of changes) {
      const key = `kit-ui-test-tab-theme${suffix}`;
      localStorage.setItem(key, value);
      const event = new Event("storage");
      Object.assign(event, { key, newValue: value, storageArea: localStorage });
      globalThis.dispatchEvent(event);
    }
  });
  await expect(root(page)).toHaveClass(/\bdark\b/);
  await expect(root(page)).toHaveClass(/\bhigh-contrast\b/);
  await expect(root(page)).toHaveAttribute("data-kit-theme", "harbor");
});

test("high contrast beats the host's tokens", async ({ page }) => {
  await hostChoice(page, harbor);
  await page.addInitScript(() => localStorage.setItem("kit-ui-theme-high-contrast", "true"));
  await gotoPage(page, "chip");
  await expect(root(page)).toHaveClass(/\bhigh-contrast\b/);
  await expect(root(page)).toHaveAttribute("data-kit-theme", "harbor");
  expect(await token(page, "--bg-primary")).toBe("#e9eef2");
  expect(await token(page, "--text-primary")).toBe("#000000");
});

test("a host token value cannot add CSS rules or set standard properties", async ({ page }) => {
  await hostChoice(page, {
    name: "harbor",
    tokens: {
      light: { "--bg-primary": "red } body { display: none", display: "none" },
      dark: {},
    },
  });
  await gotoPage(page, "chip");
  await expect(root(page)).toHaveAttribute("data-kit-theme", "harbor");
  await expect(page.locator("body")).toBeVisible();
  const rules = await page.evaluate(() =>
    document.adoptedStyleSheets.flatMap((sheet) => Array.from(sheet.cssRules, (r) => r.cssText)),
  );
  expect(rules.join("\n")).not.toContain("display: none");
});

test("a host theme with an unsafe name is ignored", async ({ page }) => {
  await hostChoice(page, { ...harbor, name: 'harbor"] body' });
  await gotoPage(page, "chip");
  await expect(root(page)).toHaveAttribute("data-kit-theme", "quiet");
  expect(await page.evaluate(() => document.adoptedStyleSheets.length)).toBe(0);
});

test("a host theme marker token does not evict the host's own tokens", async ({ page }) => {
  await hostChoice(page, {
    name: "harbor",
    tokens: {
      light: { "--kit-theme-name": "harbor", ...harbor.tokens.light },
      dark: { "--kit-theme-name": "harbor", ...harbor.tokens.dark },
    },
  });
  await gotoPage(page, "chip");
  await expect(root(page)).toHaveAttribute("data-kit-theme", "harbor");
  expect(await token(page, "--bg-primary")).toBe("#e9eef2");
  expect(await token(page, "--kit-theme-name")).toBe("");
  expect(await page.evaluate(() => document.adoptedStyleSheets.length)).toBe(1);

  await page.getByRole("radio", { name: "Dark" }).click();
  await expect(root(page)).toHaveClass(/\bdark\b/);
  expect(await token(page, "--bg-primary")).toBe("#1a2128");
  expect(await page.evaluate(() => document.adoptedStyleSheets.length)).toBe(1);

  await page.getByRole("radio", { name: "Light" }).click();
  await expect(root(page)).not.toHaveClass(/\bdark\b/);
  expect(await token(page, "--bg-primary")).toBe("#e9eef2");
  expect(await page.evaluate(() => document.adoptedStyleSheets.length)).toBe(1);

  // An independent app stylesheet with the marker still takes over.
  await addStyle(page, palette("harbor"));
  await expect.poll(() => token(page, "--bg-primary")).toBe("rgb(1, 2, 3)");
  expect(await page.evaluate(() => document.adoptedStyleSheets.length)).toBe(0);
});

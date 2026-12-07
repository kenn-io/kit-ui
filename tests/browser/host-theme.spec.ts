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

async function hostChoice(page: Page, choice: string | null): Promise<void> {
  await page.addInitScript((initial) => {
    const listeners = new Set<(value: string | null) => void>();
    Object.assign(globalThis, {
      __KIT_UI_HOST_THEME__: "quiet",
      __KIT_UI_HOST_THEME_CHOICE__: {
        subscribe(run: (value: string | null) => void) {
          listeners.add(run);
          run(initial);
          return () => listeners.delete(run);
        },
      },
      hostListeners: listeners,
    });
  }, choice);
}

async function setHostChoice(page: Page, value: string | null): Promise<void> {
  await page.evaluate((next) => {
    const listeners = Reflect.get(globalThis, "hostListeners") as Set<(v: string | null) => void>;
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

test("the host choice applies when loaded and follows changes", async ({ page }) => {
  await hostChoice(page, "slate");
  await gotoPage(page, "chip");
  await expect(root(page)).toHaveAttribute("data-kit-theme", "slate");
  expect(await resolvedStyle(page, "background-color", "var(--bg-primary)")).toBe(
    "rgb(232, 238, 238)",
  );
  await page.getByRole("radio", { name: "Dark" }).click();
  await expect(root(page)).toHaveClass(/\bdark\b/);
  await expect(root(page)).toHaveAttribute("data-kit-theme", "slate");
  await setHostChoice(page, "manila");
  await expect(root(page)).toHaveAttribute("data-kit-theme", "manila");
  await setHostChoice(page, "stone");
  await expect(root(page)).toHaveAttribute("data-kit-theme", "quiet");
  await setHostChoice(page, null);
  await expect(root(page)).toHaveAttribute("data-kit-theme", "quiet");
});

test("every built-in theme is detected in both modes", async ({ page }) => {
  await hostChoice(page, null);
  await gotoPage(page, "chip");
  const names = await page.evaluate(async () => {
    const { KIT_THEMES } = await import("/src/lib/stores/theme.svelte.ts");
    return KIT_THEMES.map((theme) => theme.name);
  });
  for (const mode of ["Light", "Dark"]) {
    await page.getByRole("radio", { name: mode }).click();
    for (const name of names) {
      await setHostChoice(page, name);
      await expect(root(page)).toHaveAttribute("data-kit-theme", name);
    }
  }
});

test("a live host wins over the app's theme until cleanup", async ({ page }) => {
  await hostChoice(page, "slate");
  await page.addInitScript(() => localStorage.setItem("kit-ui-theme-name", "gallery"));
  await gotoPage(page, "chip");
  await expect(root(page)).toHaveAttribute("data-kit-theme", "slate");
  await setHostChoice(page, "stone");
  await expect(root(page)).toHaveAttribute("data-kit-theme", "quiet");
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

test("an empty live choice uses the fallback while preserving the saved theme", async ({
  page,
}) => {
  await hostChoice(page, null);
  await page.addInitScript(() => localStorage.setItem("kit-ui-theme-name", "gallery"));
  await gotoPage(page, "chip");
  await expect(root(page)).toHaveAttribute("data-kit-theme", "quiet");
  expect(await page.evaluate(() => localStorage.getItem("kit-ui-theme-name"))).toBe("gallery");
});

test("an unrelated head change does not rewrite the root theme", async ({ page }) => {
  await hostChoice(page, "slate");
  await gotoPage(page, "chip");
  const changes = await page.evaluate(async () => {
    const records: MutationRecord[] = [];
    const observer = new MutationObserver((mutations) => records.push(...mutations));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-kit-theme"],
    });
    document.title = "A new title";
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
    observer.disconnect();
    return records.length;
  });
  expect(changes).toBe(0);
});

test("only active matching markers count as loaded", async ({ page }) => {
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
  await setHostChoice(page, "adopted");
  await expect(root(page)).toHaveAttribute("data-kit-theme", "quiet");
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
});

test("a stylesheet that arrives later applies the current choice", async ({ page }) => {
  await page.route("https://themes.example/**", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 200));
    await route.fulfill({ contentType: "text/css", body: palette("remote") });
  });
  await hostChoice(page, "inline");
  await gotoPage(page, "chip");
  await expect(root(page)).toHaveAttribute("data-kit-theme", "quiet");
  await addStyle(page, palette("inline"));
  await expect(root(page)).toHaveAttribute("data-kit-theme", "inline");

  await setHostChoice(page, "remote");
  await page.evaluate(() => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://themes.example/theme.css";
    document.head.append(link);
  });
  await expect(root(page)).toHaveAttribute("data-kit-theme", "quiet");
  await expect(root(page)).toHaveAttribute("data-kit-theme", "remote");
});

test("enabling a loaded stylesheet applies the current choice", async ({ page }) => {
  await hostChoice(page, "remote");
  await gotoPage(page, "chip");
  await page.evaluate(async (css) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.media = "print";
    link.href = `data:text/css,${encodeURIComponent(css)}`;
    await new Promise<void>((resolve) => {
      link.onload = () => resolve();
      document.head.append(link);
    });
  }, palette("remote"));
  await expect(root(page)).toHaveAttribute("data-kit-theme", "quiet");
  await page.locator('link[media="print"]').evaluate((link: HTMLLinkElement) => {
    link.media = "all";
  });
  await expect(root(page)).toHaveAttribute("data-kit-theme", "remote");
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

import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { build } from "vite-plus";
import type { ThemeOptions } from "@kenn-io/kit-ui";
import { themeFirstPaint } from "@kenn-io/kit-ui/vite";

async function buildPage(options: ThemeOptions) {
  const result = await build({
    root: fileURLToPath(new URL("./fixtures/theme-first-paint", import.meta.url)),
    configFile: false,
    base: options.storage ? "./" : "/",
    logLevel: "error",
    plugins: [svelte(), themeFirstPaint(options)],
    define: { THEME_OPTIONS: JSON.stringify(options) },
    build: { write: false },
  });
  if (!("output" in result)) throw new Error("Expected a single page build");
  return new Map(result.output.map((file) => ["/" + file.fileName, file]));
}

const session = { storage: "session", storageKey: "custom" } as const;
const key = "kit-ui-theme";
test.describe.configure({ mode: "default" });
let localPage: Awaited<ReturnType<typeof buildPage>>;
test.beforeAll(async () => {
  localPage = await buildPage({});
});

const scenarios: {
  title: string;
  scheme: "light" | "dark";
  saved: Record<string, string>;
  host?: string;
  session?: boolean;
  blocked?: boolean;
}[] = [
  { title: "saved dark on a light computer", scheme: "light", saved: { [key]: "dark" } },
  { title: "no saved mode", scheme: "dark", saved: {} },
  { title: "saved light on a dark computer", scheme: "dark", saved: { [key]: "light" } },
  { title: "unknown mode", scheme: "dark", saved: { [key]: "unknown" } },
  { title: "host fallback without a saved name", scheme: "dark", saved: {}, host: "quiet" },
  {
    title: "saved name overrides the host fallback with high contrast",
    host: "quiet",
    scheme: "dark",
    saved: { [key + "-name"]: "slate", [key + "-high-contrast"]: "true" },
  },
  { title: "custom session key", scheme: "light", saved: { custom: "dark" }, session: true },
  { title: "blocked storage", scheme: "dark", saved: {}, blocked: true },
];

for (const scenario of scenarios) {
  test(scenario.title, async ({ page }) => {
    const files = scenario.session ? await buildPage(session) : localPage;
    await page.emulateMedia({ colorScheme: scenario.scheme });
    await page.addInitScript((scenario) => {
      if (scenario.host) Object.assign(globalThis, { __KIT_UI_HOST_THEME__: scenario.host });
      if (scenario.blocked) {
        Object.defineProperty(window, "localStorage", {
          get() {
            throw new Error("Blocked");
          },
        });
      } else {
        const storage = scenario.session ? sessionStorage : localStorage;
        for (const [key, value] of Object.entries(scenario.saved)) storage.setItem(key, value);
      }
    }, scenario);

    let release!: () => void;
    const entry = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/*", async (route) => {
      const path = new URL(route.request().url()).pathname;
      const file = files.get(path === "/app/page" ? "/index.html" : path);
      if (!file) return route.abort();
      if (file.type === "chunk") await entry;
      await route.fulfill({
        body: file.type === "chunk" ? file.code : Buffer.from(file.source),
        contentType: path.endsWith(".js")
          ? "text/javascript"
          : path.endsWith(".css")
            ? "text/css"
            : "text/html",
        headers: { "Content-Security-Policy": "script-src 'self'; style-src 'self'" },
      });
    });

    const theme = () =>
      page.evaluate(() => {
        const root = document.documentElement;
        return [root.className, root.getAttribute("data-kit-theme")];
      });
    await page.goto("/app/page", { waitUntil: "commit" });
    const body = page.locator("body");
    await expect(body).toHaveText("Loading");
    const before = await theme();
    const background = await body.evaluate((body) => getComputedStyle(body).backgroundColor);
    release();
    await expect(body).toHaveText("Ready");
    expect(before).toEqual(await theme());
    if (scenario.scheme === "light") expect(background).toBe("rgb(12, 13, 16)");
  });
}

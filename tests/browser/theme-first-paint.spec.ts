import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { build } from "vite-plus";
import type { ThemeOptions } from "@kenn-io/kit-ui";
import { themeFirstPaint } from "@kenn-io/kit-ui/vite";

async function buildPage(options: ThemeOptions, base = "/") {
  const result = await build({
    root: fileURLToPath(new URL("./fixtures/theme-first-paint", import.meta.url)),
    configFile: false,
    base,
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

const scenarios: {
  title: string;
  scheme: "light" | "dark";
  saved: Record<string, string>;
  host?: string;
  liveHost?: boolean;
  session?: boolean;
  base?: string;
  blocked?: boolean;
}[] = [
  { title: "saved dark on a light computer", scheme: "light", saved: { [key]: "dark" } },
  { title: "saved light on a dark computer", scheme: "dark", saved: { [key]: "light" } },
  { title: "unknown mode", scheme: "dark", saved: { [key]: "unknown" } },
  { title: "host fallback without a saved name", scheme: "dark", saved: {}, host: "quiet" },
  {
    title: "saved name overrides the host fallback with high contrast",
    host: "quiet",
    scheme: "dark",
    saved: { [key + "-name"]: "slate", [key + "-high-contrast"]: "true" },
  },
  {
    title: "live host with no selection prefers its fallback over the saved name",
    host: "quiet",
    liveHost: true,
    scheme: "dark",
    saved: { [key + "-name"]: "slate" },
  },
  {
    title: "custom session key with a relative base URL",
    scheme: "light",
    saved: { custom: "dark" },
    session: true,
    base: "./",
  },
  { title: "blocked storage", scheme: "dark", saved: {}, blocked: true },
];

test("the first paint matches the theme after initTheme", async ({ browser }) => {
  const localPage = await buildPage({});
  for (const scenario of scenarios) {
    await test.step(scenario.title, async () => {
      const files = scenario.session ? await buildPage(session, scenario.base) : localPage;
      const page = await browser.newPage({ colorScheme: scenario.scheme });
      try {
        await page.addInitScript((scenario) => {
          if (scenario.host) Object.assign(globalThis, { __KIT_UI_HOST_THEME__: scenario.host });
          if (scenario.liveHost) {
            Object.assign(globalThis, {
              __KIT_UI_HOST_THEME_CHOICE__: {
                subscribe(run: (value: null) => void) {
                  run(null);
                  return () => {};
                },
              },
            });
          }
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
            contentType: path.endsWith(".js") ? "text/javascript" : "text/html",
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
        release();
        await expect(body).toHaveText("Ready");
        expect(before).toEqual(await theme());
      } finally {
        await page.close();
      }
    });
  }
});

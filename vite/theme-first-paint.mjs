// This function runs on its own in the page, before the app loads initTheme.
function applyTheme(key, storage) {
  function read(key) {
    try {
      return (storage === "session" ? sessionStorage : localStorage).getItem(key);
    } catch {
      return null;
    }
  }

  const mode = read(key);
  const prefersDark = matchMedia("(prefers-color-scheme: dark)").matches;
  const root = document.documentElement;
  root.classList.toggle("dark", mode === "dark" || (mode !== "light" && prefersDark));
  root.classList.toggle("high-contrast", read(key + "-high-contrast") === "true");
  const names = [read(key + "-name"), globalThis.__KIT_UI_HOST_THEME__];
  if (typeof globalThis.__KIT_UI_HOST_THEME_CHOICE__?.subscribe === "function") names.reverse();
  const name = names.find((value) => value && typeof value === "string");
  if (name) root.setAttribute("data-kit-theme", name);
}

/**
 * Apply the saved theme before the first paint. Pass the same options to initTheme.
 * @param {import("@kenn-io/kit-ui").ThemeOptions} [options]
 * @returns {import("vite").Plugin}
 */
export function themeFirstPaint({ storageKey = "kit-ui-theme", storage = "local" } = {}) {
  const name = "theme-first-paint.js";
  let base;
  return {
    name: "kit-ui:theme-first-paint",
    apply: "build",
    configResolved(config) {
      base = config.base;
    },
    buildStart() {
      const source = `(${applyTheme.toString()})(${JSON.stringify(storageKey)}, ${JSON.stringify(storage)});`;
      this.emitFile({ type: "asset", name, source });
    },
    transformIndexHtml(_, { bundle }) {
      const script = Object.values(bundle).find(
        (file) => file.type === "asset" && file.names.includes(name),
      );
      // A relative URL needs the page's <base> to come first.
      return [{ tag: "script", attrs: { src: base + script.fileName }, injectTo: "head" }];
    },
  };
}

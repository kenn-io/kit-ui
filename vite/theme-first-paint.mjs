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
  const dark =
    mode === "dark" || (mode !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
  const root = document.documentElement;
  root.classList.toggle("dark", dark);
  root.classList.toggle("high-contrast", read(key + "-high-contrast") === "true");
  const host = globalThis.__KIT_UI_HOST_THEME__;
  const name = read(key + "-name") || (typeof host === "string" && host);
  if (name) root.setAttribute("data-kit-theme", name);
  else root.removeAttribute("data-kit-theme");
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
      const script = Object.values(bundle ?? {}).find(
        (file) => file.type === "asset" && file.names.includes(name),
      );
      if (!script) throw new Error(`Missing ${name} in the build output`);
      // A relative URL needs the page's <base> to come first.
      return [{ tag: "script", attrs: { src: base + script.fileName }, injectTo: "head" }];
    },
  };
}

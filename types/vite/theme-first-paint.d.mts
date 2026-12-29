/**
 * Apply the saved theme before the first paint. Pass the same options to initTheme.
 * @param {import("@kenn-io/kit-ui").ThemeOptions} [options]
 * @returns {import("vite").Plugin}
 */
export function themeFirstPaint({ storageKey, storage }?: import("@kenn-io/kit-ui").ThemeOptions): import("vite").Plugin;

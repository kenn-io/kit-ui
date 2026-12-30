import { untrack } from "svelte";
import type { StorageArea } from "../utils/storage";
import { Setting, type SettingCodec } from "../utils/settings.svelte";

export type ThemeMode = "light" | "dark" | "system";

export interface ThemeOptions {
  /** localStorage key for the persisted mode. The high-contrast flag
   * persists under `${storageKey}-high-contrast` and the theme name under
   * `${storageKey}-name`. */
  storageKey?: string;
  /** Where the settings persist. `"local"` (the default) shares them with
   * every tab, and a change in another tab updates this one. `"session"`
   * keeps them per tab, so other tabs never change this tab's theme. */
  storage?: StorageArea;
}

/** The four colors a picker paints to preview a theme in one mode. */
export interface KitThemeSwatch {
  /** The page ground (`--bg-primary`). */
  canvas: string;
  /** Panels and cards (`--bg-surface`). */
  surface: string;
  /** Body text (`--text-primary`). */
  ink: string;
  /** Links and filled actions (`--accent-blue`). */
  accent: string;
}

/** A theme's preview colors in each mode. */
export interface KitThemeSwatches {
  light: KitThemeSwatch;
  dark: KitThemeSwatch;
}

/** Token values for one mode: custom property names (`--bg-primary`) to
 * CSS values. */
export type KitThemeTokens = Readonly<Record<string, string>>;

/**
 * A theme a host page defines in kit-ui's tokens, for apps that do not ship
 * a theme of that name. The host passes it through
 * `__KIT_UI_HOST_THEME_CHOICE__`; see docs/theming.md.
 */
export interface KitHostTheme {
  /** The `data-kit-theme` name: letters, digits, `-` and `_`. */
  name: string;
  /** The tokens for each mode. A mode's map applies only in that mode. */
  tokens: { light: KitThemeTokens; dark: KitThemeTokens };
}

/** Descriptor for a pluggable theme, as listed in `KIT_THEMES`. */
export interface KitThemeInfo {
  /** The `data-kit-theme` attribute value. */
  name: string;
  /** Human-readable label (English; localize in the app if needed). */
  label: string;
  /** One-line identity description for pickers. */
  description: string;
  /** Preview colors for `ThemePicker`; a theme without them shows its
   * label alone. */
  swatches?: KitThemeSwatches;
}

/**
 * The workspace family in `themes.css`: four palettes over one shape, type,
 * and depth, so an app can let people choose among them without its layout
 * moving. `ThemePicker` offers these by default.
 */
export const KIT_WORKSPACE_THEMES: readonly KitThemeInfo[] = [
  {
    name: "quiet",
    label: "Quiet",
    description: "Calm workspace: system type, neutral surfaces, sentence-case labels",
    swatches: {
      light: { canvas: "#f7f8fa", surface: "#ffffff", ink: "#1b1f24", accent: "#0061d5" },
      dark: { canvas: "#151618", surface: "#1c1d20", ink: "#ececee", accent: "#4d9cff" },
    },
  },
  {
    name: "slate",
    label: "Slate",
    description: "Dim, not dark: cool mist by day, blue-gray by night, steel blue",
    swatches: {
      light: { canvas: "#e8eeee", surface: "#f6f9f9", ink: "#161b20", accent: "#1d5bbf" },
      dark: { canvas: "#1d222b", surface: "#262c37", ink: "#eef0f3", accent: "#82b4ff" },
    },
  },
  {
    name: "manila",
    label: "Manila",
    description: "Ledger paper: warm paper by day, warm charcoal by night, ink blue",
    swatches: {
      light: { canvas: "#ebe6da", surface: "#f8f5ed", ink: "#1c1a17", accent: "#22508f" },
      dark: { canvas: "#211e1a", surface: "#2a2722", ink: "#f0ebdf", accent: "#9cc0f5" },
    },
  },
  {
    name: "evergreen",
    label: "Evergreen",
    description: "The map and the forest: parchment ink, deep woods, luminous teal",
    swatches: {
      light: { canvas: "#e7dfc6", surface: "#f6f0dc", ink: "#1c2118", accent: "#1f585a" },
      dark: { canvas: "#151c18", surface: "#1e2822", ink: "#efe8d3", accent: "#8fd6d8" },
    },
  },
];

/** The label and preview colors of the default pair in `theme.css`, for the
 * choice that clears the named theme. */
export const KIT_DEFAULT_THEME: Omit<KitThemeInfo, "name"> = {
  label: "Default",
  description: "The untouched base light/dark pair",
  swatches: {
    light: { canvas: "#f0f0ee", surface: "#fafaf8", ink: "#17191c", accent: "#1d4ed8" },
    dark: { canvas: "#0c0d10", surface: "#14151a", ink: "#f2f2f4", accent: "#6cb0ff" },
  },
};

/**
 * The built-in theme pack shipped in `themes.css` (import it alongside
 * theme.css to use these). The first eight are full identities — shape,
 * elevation, borders, motion, focus, type, palette — and the rest are the
 * workspace family. Every theme has light and dark variants. `setThemeName`
 * accepts any string, so apps can register their own themes outside this
 * list.
 */
export const KIT_THEMES: readonly KitThemeInfo[] = [
  {
    name: "control-room",
    label: "Control Room",
    description: "Mission console: dense cool steel, signal cyan, DIN lettering",
  },
  {
    name: "terminal",
    label: "Terminal",
    description: "Quiet teletype: mono type, square corners, phosphor mint",
  },
  {
    name: "zine",
    label: "Zine",
    description: "Risograph poster: stark ink borders, hard offset shadows, Helvetica",
  },
  {
    name: "pebble",
    label: "Pebble",
    description: "Soft clay: big radii, diffuse shadows, languid motion",
  },
  {
    name: "gallery",
    label: "Gallery",
    description: "Exhibition catalogue: serif type, paper neutrals, ink navy",
  },
  {
    name: "arctic",
    label: "Arctic",
    description: "Glacier light: airy, near-borderless, geometric type",
  },
  {
    name: "ember",
    label: "Ember",
    description: "Last light: warm humanist type, burnt-orange primary",
  },
  {
    name: "graphite",
    label: "Graphite",
    description: "Machined steel: strong borders, tight radii, safety orange",
  },
  ...KIT_WORKSPACE_THEMES,
];

const DEFAULT_STORAGE_KEY = "kit-ui-theme";

const MODES: readonly string[] = ["light", "dark", "system"];
const modeCodec: SettingCodec<ThemeMode> = {
  parse: (text) => (MODES.includes(text) ? (text as ThemeMode) : undefined),
};
const flagCodec: SettingCodec<boolean> = {
  parse: (text) => (text === "true" ? true : text === "false" ? false : undefined),
};
const nameCodec: SettingCodec<string | null> = { parse: (text) => text || undefined };

function savedSettings(key: string, storage: StorageArea = "local") {
  // Another tab's change reaches only the current group, and only while the
  // theme runs: before `initTheme`, after `cleanupTheme`, and in a group
  // `initTheme` replaced, the value follows storage but the page stays put.
  const whenActive = (run: () => void) => () => {
    if (running && saved === group) run();
  };
  const group = {
    mode: new Setting<ThemeMode>(key, "system", modeCodec, {
      storage,
      onExternalChange: whenActive(resolveDark),
    }),
    highContrast: new Setting(`${key}-high-contrast`, false, flagCodec, {
      storage,
      onExternalChange: whenActive(applyClasses),
    }),
    name: new Setting<string | null>(`${key}-name`, null, nameCodec, {
      storage,
      onExternalChange: whenActive(applyClasses),
    }),
  };
  return group;
}

let saved = $state.raw(savedSettings(DEFAULT_STORAGE_KEY));
let dark = $state(false);
// Whether `initTheme` has run since the last `cleanupTheme`.
let running = false;
let hostRequest: string | null = null;
// Tokens the host sent with its choice, and the sheet built from them once
// the app turns out not to ship that theme.
let hostTokens: KitHostTheme["tokens"] | null = null;
let hostSheet: CSSStyleSheet | null = null;
let hostActive = false;
let mediaCleanup: (() => void) | null = null;
let hostCleanup: (() => void) | null = null;

function hasDOM(): boolean {
  return typeof window !== "undefined" && typeof document !== "undefined";
}

/**
 * The fallback theme name from `globalThis.__KIT_UI_HOST_THEME__`, which a
 * host page that embeds an app sets before the app's scripts run. The host's
 * live choice comes through `__KIT_UI_HOST_THEME_CHOICE__`. A name applies
 * when the page's CSS sets a matching `--kit-theme-name`; a `KitHostTheme`
 * also applies, in the host's tokens, when the page has no theme of that
 * name.
 */
export function getHostThemeName(): string | null {
  const value: unknown = (globalThis as { __KIT_UI_HOST_THEME__?: unknown }).__KIT_UI_HOST_THEME__;
  return typeof value === "string" && value !== "" ? value : null;
}

const THEME_NAME = /^[A-Za-z0-9_-]+$/;
const TOKEN_NAME = /^--[A-Za-z0-9_-]+$/;
const THEME_MARKER = "--kit-theme-name";

/** Whether the active stylesheets mark this theme; leaves it on the root for
 * `applyClasses` to replace. */
function themeLoaded(name: string): boolean {
  const root = document.documentElement;
  if (root.getAttribute("data-kit-theme") !== name) root.setAttribute("data-kit-theme", name);
  return getComputedStyle(root).getPropertyValue(THEME_MARKER).trim() === name;
}

function tokenMap(value: unknown): Record<string, string> | null {
  if (typeof value !== "object" || value === null) return null;
  const tokens: Record<string, string> = {};
  for (const [name, token] of Object.entries(value)) {
    if (name !== THEME_MARKER && TOKEN_NAME.test(name) && typeof token === "string") {
      tokens[name] = token;
    }
  }
  return tokens;
}

/** Reads the host's live value: a theme name, a `KitHostTheme`, or nothing. */
function readHostChoice(value: unknown): {
  name: string | null;
  tokens: KitHostTheme["tokens"] | null;
} {
  if (typeof value === "string") return { name: value !== "" ? value : null, tokens: null };
  if (typeof value !== "object" || value === null) return { name: null, tokens: null };
  const { name, tokens } = value as {
    name?: unknown;
    tokens?: { light?: unknown; dark?: unknown };
  };
  if (typeof name !== "string" || !THEME_NAME.test(name)) return { name: null, tokens: null };
  const light = tokenMap(tokens?.light);
  const dark = tokenMap(tokens?.dark);
  return { name, tokens: light && dark ? { light, dark } : null };
}

function canAdoptSheets(): boolean {
  return (
    "adoptedStyleSheets" in document &&
    typeof CSSStyleSheet === "function" &&
    "replaceSync" in CSSStyleSheet.prototype
  );
}

/** Builds the host's tokens as a `kit.host` layer for the chosen name, so
 * they beat kit-ui's base tokens and an app's `kit.app` retuning, and lose
 * to unlayered rules such as high contrast. The CSSOM sets each value, so a
 * value cannot add rules. */
function buildHostSheet(name: string, tokens: KitHostTheme["tokens"]): CSSStyleSheet {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(
    `@layer kit.tokens, kit.app, kit.host;
@layer kit.host {
  :root[data-kit-theme="${name}"]:not(.dark) {}
  :root.dark[data-kit-theme="${name}"] {}
}`,
  );
  const layer = sheet.cssRules[1] as CSSLayerBlockRule;
  const modes = [tokens.light, tokens.dark];
  modes.forEach((values, index) => {
    const rule = layer.cssRules[index] as CSSStyleRule;
    for (const [token, value] of Object.entries(values)) rule.style.setProperty(token, value);
  });
  return sheet;
}

/** Adopts `sheet` as the host's token sheet, replacing the previous one;
 * `null` removes it. */
function adoptHostSheet(sheet: CSSStyleSheet | null): void {
  if (sheet === hostSheet) return;
  if (canAdoptSheets()) {
    const others = document.adoptedStyleSheets.filter((other) => other !== hostSheet);
    document.adoptedStyleSheets = sheet ? [...others, sheet] : others;
  }
  hostSheet = sheet;
}

/** The host's choice when the app ships it, else when the host defined it in
 * tokens; null otherwise. The app's own theme of that name always wins. */
function hostChoice(): string | null {
  if (!hostRequest) return null;
  if (themeLoaded(hostRequest)) {
    adoptHostSheet(null);
    return hostRequest;
  }
  if (!hostTokens || !canAdoptSheets()) return null;
  adoptHostSheet(hostSheet ?? buildHostSheet(hostRequest, hostTokens));
  return hostRequest;
}

// Keep the saved theme in sync with vite/theme-first-paint.mjs.
function applyClasses(): void {
  untrack(() => {
    if (!hasDOM()) return;
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.classList.toggle("high-contrast", saved.highContrast.value);
    // A live host's choice, then its fallback, wins over the app's own; with
    // only a fallback, the app's choice wins.
    const chosen = hostChoice();
    if (!chosen) adoptHostSheet(null);
    const name = hostActive
      ? (chosen ?? getHostThemeName() ?? saved.name.value)
      : (saved.name.value ?? getHostThemeName());
    if (name && document.documentElement.getAttribute("data-kit-theme") !== name) {
      document.documentElement.setAttribute("data-kit-theme", name);
    } else if (!name) {
      document.documentElement.removeAttribute("data-kit-theme");
    }
  });
}

// The title changes often (unread counts, page names) and holds no styles.
const inTitle = (node: Node): boolean =>
  (node instanceof Element ? node : node.parentElement)?.closest("title") != null;

const isStylesheet = (node: unknown): boolean =>
  node instanceof HTMLStyleElement || node instanceof HTMLLinkElement;

/** Recomputes `dark` from the current mode, (re)arming the OS-preference
 * listener when in system mode, and syncs the root classes. */
function resolveDark(): void {
  mediaCleanup?.();
  mediaCleanup = null;

  if (saved.mode.value === "system") {
    if (hasDOM() && typeof window.matchMedia === "function") {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      dark = mq.matches;
      const handler = (e: MediaQueryListEvent): void => {
        dark = e.matches;
        applyClasses();
      };
      mq.addEventListener("change", handler);
      mediaCleanup = () => mq.removeEventListener("change", handler);
    } else {
      dark = false;
    }
  } else {
    dark = saved.mode.value === "dark";
  }

  applyClasses();
}

function releaseHost(): void {
  hostCleanup?.();
  hostCleanup = null;
  hostActive = false;
  hostRequest = null;
  hostTokens = null;
  if (hasDOM()) adoptHostSheet(null);
}

/** Restores the persisted preferences and applies the `dark` /
 * `high-contrast` classes to `<html>`. Call once at app startup. Safe to
 * call during SSR (no-op until the browser takes over). */
export function initTheme(options?: ThemeOptions): void {
  // Untracked, so a caller's effect doesn't depend on the settings this reads
  // and then replaces, which would rerun it forever.
  untrack(() => start(options));
}

function start(options?: ThemeOptions): void {
  running = true;
  saved = savedSettings(options?.storageKey ?? DEFAULT_STORAGE_KEY, options?.storage);

  releaseHost();
  const host = (
    globalThis as {
      __KIT_UI_HOST_THEME_CHOICE__?: { subscribe?: (run: (value: unknown) => void) => () => void };
    }
  ).__KIT_UI_HOST_THEME_CHOICE__;
  if (hasDOM() && typeof host?.subscribe === "function") {
    try {
      hostActive = true;
      const unsubscribe = host.subscribe((value) => {
        const next = readHostChoice(value);
        hostRequest = next.name;
        hostTokens = next.tokens;
        // New tokens need a new sheet; applyClasses builds it if the app
        // does not ship the theme.
        adoptHostSheet(null);
        applyClasses();
      });
      // Recheck when the head changes or a stylesheet finishes loading.
      const observer = new MutationObserver((records) => {
        if (!records.every((record) => inTitle(record.target))) applyClasses();
      });
      observer.observe(document.head, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
      });
      const onLoad = (event: Event): void => {
        if (isStylesheet(event.target)) applyClasses();
      };
      document.addEventListener("load", onLoad, true);
      hostCleanup = () => {
        unsubscribe();
        observer.disconnect();
        document.removeEventListener("load", onLoad, true);
      };
    } catch {
      releaseHost();
    }
  }
  resolveDark();
}

/** Removes the host and system-preference listeners, then reapplies the
 * app's saved theme, or the host fallback when the app has none. */
export function cleanupTheme(): void {
  running = false;
  releaseHost();
  mediaCleanup?.();
  mediaCleanup = null;
  applyClasses();
}

export function getThemeMode(): ThemeMode {
  return saved.mode.value;
}

export function setThemeMode(next: ThemeMode): void {
  untrack(() => {
    saved.mode.set(next);
    resolveDark();
  });
}

/** The resolved appearance: in system mode this tracks the OS preference. */
export function isDark(): boolean {
  return dark;
}

export function getHighContrast(): boolean {
  return saved.highContrast.value;
}

export function setHighContrast(value: boolean): void {
  untrack(() => {
    saved.highContrast.set(value);
    applyClasses();
  });
}

/** The active pluggable theme name, or null for the built-in default. */
export function getThemeName(): string | null {
  return saved.name.value;
}

/**
 * Activates a pluggable theme by setting `data-kit-theme` on `<html>`
 * (composes with the dark / high-contrast classes). Pass a name from
 * `KIT_THEMES`, any custom theme an app defines, or `null` to return to
 * the default light/dark pair. Persists under `${storageKey}-name`.
 */
export function setThemeName(name: string | null): void {
  untrack(() => {
    if (name) saved.name.set(name);
    else saved.name.reset();
    applyClasses();
  });
}

export type ThemeMode = "light" | "dark" | "system";

export interface ThemeOptions {
  /** localStorage key for the persisted mode. The high-contrast flag
   * persists under `${storageKey}-high-contrast` and the theme name under
   * `${storageKey}-name`. */
  storageKey?: string;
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
      dark: { canvas: "#0c0d10", surface: "#14151a", ink: "#f2f2f4", accent: "#4d9cff" },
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

let storageKey = DEFAULT_STORAGE_KEY;
let mode = $state<ThemeMode>("system");
let dark = $state(false);
let highContrast = $state(false);
let themeName = $state<string | null>(null);
let hostChoice = $state<string | null>(null);
let hostRequest: string | null = null;
let hostActive = false;
let mediaCleanup: (() => void) | null = null;
let hostCleanup: (() => void) | null = null;
let adoptedFrame = 0;
let adoptedSeen: readonly CSSStyleSheet[] = [];

function hasDOM(): boolean {
  return typeof window !== "undefined" && typeof document !== "undefined";
}

function readStored(key: string): string | null {
  if (typeof localStorage === "undefined") return null;
  try {
    return localStorage.getItem(key);
  } catch {
    // Storage blocked (private mode, sandboxed iframe)
    return null;
  }
}

function writeStored(key: string, value: string): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage blocked — the in-memory $state keeps the choice for the session
  }
}

function removeStored(key: string): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.removeItem(key);
  } catch {
    // Storage blocked — nothing to clear
  }
}

/**
 * The host's chosen theme, when the page's stylesheets define it, or its
 * fallback from `globalThis.__KIT_UI_HOST_THEME__`. The host can supply its
 * choice and later changes through `globalThis.__KIT_UI_HOST_THEME_CHOICE__`.
 */
export function getHostThemeName(): string | null {
  const value: unknown = (globalThis as { __KIT_UI_HOST_THEME__?: unknown }).__KIT_UI_HOST_THEME__;
  return hostChoice ?? (typeof value === "string" && value !== "" ? value : null);
}

/** Whether a loaded stylesheet defines `name`: applying it changes
 * `--bg-primary`, which every theme's palette sets. */
function themeLoaded(name: string): boolean {
  const root = document.documentElement;
  const saved = root.getAttribute("data-kit-theme");
  const read = (): string => getComputedStyle(root).getPropertyValue("--bg-primary").trim();
  root.removeAttribute("data-kit-theme");
  const base = read();
  root.setAttribute("data-kit-theme", name);
  const themed = read();
  if (saved === null) root.removeAttribute("data-kit-theme");
  else root.setAttribute("data-kit-theme", saved);
  return themed !== base;
}

/** Adopting a stylesheet fires no event, so while the host's choice is
 * missing, compare the adopted list each frame and recheck when it changes. */
function watchAdopted(): void {
  adoptedFrame = 0;
  const sheets = document.adoptedStyleSheets ?? [];
  if (sheets.length !== adoptedSeen.length || sheets.some((s, i) => s !== adoptedSeen[i])) {
    adoptedSeen = [...sheets];
    applyClasses();
  } else if (hostActive && hostRequest && hostChoice !== hostRequest) {
    adoptedFrame = requestAnimationFrame(watchAdopted);
  }
}

function applyClasses(): void {
  if (!hasDOM()) return;
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.classList.toggle("high-contrast", highContrast);
  // A live host's theme wins over the app's own; with only a fallback, the
  // app's choice wins.
  if (hostActive) {
    hostChoice = hostRequest && themeLoaded(hostRequest) ? hostRequest : null;
    if (hostRequest && !hostChoice && !adoptedFrame) {
      adoptedSeen = [...(document.adoptedStyleSheets ?? [])];
      adoptedFrame = requestAnimationFrame(watchAdopted);
    }
  }
  const name = hostActive ? (getHostThemeName() ?? themeName) : (themeName ?? getHostThemeName());
  if (name) {
    document.documentElement.setAttribute("data-kit-theme", name);
  } else {
    document.documentElement.removeAttribute("data-kit-theme");
  }
}

/** Recomputes `dark` from the current mode, (re)arming the OS-preference
 * listener when in system mode, and syncs the root classes. */
function resolveDark(): void {
  mediaCleanup?.();
  mediaCleanup = null;

  if (mode === "system") {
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
    dark = mode === "dark";
  }

  applyClasses();
}

function releaseHost(): void {
  hostCleanup?.();
  hostCleanup = null;
  if (adoptedFrame) cancelAnimationFrame(adoptedFrame);
  adoptedFrame = 0;
  hostActive = false;
  hostRequest = null;
  hostChoice = null;
}

/** Restores the persisted preferences and applies the `dark` /
 * `high-contrast` classes to `<html>`. Call once at app startup. Safe to
 * call during SSR (no-op until the browser takes over). */
export function initTheme(options?: ThemeOptions): void {
  storageKey = options?.storageKey ?? DEFAULT_STORAGE_KEY;

  const storedMode = readStored(storageKey);
  mode =
    storedMode === "light" || storedMode === "dark" || storedMode === "system"
      ? storedMode
      : "system";
  highContrast = readStored(`${storageKey}-high-contrast`) === "true";
  themeName = readStored(`${storageKey}-name`);

  releaseHost();
  const host = (
    globalThis as {
      __KIT_UI_HOST_THEME_CHOICE__?: { subscribe?: (run: (value: unknown) => void) => () => void };
    }
  ).__KIT_UI_HOST_THEME_CHOICE__;
  if (typeof host?.subscribe === "function") {
    try {
      hostActive = true;
      const unsubscribe = host.subscribe((value) => {
        hostRequest = typeof value === "string" && value !== "" ? value : null;
        applyClasses();
      });
      hostCleanup = unsubscribe;
      if (hasDOM()) {
        // Recheck the choice when a stylesheet arrives or finishes loading.
        const observer = new MutationObserver(applyClasses);
        observer.observe(document.head, { childList: true, subtree: true, characterData: true });
        const onLoad = (event: Event): void => {
          if (event.target instanceof HTMLStyleElement || event.target instanceof HTMLLinkElement)
            applyClasses();
        };
        document.addEventListener("load", onLoad, true);
        hostCleanup = () => {
          unsubscribe();
          observer.disconnect();
          document.removeEventListener("load", onLoad, true);
        };
      }
    } catch {
      releaseHost();
    }
  }
  resolveDark();
}

/** Tears down host and system-preference listeners (tests, HMR, embeds). */
export function cleanupTheme(): void {
  releaseHost();
  mediaCleanup?.();
  mediaCleanup = null;
  applyClasses();
}

export function getThemeMode(): ThemeMode {
  return mode;
}

export function setThemeMode(next: ThemeMode): void {
  mode = next;
  writeStored(storageKey, next);
  resolveDark();
}

/** The resolved appearance: in system mode this tracks the OS preference. */
export function isDark(): boolean {
  return dark;
}

export function getHighContrast(): boolean {
  return highContrast;
}

export function setHighContrast(value: boolean): void {
  highContrast = value;
  writeStored(`${storageKey}-high-contrast`, value ? "true" : "false");
  applyClasses();
}

/** The active pluggable theme name, or null for the built-in default. */
export function getThemeName(): string | null {
  return themeName;
}

/**
 * Activates a pluggable theme by setting `data-kit-theme` on `<html>`
 * (composes with the dark / high-contrast classes). Pass a name from
 * `KIT_THEMES`, any custom theme an app defines, or `null` to return to
 * the default light/dark pair. Persists under `${storageKey}-name`.
 */
export function setThemeName(name: string | null): void {
  themeName = name;
  if (name) {
    writeStored(`${storageKey}-name`, name);
  } else {
    removeStored(`${storageKey}-name`);
  }
  applyClasses();
}

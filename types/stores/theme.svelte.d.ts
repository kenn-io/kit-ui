import type { StorageArea } from "../utils/storage";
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
    tokens: {
        light: KitThemeTokens;
        dark: KitThemeTokens;
    };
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
export declare const KIT_WORKSPACE_THEMES: readonly KitThemeInfo[];
/** The label and preview colors of the default pair in `theme.css`, for the
 * choice that clears the named theme. */
export declare const KIT_DEFAULT_THEME: Omit<KitThemeInfo, "name">;
/**
 * The built-in theme pack shipped in `themes.css` (import it alongside
 * theme.css to use these). The first eight are full identities — shape,
 * elevation, borders, motion, focus, type, palette — and the rest are the
 * workspace family. Every theme has light and dark variants. `setThemeName`
 * accepts any string, so apps can register their own themes outside this
 * list.
 */
export declare const KIT_THEMES: readonly KitThemeInfo[];
/**
 * The fallback theme name from `globalThis.__KIT_UI_HOST_THEME__`, which a
 * host page that embeds an app sets before the app's scripts run. The host's
 * live choice comes through `__KIT_UI_HOST_THEME_CHOICE__`. A name applies
 * when the page's CSS sets a matching `--kit-theme-name`; a `KitHostTheme`
 * also applies, in the host's tokens, when the page has no theme of that
 * name.
 */
export declare function getHostThemeName(): string | null;
/** Restores the persisted preferences and applies the `dark` /
 * `high-contrast` classes to `<html>`. Call once at app startup. Safe to
 * call during SSR (no-op until the browser takes over). */
export declare function initTheme(options?: ThemeOptions): void;
/** Removes the host and system-preference listeners, then reapplies the
 * app's saved theme, or the host fallback when the app has none. */
export declare function cleanupTheme(): void;
export declare function getThemeMode(): ThemeMode;
export declare function setThemeMode(next: ThemeMode): void;
/** The resolved appearance: in system mode this tracks the OS preference. */
export declare function isDark(): boolean;
export declare function getHighContrast(): boolean;
export declare function setHighContrast(value: boolean): void;
/** The active pluggable theme name, or null for the built-in default. */
export declare function getThemeName(): string | null;
/**
 * Activates a pluggable theme by setting `data-kit-theme` on `<html>`
 * (composes with the dark / high-contrast classes). Pass a name from
 * `KIT_THEMES`, any custom theme an app defines, or `null` to return to
 * the default light/dark pair. Persists under `${storageKey}-name`.
 */
export declare function setThemeName(name: string | null): void;

import type { KitThemeSwatches } from "../stores/theme.svelte.js";
/** The choice that clears the named theme. */
export interface ThemePickerDefault {
    label: string;
    /** Preview colors of the look the app shows with no named theme. */
    swatches?: KitThemeSwatches;
}

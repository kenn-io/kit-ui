import type { ThemePickerDefault } from "./theme-picker.js";
export type { ThemePickerDefault };
import { type KitThemeInfo } from "../stores/theme.svelte.js";
interface Props {
    /** The named themes on offer. */
    themes?: readonly KitThemeInfo[];
    /** The choice that clears the named theme, listed first. An app whose
     * own look differs from kit-ui's default pair passes its label and
     * colors; `null` leaves the choice out. */
    defaultTheme?: ThemePickerDefault | null;
    /** The chosen theme name, `null` for the default. Leave it out and the
     * picker reads and writes the theme store. Pass it when something else
     * owns the choice, such as a desktop host's settings; the picker then
     * only reports the choice through `onchange`. */
    value?: string | null;
    /** Called with the newly chosen name, `null` for the default. */
    onchange?: (name: string | null) => void;
    /** Accessible name for the group. */
    ariaLabel?: string;
    class?: string;
}
declare const ThemePicker: import("svelte").Component<Props, {}, "">;
type ThemePicker = ReturnType<typeof ThemePicker>;
export default ThemePicker;

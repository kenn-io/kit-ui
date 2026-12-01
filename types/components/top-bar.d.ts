import type { SelectDropdownIndicator, SelectDropdownIndicatorTone } from "./select-dropdown.js";
/** Same shape as the collapsed dropdown's option indicator — the tab's
 * indicator is handed to SelectDropdown verbatim when the tabs collapse. */
export type TopBarTabIndicator = SelectDropdownIndicator;
export type TopBarTabIndicatorTone = SelectDropdownIndicatorTone;
export interface TopBarTab {
    id: string;
    label: string;
    disabled?: boolean;
    /** Small status dot after the label ("daemon unreachable" etc.).
     * Rendered on the expanded tab, in the collapsed dropdown's option and
     * trigger, and in the measurement probe (it counts toward collapse). */
    indicator?: TopBarTabIndicator;
}

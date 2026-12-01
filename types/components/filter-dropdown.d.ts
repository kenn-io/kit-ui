import type { Snippet } from "svelte";
export interface FilterDropdownItem {
    id: string;
    label: string;
    description?: string;
    active: boolean;
    /** The row filters its option out. An excluded row shows a cross where
     * an active row shows a tick; `active` should be false. */
    excluded?: boolean;
    /** Category color. A row with a color shows a dot in it while active;
     * a row without one shows no dot, since the tick already marks it. When
     * any row has a color, the others keep the dot's space so labels align. */
    color?: string;
    count?: number;
    disabled?: boolean;
    closeOnSelect?: boolean;
    /** Short value summary at the row's end, such as "2 selected". */
    detail?: string;
    /** Content for a flyout beside the panel. A row with a submenu opens
     * the flyout instead of calling `onSelect`. */
    submenu?: Snippet;
    onSelect: () => void;
}
export interface FilterDropdownSection {
    title?: string;
    items: FilterDropdownItem[];
}

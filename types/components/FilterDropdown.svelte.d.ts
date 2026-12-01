import type { FilterDropdownItem, FilterDropdownSection } from "./filter-dropdown.js";
export type { FilterDropdownItem, FilterDropdownSection };
interface Props {
    label: string;
    detail?: string;
    title?: string;
    active?: boolean;
    badgeCount?: number;
    showBadge?: boolean;
    disabled?: boolean;
    sections: FilterDropdownSection[];
    resetLabel?: string;
    onReset?: () => void;
    /** Show a text input that filters items across all sections. */
    searchable?: boolean;
    searchPlaceholder?: string;
    /** Show "Select all" / "Deselect all" bulk actions at the top. */
    onSelectAll?: () => void;
    onDeselectAll?: () => void;
    selectAllLabel?: string;
    deselectAllLabel?: string;
    emptyLabel?: string;
    /** Screen-reader text appended to an excluded row's name. */
    excludedLabel?: string;
    minWidth?: string;
    align?: "start" | "end";
    icon?: "filter" | "sort" | "more";
    /** Called when the panel opens or closes, for an app that suspends its
     * own shortcuts while the panel is open. */
    onOpenChange?: (open: boolean) => void;
}
declare const FilterDropdown: import("svelte").Component<Props, {}, "">;
type FilterDropdown = ReturnType<typeof FilterDropdown>;
export default FilterDropdown;

import type { ShortcutGroup, ShortcutItem } from "./shortcut-sheet.js";
export type { ShortcutGroup, ShortcutItem };
interface Props {
    /** Shortcuts under plain headings. Groups fill two columns on a wide
     * screen and stack on a narrow one. */
    groups: ShortcutGroup[];
    /** Called when the user dismisses the sheet. */
    onclose?: () => void;
    title?: string;
    searchPlaceholder?: string;
    searchLabel?: string;
    /** Accessible label for the search box's clear button. */
    clearLabel?: string;
    /** Accessible label for the dialog's close button. */
    closeLabel?: string;
    /** Spoken between alternative shortcuts. */
    alternateLabel?: string;
    /** Shown when the search matches nothing. */
    emptyTitle?: string;
}
declare const ShortcutSheet: import("svelte").Component<Props, {}, "">;
type ShortcutSheet = ReturnType<typeof ShortcutSheet>;
export default ShortcutSheet;

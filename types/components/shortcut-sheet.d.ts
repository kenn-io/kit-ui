export interface ShortcutItem {
    /** What the shortcut does, in plain words ("Open command palette"). */
    label: string;
    /** Key glyphs in press order, as KbdBadge takes them. */
    keys: string[];
    /** A second way to do the same thing, shown after a slash. */
    alternate?: string[];
}
export interface ShortcutGroup {
    title: string;
    items: ShortcutItem[];
}
/** The groups whose items' action or keys contain the query, ignoring case and accents.
 * Keys match by glyph and by name ("⇧" also answers to "shift", "⌘" to "cmd"),
 * and in keys "ctrl+k" reads as "ctrl k". A group with no matching item drops
 * out; an empty query keeps everything. */
export declare function filterShortcutGroups(groups: ShortcutGroup[], query: string): ShortcutGroup[];

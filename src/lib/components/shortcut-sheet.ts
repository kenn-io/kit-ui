import { glyphNames } from "./kbd-badge.js";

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

/** The groups whose items' action or keys contain the query, ignoring case.
 * Keys match by glyph and by name ("⇧" also answers to "shift"), and "ctrl+k"
 * reads as "ctrl k". A group with no matching item drops out; an empty query
 * keeps everything. */
export function filterShortcutGroups(groups: ShortcutGroup[], query: string): ShortcutGroup[] {
  const needle = query
    .trim()
    .toLowerCase()
    .replace(/(?<=\S)\s*\+\s*(?=\S)/g, " ");
  if (!needle) return groups;
  // Two spellings of the same keys: as displayed ("⇧ K") and with each glyph
  // swapped for its name ("shift K"), so a query can use either across keys.
  const keyTexts = (keys: string[]) => [
    keys.join(" "),
    keys.map((key) => glyphNames[key] ?? key).join(" "),
  ];
  const matches = (item: ShortcutItem) =>
    [item.label, ...keyTexts(item.keys), ...keyTexts(item.alternate ?? [])].some((text) =>
      text.toLowerCase().includes(needle),
    );
  return groups
    .map((group) => ({ ...group, items: group.items.filter(matches) }))
    .filter((group) => group.items.length > 0);
}

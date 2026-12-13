import { glyphNames } from "./kbd-badge.js";

/** Search-only spellings, beside the spoken names KbdBadge uses. */
const longNames: Record<string, string> = { ...glyphNames, Esc: "Escape" };
const shortNames: Record<string, string> = { ...longNames, "⌘": "Cmd", "⌃": "Ctrl" };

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
 * Keys match by glyph and by name ("⇧" also answers to "shift", "⌘" to "cmd"),
 * and in keys "ctrl+k" reads as "ctrl k". A group with no matching item drops
 * out; an empty query keeps everything. */
export function filterShortcutGroups(groups: ShortcutGroup[], query: string): ShortcutGroup[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return groups;
  const normalizeGlyphs = (text: string) =>
    Object.entries(glyphNames).reduce(
      (result, [glyph, name]) => result.replaceAll(glyph, name.toLowerCase()),
      text,
    );
  const keyNeedle = normalizeGlyphs(needle.replace(/(?<=\S)\s*\+\s*(?=\S)/g, " "));
  // Spellings of the same keys: as displayed ("⌘ K") and with each glyph
  // swapped for a name ("Command K", "Cmd K"), so a query can use either
  // across keys.
  const keyTexts = (keys: string[]) => [
    keys.join(" "),
    keys.map((key) => longNames[key] ?? key).join(" "),
    keys.map((key) => shortNames[key] ?? key).join(" "),
  ];
  const matches = (item: ShortcutItem) =>
    item.label.toLowerCase().includes(needle) ||
    [...keyTexts(item.keys), ...keyTexts(item.alternate ?? [])].some((text) =>
      normalizeGlyphs(text.toLowerCase()).includes(keyNeedle),
    );
  return groups
    .map((group) => ({ ...group, items: group.items.filter(matches) }))
    .filter((group) => group.items.length > 0);
}

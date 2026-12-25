import { foldText } from "../utils/text-match.js";
import { glyphNames } from "./kbd-badge.js";

const shortNames: Record<string, string> = {
  "⌘": "Cmd",
  "⌥": "Alt",
  "⌃": "Ctrl",
  Ctrl: "Control",
  Del: "Delete",
  Esc: "Escape",
  PgUp: "Page up",
  PgDn: "Page down",
  Win: "Windows",
};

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
export function filterShortcutGroups(groups: ShortcutGroup[], query: string): ShortcutGroup[] {
  const needle = foldText(query.trim());
  if (!needle) return groups;
  const keyNeedle = needle.replace(/(?<=\S)\s*\+\s*(?=\S|$)/g, " ").trimEnd();
  // Every way to type these keys: each as shown, by name, or by short name.
  const keyTexts = (keys: string[]) =>
    keys.reduce(
      (texts, key) =>
        texts.flatMap((text) =>
          [key, glyphNames[key] ?? key, shortNames[key] ?? key].map((spelling) =>
            `${text} ${spelling}`.trimStart(),
          ),
        ),
      [""],
    );
  const matches = (item: ShortcutItem) =>
    foldText(item.label).includes(needle) ||
    [...keyTexts(item.keys), ...keyTexts(item.alternate ?? [])].some((text) =>
      foldText(text).includes(keyNeedle),
    );
  return groups
    .map((group) => ({ ...group, items: group.items.filter(matches) }))
    .filter((group) => group.items.length > 0);
}

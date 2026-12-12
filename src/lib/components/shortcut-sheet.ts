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
 * A group with no matching item drops out; an empty query keeps everything. */
export function filterShortcutGroups(groups: ShortcutGroup[], query: string): ShortcutGroup[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return groups;
  const matches = (item: ShortcutItem) =>
    [item.label, item.keys.join(" "), (item.alternate ?? []).join(" ")].some((text) =>
      text.toLowerCase().includes(needle),
    );
  return groups
    .map((group) => ({ ...group, items: group.items.filter(matches) }))
    .filter((group) => group.items.length > 0);
}

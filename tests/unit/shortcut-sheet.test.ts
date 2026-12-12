import { describe, expect, test } from "bun:test";
import {
  filterShortcutGroups,
  type ShortcutGroup,
} from "../../src/lib/components/shortcut-sheet.js";

const groups: ShortcutGroup[] = [
  {
    title: "Navigation",
    items: [
      { label: "Open command palette", keys: ["Ctrl", "K"] },
      { label: "Find in session", keys: ["Ctrl", "F"], alternate: ["/"] },
    ],
  },
  { title: "Sessions", items: [{ label: "Next session", keys: ["]"] }] },
];

describe("filterShortcutGroups", () => {
  test("an empty or blank query keeps everything", () => {
    expect(filterShortcutGroups(groups, "")).toEqual(groups);
    expect(filterShortcutGroups(groups, "   ")).toEqual(groups);
  });

  test("matches the action ignoring case and drops empty groups", () => {
    expect(filterShortcutGroups(groups, "PAL")).toEqual([
      { title: "Navigation", items: [groups[0]!.items[0]!] },
    ]);
  });

  test("matches keys, including the alternate", () => {
    expect(filterShortcutGroups(groups, "ctrl k")).toEqual([
      { title: "Navigation", items: [groups[0]!.items[0]!] },
    ]);
    expect(filterShortcutGroups(groups, "/")).toEqual([
      { title: "Navigation", items: [groups[0]!.items[1]!] },
    ]);
  });

  test("returns nothing when no action or key matches", () => {
    expect(filterShortcutGroups(groups, "zzz")).toEqual([]);
  });
});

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
    const cpp: ShortcutGroup[] = [
      { title: "Help", items: [{ label: "Open C++ guide", keys: ["g"] }] },
    ];
    expect(filterShortcutGroups(cpp, "C++")).toEqual(cpp);
  });

  test("matches keys by glyph, name, and alternate", () => {
    expect(filterShortcutGroups(groups, "ctrl k")).toEqual([
      { title: "Navigation", items: [groups[0]!.items[0]!] },
    ]);
    expect(filterShortcutGroups(groups, "/")).toEqual([
      { title: "Navigation", items: [groups[0]!.items[1]!] },
    ]);
    const shifted: ShortcutGroup[] = [
      { title: "Messages", items: [{ label: "Previous user prompt", keys: ["⇧", "K"] }] },
    ];
    expect(filterShortcutGroups(shifted, "shift")).toEqual(shifted);
    expect(filterShortcutGroups(shifted, "⇧")).toEqual(shifted);
    expect(filterShortcutGroups(shifted, "arrow")).toEqual([]);
    expect(filterShortcutGroups(shifted, "⇧+K")).toEqual(shifted);
    expect(filterShortcutGroups(shifted, "shift+k")).toEqual(shifted);
    const shortcuts: ShortcutGroup[] = [
      { title: "Messages", items: [{ label: "Previous prompt", keys: ["⌘", "⇧", "K"] }] },
    ];
    for (const query of ["⌘+shift+k", "cmd+⇧+k", "command+shift+k"]) {
      expect(filterShortcutGroups(shortcuts, query)).toEqual(shortcuts);
    }
    const chord: ShortcutGroup[] = [
      { title: "Navigation", items: [{ label: "Find", keys: ["⌃", "⌘", "F"] }] },
    ];
    for (const query of ["ctrl+command+f", "ctrl+⌘+f"]) {
      expect(filterShortcutGroups(chord, query)).toEqual(chord);
    }
    const expected = [{ title: "Navigation", items: [groups[0]!.items[0]!] }];
    expect(filterShortcutGroups(groups, "Ctrl+K")).toEqual(expected);
    expect(filterShortcutGroups(groups, "ctrl + k")).toEqual(expected);
    const item = (keys: string[]): ShortcutGroup[] => [
      { title: "Keys", items: [{ label: "Do it", keys }] },
    ];
    for (const [keys, query] of [
      [["⌘", "K"], "cmd+k"],
      [["⌃", "K"], "ctrl+k"],
      [["⎋"], "escape"],
      [["⌫"], "delete"],
      [["Ctrl", "K"], "control+k"],
      [["Esc"], "escape"],
      [["PgUp"], "page up"],
      [["PgDn"], "page down"],
      [["Win", "K"], "windows+k"],
    ] as const) {
      expect(filterShortcutGroups(item([...keys]), query)).toEqual(item([...keys]));
    }
  });
});

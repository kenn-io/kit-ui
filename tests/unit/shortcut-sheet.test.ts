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
  test("matches Alt for the Option glyph", () => {
    const shortcuts: ShortcutGroup[] = [
      { title: "Navigation", items: [{ label: "Next", keys: ["⌥", "N"] }] },
    ];
    expect(filterShortcutGroups(shortcuts, "alt+n")).toEqual(shortcuts);
  });

  test("keeps matching shortcuts while a modifier chord is being typed", () => {
    expect(filterShortcutGroups(groups, "ctrl+")).toEqual([groups[0]!]);
  });

  test("a blank query keeps everything", () => {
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
    expect(filterShortcutGroups(groups, "/")).toEqual([
      { title: "Navigation", items: [groups[0]!.items[1]!] },
    ]);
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
    expect(filterShortcutGroups(groups, "ctrl + k")).toEqual(expected);
    const item = (keys: string[]): ShortcutGroup[] => [
      { title: "Keys", items: [{ label: "Do it", keys }] },
    ];
    for (const [keys, query] of [
      [["⌃", "K"], "ctrl+k"],
      [["⎋"], "escape"],
      [["⌫"], "delete"],
      [["Del"], "delete"],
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

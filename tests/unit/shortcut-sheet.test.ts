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
  test("matches actions and keys ignoring case and drops empty groups", () => {
    expect(filterShortcutGroups(groups, "PAL")).toEqual([
      { title: "Navigation", items: [groups[0]!.items[0]!] },
    ]);
    for (const [query, name] of [
      ["muller", "Müller"],
      ["Müller", "Muller"],
    ] as const) {
      const people = [
        {
          title: "People",
          items: [
            { label: `Find ${name}`, keys: ["F"] },
            { label: "Next person", keys: [name] },
          ],
        },
      ];
      expect(filterShortcutGroups(people, query)).toEqual(people);
    }

    const cpp: ShortcutGroup[] = [
      {
        title: "Help",
        items: [
          { label: "Open C++ guide", keys: ["g"] },
          { label: "Open config", keys: [","] },
        ],
      },
    ];
    expect(filterShortcutGroups(cpp, "C++")).toEqual([
      { title: "Help", items: [cpp[0]!.items[0]!] },
    ]);
    const option: ShortcutGroup[] = [
      { title: "Navigation", items: [{ label: "Next", keys: ["⌥", "N"] }] },
    ];
    expect(filterShortcutGroups(option, "alt+n")).toEqual(option);
    expect(filterShortcutGroups(groups, "ctrl+")).toEqual([groups[0]!]);
    expect(filterShortcutGroups(groups, "/")).toEqual([
      { title: "Navigation", items: [groups[0]!.items[1]!] },
    ]);
    const shortcuts: ShortcutGroup[] = [
      { title: "Messages", items: [{ label: "Previous prompt", keys: ["⌘", "⇧", "K"] }] },
    ];
    for (const query of ["⌘+shift+k", "cmd+⇧+k"]) {
      expect(filterShortcutGroups(shortcuts, query)).toEqual(shortcuts);
    }
    const chord: ShortcutGroup[] = [
      { title: "Navigation", items: [{ label: "Find", keys: ["⌃", "⌘", "F"] }] },
    ];
    expect(filterShortcutGroups(chord, "ctrl+command+f")).toEqual(chord);
    const expected = [{ title: "Navigation", items: [groups[0]!.items[0]!] }];
    expect(filterShortcutGroups(groups, "ctrl + k")).toEqual(expected);
    const item = (keys: string[]): ShortcutGroup[] => [
      { title: "Keys", items: [{ label: "Do it", keys }] },
    ];
    for (const [keys, query] of [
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

import { describe, expect, test } from "bun:test";
import {
  defaultSelectedDiffPath,
  diffFileHunkCount,
  formatDiffFileDisplayPath,
  groupDiffFiles,
  normalizeDiffFileStatus,
  type DiffViewerFile,
} from "../../src/lib/components/diff-viewer.js";

describe("diff-viewer helpers", () => {
  test("normalizes status aliases and formats renamed display paths", () => {
    const statusCases = [
      ["add", "added"],
      ["Added", "added"],
      ["delete", "deleted"],
      ["removed", "deleted"],
      ["rename", "renamed"],
      ["copied", "copied"],
      [undefined, "modified"],
      ["unknown", "modified"],
      ["constructor", "modified"],
      ["__proto__", "modified"],
    ] as const;
    for (const [raw, expected] of statusCases) {
      expect(normalizeDiffFileStatus(raw)).toBe(expected);
    }

    const displayCases = [
      [
        { path: "src/new.ts", old_path: "src/old.ts", status: "renamed" },
        "src/old.ts -> src/new.ts",
      ],
      [{ path: "src/same.ts", old_path: "src/same.ts", status: "renamed" }, "src/same.ts"],
      [{ path: "src/mod.ts", old_path: "src/other.ts", status: "modified" }, "src/mod.ts"],
    ] as const;
    for (const [file, expected] of displayCases) {
      expect(formatDiffFileDisplayPath(file)).toBe(expected);
    }
  });

  test("groups changed files before deleted files and auto-collapses bulk-deleted directories", () => {
    const files: DiffViewerFile[] = [
      ...Array.from({ length: 5 }, (_, i) => ({
        path: `changelog.d/00${i + 1}.md`,
        status: "deleted",
      })),
      { path: "README.md", status: "modified" },
      { path: "docs/intro.md", status: "added" },
      { path: "docs/old.md", status: "deleted" },
      { path: "src/app.ts", old_path: "src/main.ts", status: "renamed" },
    ];

    for (const [query, name] of [
      ["muller", "Müller"],
      ["Müller", "Muller"],
    ] as const) {
      const paths = [
        { path: `${name}.ts` },
        { path: "new.ts", old_path: `${name}.md`, status: "renamed" },
      ];
      expect(groupDiffFiles(paths, { query }).orderedFiles.map((entry) => entry.file)).toEqual(
        paths,
      );
    }

    const grouped = groupDiffFiles(files);
    expect(grouped.counts).toEqual({ total: 9, changed: 3, deleted: 6 });
    expect(grouped.groups.map((g) => g.key)).toEqual([
      "chg:",
      "chg:docs",
      "chg:src",
      "del:changelog.d",
      "del:docs",
    ]);
    expect(grouped.groups[0]?.label).toBe("Repository root");
    expect(grouped.groups.find((g) => g.key === "del:changelog.d")?.collapsedByDefault).toBe(true);
    expect(grouped.groups.find((g) => g.key === "del:docs")?.collapsedByDefault).toBe(false);
    expect(grouped.orderedFiles.map((e) => e.file.path)).toEqual([
      "README.md",
      "docs/intro.md",
      "src/app.ts",
      "changelog.d/001.md",
      "changelog.d/002.md",
      "changelog.d/003.md",
      "changelog.d/004.md",
      "changelog.d/005.md",
      "docs/old.md",
    ]);

    const deletedOnly = groupDiffFiles(files, { filter: "deleted" });
    expect(deletedOnly.counts.total).toBe(9);
    expect(deletedOnly.orderedFiles).toHaveLength(6);
    expect(deletedOnly.groups.find((g) => g.key === "del:changelog.d")?.collapsedByDefault).toBe(
      false,
    );

    expect(
      groupDiffFiles(files, { query: "MAIN.TS" }).orderedFiles.map((e) => e.file.path),
    ).toEqual(["src/app.ts"]);
    expect(groupDiffFiles(files, { query: "changelog.d" }).groups[0]?.collapsedByDefault).toBe(
      false,
    );
    expect(
      groupDiffFiles(files, { autoCollapseDeletedThreshold: false }).groups.find(
        (g) => g.key === "del:changelog.d",
      )?.collapsedByDefault,
    ).toBe(false);
  });

  test("picks default selected path and counts hunks across patches and structured hunks", () => {
    expect(defaultSelectedDiffPath([])).toBeNull();
    expect(
      defaultSelectedDiffPath([
        { path: "a.md", status: "deleted" },
        { path: "b.md", status: "modified" },
      ]),
    ).toBe("b.md");
    expect(
      defaultSelectedDiffPath([
        { path: "a.md", status: "deleted" },
        { path: "b.md", status: "deleted" },
      ]),
    ).toBe("a.md");

    const hunkCases: [DiffViewerFile | null, number][] = [
      [null, 0],
      [{ path: "a.ts", patch: "@@ -1,2 +1,2 @@\n-a\n+b\n@@ -10,1 +10,1 @@\n-c\n+d\n" }, 2],
      [
        {
          path: "a.ts",
          hunks: [{ old_start: 1, old_count: 1, new_start: 1, new_count: 1, lines: [] }],
        },
        1,
      ],
      [
        {
          path: "c.ts",
          patch: "@@ -1,1 +1,1 @@\n-before\n+after\n@@ -10,1 +10,1 @@\n-x\n+y\n",
          hunks: [{ old_start: 1, old_count: 1, new_start: 1, new_count: 1, lines: null }],
        },
        2,
      ],
    ];
    for (const [file, expected] of hunkCases) {
      expect(diffFileHunkCount(file)).toBe(expected);
    }
  });
});

import { describe, expect, test } from "bun:test";
import {
  defaultSelectedDiffPath,
  diffFileHunkCount,
  diffFileStatusLetter,
  fileHasMarkdownPreview,
  formatDiffFileDisplayPath,
  groupDiffFiles,
  isDiffPathViewed,
  normalizeDiffFileStatus,
  splitDiffFilePath,
  type DiffViewerFile,
} from "../../src/lib/components/diff-viewer.js";

describe("diff-viewer helpers", () => {
  test("normalizes status aliases and maps single-letter indicators", () => {
    expect(normalizeDiffFileStatus("add")).toBe("added");
    expect(normalizeDiffFileStatus("Added")).toBe("added");
    expect(normalizeDiffFileStatus("delete")).toBe("deleted");
    expect(normalizeDiffFileStatus("removed")).toBe("deleted");
    expect(normalizeDiffFileStatus("rename")).toBe("renamed");
    expect(normalizeDiffFileStatus("copied")).toBe("copied");
    expect(normalizeDiffFileStatus(undefined)).toBe("modified");
    expect(normalizeDiffFileStatus("unknown")).toBe("modified");

    expect(diffFileStatusLetter("added")).toBe("A");
    expect(diffFileStatusLetter("deleted")).toBe("D");
    expect(diffFileStatusLetter("renamed")).toBe("R");
    expect(diffFileStatusLetter("copied")).toBe("C");
    expect(diffFileStatusLetter("modified")).toBe("M");
  });

  test("splits paths and formats renamed display paths", () => {
    expect(splitDiffFilePath("README.md")).toEqual({ directory: "", name: "README.md" });
    expect(splitDiffFilePath("docs/guides/setup.md")).toEqual({
      directory: "docs/guides",
      name: "setup.md",
    });

    expect(
      formatDiffFileDisplayPath({
        path: "src/new.ts",
        old_path: "src/old.ts",
        status: "renamed",
      }),
    ).toBe("src/old.ts -> src/new.ts");
    expect(
      formatDiffFileDisplayPath({
        path: "src/same.ts",
        old_path: "src/same.ts",
        status: "renamed",
      }),
    ).toBe("src/same.ts");
    expect(
      formatDiffFileDisplayPath({
        path: "src/mod.ts",
        old_path: "src/other.ts",
        status: "modified",
      }),
    ).toBe("src/mod.ts");
  });

  test("groups changed files before deleted files and auto-collapses bulk-deleted directories", () => {
    const files: DiffViewerFile[] = [
      { path: "changelog.d/001.md", status: "deleted" },
      { path: "changelog.d/002.md", status: "deleted" },
      { path: "changelog.d/003.md", status: "deleted" },
      { path: "changelog.d/004.md", status: "deleted" },
      { path: "changelog.d/005.md", status: "deleted" },
      { path: "README.md", status: "modified" },
      { path: "docs/intro.md", status: "added" },
      { path: "docs/old.md", status: "deleted" },
      { path: "src/app.ts", old_path: "src/main.ts", status: "renamed" },
    ];

    const grouped = groupDiffFiles(files);
    expect(grouped.counts).toEqual({
      total: 9,
      changed: 3,
      added: 1,
      modified: 1,
      deleted: 6,
      renamed: 1,
    });

    // Changed groups sorted alphabetically (root "" first), then deleted groups sorted alphabetically.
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
    expect(grouped.groups.find((g) => g.key === "chg:docs")?.collapsedByDefault).toBe(false);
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

    // Filtering to deleted expands bulk-deleted groups by default while keeping total counts.
    const deletedOnly = groupDiffFiles(files, { filter: "deleted" });
    expect(deletedOnly.counts.total).toBe(9);
    expect(deletedOnly.orderedFiles).toHaveLength(6);
    expect(deletedOnly.groups.find((g) => g.key === "del:changelog.d")?.collapsedByDefault).toBe(
      false,
    );

    // Search matches old_path on renames and disables default collapse for matches.
    const renamedSearch = groupDiffFiles(files, { query: "MAIN.TS" });
    expect(renamedSearch.orderedFiles.map((e) => e.file.path)).toEqual(["src/app.ts"]);

    const deletedSearch = groupDiffFiles(files, { query: "changelog.d" });
    expect(deletedSearch.groups).toHaveLength(1);
    expect(deletedSearch.groups[0]?.collapsedByDefault).toBe(false);

    // Disabling threshold or separateDeleted works as configured.
    const noCollapse = groupDiffFiles(files, { autoCollapseDeletedThreshold: false });
    expect(noCollapse.groups.find((g) => g.key === "del:changelog.d")?.collapsedByDefault).toBe(
      false,
    );

    const combined = groupDiffFiles(files, { separateDeleted: false });
    expect(combined.groups.map((g) => g.key)).toEqual([
      "chg:",
      "chg:changelog.d",
      "chg:docs",
      "chg:src",
    ]);
  });

  test("picks first non-deleted file by default and falls back when all files are deleted", () => {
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
  });

  test("counts hunks, detects markdown previews, and checks viewed sets or maps", () => {
    expect(diffFileHunkCount(null)).toBe(0);
    expect(
      diffFileHunkCount({
        path: "a.ts",
        patch: "@@ -1,2 +1,2 @@\n-a\n+b\n@@ -10,1 +10,1 @@\n-c\n+d\n",
      }),
    ).toBe(2);
    expect(
      diffFileHunkCount({
        path: "a.ts",
        hunks: [{ old_start: 1, old_count: 1, new_start: 1, new_count: 1, lines: [] }],
      }),
    ).toBe(1);

    expect(fileHasMarkdownPreview({ path: "a.ts" })).toBe(false);
    expect(
      fileHasMarkdownPreview({ path: "a.md", markdownSource: { before: "a", after: "b" } }),
    ).toBe(true);

    expect(isDiffPathViewed(undefined, "a.ts")).toBe(false);
    expect(isDiffPathViewed({ "a.ts": true, "b.ts": false }, "a.ts")).toBe(true);
    expect(isDiffPathViewed({ "a.ts": true, "b.ts": false }, "b.ts")).toBe(false);
    expect(isDiffPathViewed(new Set(["a.ts"]), "a.ts")).toBe(true);
    expect(isDiffPathViewed(new Set(["a.ts"]), "b.ts")).toBe(false);
  });
});

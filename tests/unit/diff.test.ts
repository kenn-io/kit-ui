import { describe, expect, test } from "bun:test";
import { parseUnifiedDiffHunks, type DiffFileInput } from "../../src/lib/utils/diff.js";
import { resolveMarkdownAnchorSplitLines } from "../../src/lib/utils/markdown-rich-preview.js";

describe("parseUnifiedDiffHunks", () => {
  test("parses multi-hunk unified diffs with line numbers and sections", () => {
    const patch = [
      "diff --git a/docs/guide.md b/docs/guide.md",
      "index 1111111..2222222 100644",
      "--- a/docs/guide.md",
      "+++ b/docs/guide.md",
      "@@ -1,3 +1,4 @@ # Intro",
      " line 1",
      "-old 2",
      "+new 2",
      "+added 3",
      " line 3",
      "@@ -10 +11 @@",
      "-tail",
      "+updated tail",
      "\\ No newline at end of file",
      "",
    ].join("\n");

    const hunks = parseUnifiedDiffHunks(patch);
    expect(hunks).toHaveLength(2);
    expect(hunks[0]).toEqual({
      old_start: 1,
      old_count: 3,
      new_start: 1,
      new_count: 4,
      section: "# Intro",
      lines: [
        { type: "context", content: "line 1", old_num: 1, new_num: 1 },
        { type: "delete", content: "old 2", old_num: 2 },
        { type: "add", content: "new 2", new_num: 2 },
        { type: "add", content: "added 3", new_num: 3 },
        { type: "context", content: "line 3", old_num: 3, new_num: 4 },
      ],
    });
    expect(hunks[1]).toEqual({
      old_start: 10,
      old_count: 1,
      new_start: 11,
      new_count: 1,
      lines: [
        { type: "delete", content: "tail", old_num: 10 },
        { type: "add", content: "updated tail", new_num: 11, no_newline: true },
      ],
    });
  });

  test.each(["\u2028", "\u2029"])("reads a section heading with the separator %j", (separator) => {
    const patch = `@@ -3 +3 @@ Shipping${separator} and delivery\n-old\n+new\n`;
    expect(parseUnifiedDiffHunks(patch)).toEqual([
      {
        old_start: 3,
        old_count: 1,
        new_start: 3,
        new_count: 1,
        section: `Shipping${separator} and delivery`,
        lines: [
          { type: "delete", content: "old", old_num: 3 },
          { type: "add", content: "new", new_num: 3 },
        ],
      },
    ]);
  });

  test("returns an empty list for empty or metadata-only patches", () => {
    expect(parseUnifiedDiffHunks("")).toEqual([]);
    expect(
      parseUnifiedDiffHunks(
        [
          "diff --git a/a.ts b/b.ts",
          "similarity index 100%",
          "rename from a.ts",
          "rename to b.ts",
          "",
        ].join("\n"),
      ),
    ).toEqual([]);
  });

  test("treats unprefixed empty lines inside hunks as blank context lines", () => {
    const patch = ["@@ -1,3 +1,3 @@", " first", "", "-old", "+new"].join("\n");
    const hunks = parseUnifiedDiffHunks(patch);
    expect(hunks[0]?.lines).toEqual([
      { type: "context", content: "first", old_num: 1, new_num: 1 },
      { type: "context", content: "", old_num: 2, new_num: 2 },
      { type: "delete", content: "old", old_num: 3 },
      { type: "add", content: "new", new_num: 3 },
    ]);
  });
});

describe("resolveMarkdownAnchorSplitLines", () => {
  const listDiff: DiffFileInput = {
    path: "README.md",
    hunks: [
      {
        old_start: 1,
        old_count: 4,
        new_start: 1,
        new_count: 4,
        lines: [
          { type: "context", content: "- alpha", old_num: 1, new_num: 1 },
          { type: "delete", content: "- old beta", old_num: 2 },
          { type: "add", content: "- new beta", new_num: 2 },
          { type: "add", content: "  continuation detail", new_num: 3 },
          { type: "context", content: "- gamma", old_num: 3, new_num: 4 },
        ],
      },
    ],
  };

  test("pairs changed list continuation anchors with their owning and opposite markers", () => {
    const result = resolveMarkdownAnchorSplitLines(listDiff, [{ side: "new", line: 3 }]);

    expect(result.splitNewLines).toEqual([3, 2, 1]);
    expect(result.splitOldLines).toEqual([2, 1]);
  });

  test("records unmatched target lines on their requested side without duplicates", () => {
    const result = resolveMarkdownAnchorSplitLines(listDiff, [
      { side: "old", line: 99 },
      { side: "old", line: 99 },
      { side: "new", line: 42 },
    ]);

    expect(result).toEqual({
      splitOldLines: [99],
      splitNewLines: [42],
    });
  });
});

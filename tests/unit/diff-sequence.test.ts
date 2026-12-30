import { describe, expect, test } from "bun:test";
import { diffSequence } from "../../src/lib/utils/diff-sequence.js";

function show(before: string, after: string, maxCells = 1000): string {
  return diffSequence([...before], [...after], (letter) => letter, maxCells)
    .map((op) =>
      op.kind === "equal" ? op.newItem : op.kind === "delete" ? `-${op.oldItem}` : `+${op.newItem}`,
    )
    .join("");
}

describe("diffSequence", () => {
  test("keeps the longest common subsequence", () => {
    expect(show("abcd", "abcd")).toBe("abcd");
    expect(show("abcd", "axcd")).toBe("a-b+xcd");
    expect(show("abcabba", "cbabac").replace(/[-+]./g, "")).toHaveLength(4);
  });

  test("puts removals before additions, and handles an empty side", () => {
    expect(show("ab", "xy")).toBe("-a-b+x+y");
    expect(show("", "xy")).toBe("+x+y");
    expect(show("ab", "")).toBe("-a-b");
  });

  test("matches items by key and returns each side's own item", () => {
    const [op] = diffSequence(
      [{ id: 1, side: "old" }],
      [{ id: 1, side: "new" }],
      (x) => `${x.id}`,
      9,
    );
    expect(op).toEqual({
      kind: "equal",
      oldItem: { id: 1, side: "old" },
      newItem: { id: 1, side: "new" },
    });
  });

  test("replaces everything past the comparison limit", () => {
    expect(show("abc", "abc", 8)).toBe("-a-b-c+a+b+c");
  });
});

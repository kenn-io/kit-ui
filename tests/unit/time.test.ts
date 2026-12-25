import { expect, test } from "bun:test";
import { truncate } from "../../src/lib/utils/time.js";

test("drops an emoji that straddles the cut", () => {
  expect(truncate("ab📄report", 4)).toBe("ab…");
});

test("drops a whole grapheme made of several code points", () => {
  for (const grapheme of ["👨‍👩‍👧", "🇫🇷", "e\u0301"]) {
    expect(truncate(`ab${grapheme}report`, 4 + grapheme.length - 2)).toBe("ab…");
  }
});

test("counts the ellipsis within the limit", () => {
  expect(truncate("long string", 8)).toBe("long st…");
  expect(truncate("long string", 11)).toBe("long string");
  expect(truncate("long string", 0)).toBe("");
});

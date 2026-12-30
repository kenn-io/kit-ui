import { expect, test } from "bun:test";
import { highlightSegments } from "../../src/lib/utils/highlight.js";
import { foldText, matchesWords } from "../../src/lib/utils/text-match.js";
import examples from "./textmatch-examples.json";

test("each word can match anywhere in any field, in any order", () => {
  const matches = matchesWords("  müller\t ZURICH\n");
  expect(matches(["ZÜRICH", null, "Jürgen Muller"])).toBe(true);
  expect(matches(["Müller in Zürich"])).toBe(true);
  expect(matches(["Müller", undefined])).toBe(false);
  expect(matches(["Müller", "Zü", "rich"])).toBe(false);
  expect(matches([])).toBe(false);
});

test("an empty search matches even an item without fields", () => {
  expect(matchesWords("")([])).toBe(true);
  expect(matchesWords(" \t\n")([null])).toBe(true);
});

test("filtering and highlighting agree on the shared text examples", () => {
  // Copied from kit/search/textmatch/textmatchtest/examples.json.
  for (const example of [...examples, { query: "ı", text: "i", match: false }]) {
    for (const query of [example.query.normalize("NFC"), example.query.normalize("NFD")]) {
      for (const text of [example.text.normalize("NFC"), example.text.normalize("NFD")]) {
        expect(foldText(text).includes(foldText(query))).toBe(example.match);
        const segments = highlightSegments(text, query);
        expect(segments.some((s) => s.match)).toBe(example.match);
        expect(segments.map((s) => s.text).join("")).toBe(text);
      }
    }
  }
});

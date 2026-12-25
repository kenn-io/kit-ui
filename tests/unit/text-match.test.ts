import { expect, test } from "bun:test";
import { highlightSegments } from "../../src/lib/utils/highlight.js";
import { foldText } from "../../src/lib/utils/text-match.js";
import examples from "./textmatch-examples.json";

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

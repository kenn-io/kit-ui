import { expect, test } from "bun:test";
import { groupDiffFiles } from "../../src/lib/components/diff-viewer.js";
import { filterShortcutGroups } from "../../src/lib/components/shortcut-sheet.js";
import { highlightSegments } from "../../src/lib/utils/highlight.js";
import { foldText } from "../../src/lib/utils/text-match.js";
import examples from "./textmatch-examples.json";

// Copied from kit/search/textmatch/textmatchtest/examples.json.
for (const example of [...examples, { query: "ı", text: "i", match: false }]) {
  test(`${example.query} in ${example.text}`, () => {
    for (const query of [example.query.normalize("NFC"), example.query.normalize("NFD")]) {
      for (const text of [example.text.normalize("NFC"), example.text.normalize("NFD")]) {
        expect(foldText(text).includes(foldText(query))).toBe(example.match);
        const segments = highlightSegments(text, query);
        expect(segments.some((s) => s.match)).toBe(example.match);
        expect(segments.map((s) => s.text).join("")).toBe(text);
        const groups = [
          {
            title: "",
            items: [
              { label: text, keys: [] },
              { label: "", keys: [text] },
            ],
          },
        ];
        expect(filterShortcutGroups(groups, query)[0]?.items ?? []).toHaveLength(
          example.match ? 2 : 0,
        );
        const files = [{ path: text }, { path: "_", old_path: text }];
        expect(groupDiffFiles(files, { query }).orderedFiles).toHaveLength(example.match ? 2 : 0);
      }
    }
  });
}

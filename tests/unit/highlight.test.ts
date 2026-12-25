import { expect, test } from "bun:test";
import { highlightSegments } from "../../src/lib/utils/highlight.js";

test("highlights literal substrings ignoring case", () => {
  expect(highlightSegments("[preview] a.b", "[PREVIEW]")).toEqual([
    { text: "[preview]", match: true },
    { text: " a.b", match: false },
  ]);
  expect(highlightSegments("[preview] a.b", "a.b")).toEqual([
    { text: "[preview] ", match: false },
    { text: "a.b", match: true },
  ]);
  expect(highlightSegments("Theme", "")).toEqual([{ text: "Theme", match: false }]);
  expect(highlightSegments("Theme", "missing")).toEqual([{ text: "Theme", match: false }]);
});

test("highlights whole graphemes in the original spelling", () => {
  for (const name of ["Müller", "Mu\u0308ller"]) {
    expect(highlightSegments(`Dr. ${name}`, "muller")).toEqual([
      { text: "Dr. ", match: false },
      { text: name, match: true },
    ]);
  }
  expect(highlightSegments("Maß", "s")).toEqual([
    { text: "Ma", match: false },
    { text: "ß", match: true },
  ]);
  expect(highlightSegments("한하".normalize("NFD"), "하")).toEqual([
    { text: "한".normalize("NFD"), match: false },
    { text: "하".normalize("NFD"), match: true },
  ]);
});

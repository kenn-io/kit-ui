import { expect, spyOn, test } from "bun:test";
import { findMatches, highlightSegments } from "../../src/lib/utils/highlight.js";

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

test("keeps a CRLF line break whole", () => {
  expect(highlightSegments("one\r\ntwo", "one\r")).toEqual([
    { text: "one\r\n", match: true },
    { text: "two", match: false },
  ]);
  expect([...findMatches("one\r\ntwo", "\ntwo")]).toEqual([[3, 8]]);
});

test("keeps ranges right across a large document", () => {
  const segment = spyOn(Intl.Segmenter.prototype, "segment");
  try {
    // ASCII text is never split into letters.
    expect([...findMatches("ab\r\nab", "ab")]).toEqual([
      [0, 2],
      [4, 6],
    ]);
    expect(segment).not.toHaveBeenCalled();

    // Three stretches, folded separately: accented, ASCII, accented.
    const line = "Straße\tMüller\r\n";
    const head = line.repeat(69);
    const middle = "x".repeat(1019) + "one\r\n";
    const text = head + middle + line;
    const every = (start: number, end: number) =>
      [...Array.from({ length: 69 }, (_, i) => i * line.length), head.length + middle.length].map(
        (from): [number, number] => [from + start, from + end],
      );
    expect([...findMatches(text, "strasse\tmuller")]).toEqual(every(0, 13));
    expect([...findMatches(text, "ss")]).toEqual(every(4, 5));
    expect([...findMatches(text, "r\r")]).toEqual(every(12, 15));
    const one = head.length + 1019;
    expect([...findMatches(text, "one\r")]).toEqual([[one, one + 5]]);
    expect(segment.mock.calls.filter(([source]) => source.length > 2048)).toEqual([]);
  } finally {
    segment.mockRestore();
  }
  // Neither an accent nor a Thai vowel may be cut from the space it joins.
  expect([...findMatches("é".repeat(1024) + " \u0301z", " ")]).toEqual([[1024, 1026]]);
  expect([...findMatches("é".repeat(1023) + " \u0e33z", " ")]).toEqual([[1023, 1025]]);
});

test("finds every match as ranges in the original text", () => {
  expect([...findMatches("Ab ab AB", "ab")]).toEqual([
    [0, 2],
    [3, 5],
    [6, 8],
  ]);
  expect([...findMatches("aaaaa", "aa")]).toEqual([
    [0, 2],
    [2, 4],
  ]);
  expect([...findMatches("Maß, MASS, Mu\u0308ll", "mass")]).toEqual([
    [0, 3],
    [5, 9],
  ]);
  expect([...findMatches("Mu\u0308ll mull", "mu")]).toEqual([
    [0, 3],
    [6, 8],
  ]);
  expect([...findMatches("Theme", "")]).toEqual([]);
  expect([...findMatches("Thème", "missing")]).toEqual([]);
});

test("never overlaps matches inside an expanded letter", () => {
  expect([...findMatches("ßß", "s")]).toEqual([
    [0, 1],
    [1, 2],
  ]);
  expect([...findMatches("sßs", "ss")]).toEqual([[0, 2]]);
  // The match starting inside the first ß is skipped, not the one after it.
  expect([...findMatches("sxßxsxs", "sxs")]).toEqual([
    [0, 3],
    [4, 7],
  ]);
});

test("keeps one search's ranges while another text is searched", () => {
  const first = findMatches("é é", "e");
  expect(first.next().value).toEqual([0, 1]);
  expect([...findMatches("xé", "e")]).toEqual([[1, 2]]);
  expect([...first]).toEqual([[2, 3]]);
});

import { foldText } from "./text-match.js";

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

interface Letters {
  folded: string;
  // The source range of the letter behind each folded code unit.
  starts: number[];
  ends: number[];
}

// A find box searches the same document on every keystroke, so keep the last text folded.
let last: { text: string; folded: string; ascii: boolean; letters?: Letters } | undefined;

function foldWhole(text: string) {
  if (last?.text !== text) {
    const ascii = !/[\u0080-\uffff]/.test(text);
    // Folding ASCII only lowercases it, which keeps every offset.
    last = { text, folded: ascii ? text.toLowerCase() : foldText(text), ascii };
  }
  return last;
}

// Folding can change a letter's length, as ß → ss does, so fold one letter at a time.
function foldLetters(text: string): Letters {
  const parts: string[] = [];
  const starts: number[] = [];
  const ends: number[] = [];
  const known = new Map<string, string>();
  for (const { segment, index } of graphemes.segment(text)) {
    let part = known.get(segment);
    if (part === undefined) known.set(segment, (part = foldText(segment)));
    parts.push(part);
    for (let unit = 0; unit < part.length; unit++) {
      starts.push(index);
      ends.push(index + segment.length);
    }
  }
  return { folded: parts.join(""), starts, ends };
}

/**
 * Find every match of `query` in `text` by foldText's rules, in order and
 * without overlaps. Yields `[start, end]` offsets for `text.slice(start, end)`,
 * one match at a time, so you can stop early. A match covers whole letters with
 * their accents. Trim `query` first: its spaces must match too. An empty
 * `query` matches nothing.
 */
export function* findMatches(text: string, query: string): Generator<[start: number, end: number]> {
  const needle = foldText(query);
  if (!needle) return;
  const whole = foldWhole(text);
  // Checked on the whole text so text that misses is never segmented.
  if (!whole.folded.includes(needle)) return;
  if (whole.ascii) {
    for (let at = whole.folded.indexOf(needle); at >= 0;) {
      yield [at, at + needle.length];
      at = whole.folded.indexOf(needle, at + needle.length);
    }
    return;
  }
  const { folded, starts, ends } = (whole.letters ??= foldLetters(text));
  let marked = 0;
  for (let at = folded.indexOf(needle); at >= 0; at = folded.indexOf(needle, at + 1)) {
    const start = starts[at]!;
    // A match never overlaps the one before, even inside one expanded letter.
    if (start < marked) continue;
    marked = ends[at + needle.length - 1]!;
    yield [start, marked];
  }
}

/**
 * Split a label into parts, marking the first match of `q` by foldText's rules.
 * Trim `q` first: its spaces must match too. An empty `q`, or one that isn't
 * found, returns the whole label as one unmatched part.
 */
export function highlightSegments(label: string, q: string): { text: string; match: boolean }[] {
  const [first] = findMatches(label, q);
  if (!first) return [{ text: label, match: false }];
  const [start, end] = first;
  return [
    ...(start > 0 ? [{ text: label.slice(0, start), match: false }] : []),
    { text: label.slice(start, end), match: true },
    ...(end < label.length ? [{ text: label.slice(end), match: false }] : []),
  ];
}

import { foldText } from "./text-match.js";

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

interface Letters {
  // The source range of the letter behind each folded code unit.
  starts: number[];
  ends: number[];
}

// A stretch of the text that no letter crosses, so it can be folded on its own.
interface Piece {
  from: number;
  to: number;
  // Where the piece begins in the folded text.
  at: number;
  ascii: boolean;
  letters?: Letters;
}

interface Whole {
  text: string;
  folded: string;
  pieces: Piece[];
  // Each letter's folded length, shared by the pieces so a letter folds once.
  lengths: Map<string, number>;
}

// A find box searches the same document on every keystroke, so keep the last text folded.
let last: Whole | undefined;

// Where the piece starting at `from` ends: the last letter boundary within 1 KB.
function pieceEnd(text: string, from: number): number {
  if (text.length - from <= 1024) return text.length;
  // Two ASCII characters are always two letters, unless they are CRLF.
  const pair = text.slice(from + 1023, from + 1025);
  if (pair !== "\r\n" && !/[\u0080-\uffff]/.test(pair)) return from + 1024;
  // A piece starts between letters, so a window from there splits as the whole text does.
  for (let size = 1026; ; size *= 2) {
    const window = text.slice(from, from + size);
    const { index, segment } = graphemes.segment(window).containing(1024)!;
    if (index) return from + index;
    // A letter over 1 KB, such as one under a pile of accents, stays whole.
    // The window's last unit may be half a character, so a split there isn't trusted.
    if (segment.length < window.length - 1 || from + size >= text.length) {
      return from + segment.length;
    }
  }
}

function foldWhole(text: string) {
  if (last?.text !== text) {
    const parts: string[] = [];
    const pieces: Piece[] = [];
    let at = 0;
    for (let from = 0, to = 0; from < text.length; from = to) {
      // Small pieces keep the work behind one match small.
      to = pieceEnd(text, from);
      const source = text.slice(from, to);
      const ascii = !/[\u0080-\uffff]/.test(source);
      // Folding ASCII only lowercases it.
      const part = ascii ? source.toLowerCase() : foldText(source);
      parts.push(part);
      pieces.push({ from, to, at, ascii });
      at += part.length;
    }
    last = { text, folded: parts.join(""), pieces, lengths: new Map() };
  }
  return last;
}

// Folding can change a letter's length, as ß → ss does, so fold one letter at a time.
function foldLetters(text: string, lengths: Map<string, number>): Letters {
  const starts: number[] = [];
  const ends: number[] = [];
  for (const { segment, index } of graphemes.segment(text)) {
    let length = lengths.get(segment);
    if (length === undefined) lengths.set(segment, (length = foldText(segment).length));
    for (let unit = 0; unit < length; unit++) {
      starts.push(index);
      ends.push(index + segment.length);
    }
  }
  return { starts, ends };
}

/**
 * Find every match of `query` in `text` by foldText's rules, in order and
 * without overlaps. Yields `[start, end]` offsets for `text.slice(start, end)`.
 * A match covers whole letters with their accents. Trim `query` first: its
 * spaces must match too. An empty `query` matches nothing.
 */
export function* findMatches(text: string, query: string): Generator<[start: number, end: number]> {
  const needle = foldText(query);
  if (!needle) return;
  const { folded, pieces, lengths } = foldWhole(text);
  let index = 0;
  // The source range of the letter behind folded code unit `unit`. Each call
  // must ask for the same unit as the last or a later one.
  const letter = (unit: number): [start: number, end: number] => {
    while (index + 1 < pieces.length && pieces[index + 1]!.at <= unit) index++;
    const piece = pieces[index]!;
    const offset = unit - piece.at;
    if (!piece.ascii) {
      piece.letters ??= foldLetters(text.slice(piece.from, piece.to), lengths);
      const { starts, ends } = piece.letters;
      return [piece.from + starts[offset]!, piece.from + ends[offset]!];
    }
    let start = piece.from + offset;
    let end = start + 1;
    // A CRLF line break is the only letter in ASCII text longer than one unit.
    if (text[start - 1] === "\r" && text[start] === "\n") start--;
    if (text[end - 1] === "\r" && text[end] === "\n") end++;
    return [start, end];
  };
  let marked = 0;
  for (let at = folded.indexOf(needle); at >= 0; at = folded.indexOf(needle, at + 1)) {
    const [start] = letter(at);
    // A match never overlaps the one before, even inside one expanded letter.
    if (start < marked) continue;
    marked = letter((at += needle.length - 1))[1];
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

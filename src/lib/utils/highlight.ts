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

// A space or newline that the next character doesn't join into one letter.
const cut = /[ \n](?![\p{M}\p{Grapheme_Extend}\p{Emoji_Modifier}\u200d\u0e33\u0eb3])/gu;

interface Whole {
  text: string;
  folded: string;
  pieces: Piece[];
  // Each letter's folded length, shared by the pieces so a letter folds once.
  lengths: Map<string, number>;
}

// A find box searches the same document on every keystroke, so keep the last text folded.
let last: Whole | undefined;

function foldWhole(text: string) {
  if (last?.text !== text) {
    const parts: string[] = [];
    const pieces: Piece[] = [];
    let at = 0;
    for (let from = 0, to = 0; from < text.length; from = to) {
      // Pieces of about 1 KB keep the work behind one match small.
      cut.lastIndex = from + 1023;
      to = cut.test(text) ? cut.lastIndex : text.length;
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

import { foldText } from "./text-match.js";

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

export function highlightSegments(label: string, q: string): { text: string; match: boolean }[] {
  const needle = foldText(q);
  // Checked on the whole label so labels that miss are never segmented.
  if (!q || !foldText(label).includes(needle)) return [{ text: label, match: false }];

  // A folded match can start or end inside an expansion such as ß → ss.
  const offsets: { start: number; end: number }[] = [];
  let folded = "";
  for (const { segment, index } of graphemes.segment(label)) {
    folded += foldText(segment);
    const range = { start: index, end: index + segment.length };
    while (offsets.length < folded.length) offsets.push(range);
  }
  const idx = folded.indexOf(needle);
  if (idx === -1) return [{ text: label, match: false }];
  const start = offsets[idx]!.start;
  const end = offsets[idx + needle.length - 1]!.end;
  return [
    ...(start > 0 ? [{ text: label.slice(0, start), match: false }] : []),
    { text: label.slice(start, end), match: true },
    ...(end < label.length ? [{ text: label.slice(end), match: false }] : []),
  ];
}

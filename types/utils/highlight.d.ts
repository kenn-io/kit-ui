/**
 * Find every match of `query` in `text` by foldText's rules, as `[start, end]`
 * offsets into `text`, in order and without overlaps. A match covers whole
 * letters with their accents. Trim `query` first: its spaces must match too.
 * An empty `query` matches nothing. Matches come one at a time, so you can stop
 * early.
 */
export declare function findMatches(text: string, query: string): Generator<[start: number, end: number]>;
/**
 * Split a label into parts, marking the first match of `q` as findMatches finds
 * it. An empty `q`, or one that isn't found, returns the whole label as one
 * unmatched part.
 */
export declare function highlightSegments(label: string, q: string): {
    text: string;
    match: boolean;
}[];

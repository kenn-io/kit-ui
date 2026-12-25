/**
 * Find every match of `query` in `text` by foldText's rules, in order and
 * without overlaps. Yields `[start, end]` offsets for `text.slice(start, end)`,
 * one match at a time, so you can stop early. A match covers whole letters with
 * their accents. Trim `query` first: its spaces must match too. An empty
 * `query` matches nothing.
 */
export declare function findMatches(text: string, query: string): Generator<[start: number, end: number]>;
/**
 * Split a label into parts, marking the first match of `q` by foldText's rules.
 * Trim `q` first: its spaces must match too. An empty `q`, or one that isn't
 * found, returns the whole label as one unmatched part.
 */
export declare function highlightSegments(label: string, q: string): {
    text: string;
    match: boolean;
}[];

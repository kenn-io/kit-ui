/**
 * Split a label into parts, marking the first match of `q` by foldText's rules.
 * Trim `q` first: its spaces must match too. An empty `q`, or one that isn't
 * found, returns the whole label as one unmatched part.
 */
export declare function highlightSegments(label: string, q: string): {
    text: string;
    match: boolean;
}[];

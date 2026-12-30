/**
 * Fold both labels and queries for substring search. Compare only with other
 * foldText results: Cherokee folds to lowercase here and uppercase in kit.
 * See kit's search/AGENTS.md for the shared matching rules.
 */
export declare function foldText(text: string): string;
/** Prepare a search once, then test each item's fields for every query word in any order. */
export declare function matchesWords(query: string): (fields: readonly (string | null | undefined)[]) => boolean;

export type DiffOp<T> = {
    kind: "equal";
    oldItem: T;
    newItem: T;
} | {
    kind: "delete";
    oldItem: T;
} | {
    kind: "insert";
    newItem: T;
};
/** Align two lists by their longest common subsequence. Items are equal when
 * `key` gives the same string. Past `maxCells` comparisons (old length times
 * new length) everything counts as replaced. */
export declare function diffSequence<T>(oldItems: readonly T[], newItems: readonly T[], key: (item: T) => string, maxCells: number): DiffOp<T>[];

/** How many rows of a long list are drawn.
 *
 * The count belongs to this class, so no change to the highlight or to the
 * list can take rows away from the reader: it only grows until `list` changes,
 * and it always covers the highlighted row. */
export declare class RowBatches {
    #private;
    /** `list` reads what starts a new list, such as the query. `activeRow` is
     * the highlighted row, or anything below 0 for none. */
    constructor(list: () => unknown, activeRow: () => number);
    readonly drawn: number;
    /** False while the end is in view only because the list scrolled there. */
    readonly growsAtEnd: boolean;
    /** The end of the drawn rows came near. */
    grow(): void;
    /** The list scrolled itself to `scrollTop` to show a row after its last one.
     * More rows would push that row out of view. */
    hold(scrollTop: number): void;
    release(): void;
    /** The list scrolled. Anywhere but where it scrolled itself is the reader. */
    scrolled(scrollTop: number): void;
}

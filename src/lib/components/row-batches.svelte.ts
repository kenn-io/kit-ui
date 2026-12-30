import { batchedRows, ROW_BATCH } from "./virtual.js";

/** How many rows of a long list are drawn.
 *
 * The count belongs to this class, so no change to the highlight or to the
 * list can take rows away from the reader: it only grows until `list` changes,
 * and it always covers the highlighted row. */
export class RowBatches {
  #list: () => unknown;
  #activeRow: () => number;

  /** `list` reads what starts a new list, such as the query. `activeRow` is
   * the highlighted row, or anything below 0 for none. */
  constructor(list: () => unknown, activeRow: () => number) {
    this.#list = list;
    this.#activeRow = activeRow;
  }

  // One object per list, so that a new list cannot inherit the last one's count.
  #reached = $derived.by(() => {
    void this.#list();
    return { rows: ROW_BATCH };
  });
  #asked = $state(0);
  // Where the list scrolled itself to its end, until the reader scrolls.
  #heldAt = $derived.by((): number | undefined => {
    void this.#list();
    return undefined;
  });

  readonly drawn = $derived.by(() => {
    void this.#asked;
    const reached = this.#reached;
    reached.rows = batchedRows(reached.rows, this.#activeRow());
    return reached.rows;
  });

  /** False while the end is in view only because the list scrolled there. */
  readonly growsAtEnd = $derived(this.#heldAt === undefined);

  /** The end of the drawn rows came near. */
  grow(): void {
    this.#reached.rows = this.drawn + ROW_BATCH;
    this.#asked += 1;
  }

  /** The list scrolled itself to `scrollTop` to show a row after its last one.
   * More rows would push that row out of view. */
  hold(scrollTop: number): void {
    this.#heldAt = scrollTop;
  }

  release(): void {
    this.#heldAt = undefined;
  }

  /** The list scrolled. Anywhere but where it scrolled itself is the reader. */
  scrolled(scrollTop: number): void {
    if (scrollTop !== this.#heldAt) this.release();
  }
}

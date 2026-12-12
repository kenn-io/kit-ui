/**
 * Column sizing shared between VirtualTable and its TableHeaderCells: the
 * table owns each column's width; a header cell shows the resize handle and
 * reports drags and fit requests by its own `<th>`.
 */
export interface ColumnSizing {
  /** Changes whenever any width changes; read it to track widths reactively. */
  readonly version: number;
  /** The width the column is shown at, or undefined before the columns are
   * sized. */
  width(cell: HTMLTableCellElement): number | undefined;
  /** The column's resize limits. */
  limits(cell: HTMLTableCellElement): { min: number; max: number };
  /** A drag or key press starts resizing the column. */
  resizeStart(cell: HTMLTableCellElement): void;
  /** Size the column to its width at the start plus `delta`. */
  resize(cell: HTMLTableCellElement, delta: number): void;
  /** The resize is done; report it when it changed the width. */
  resizeEnd(cell: HTMLTableCellElement): void;
  /** Fit the column to its content. */
  fit(cell: HTMLTableCellElement): void;
}

/** A column width a person set, as VirtualTable's `oncolumnresize` reports
 * it. */
export interface ColumnResize {
  /** The column's key: its header's `column`, else its `label`, else its
   * position as a string. */
  column: string;
  /** The column's position among the shown columns. */
  index: number;
  /** Its new width in px, border-box. */
  width: number;
}

export const columnSizingContext = Symbol("table-column-sizing");

/** Whether a table's header cells sit in a keyboard grid (VirtualTable
 * `grid`), whose arrow keys reach them, so their sort buttons and resize
 * handles leave the Tab order. */
export interface TableGrid {
  readonly grid: boolean;
}

export const tableGridContext = Symbol("table-grid");

/** Default resize limits, as in gpui-kit's columns. */
export const DEFAULT_MIN_COLUMN_WIDTH = 20;
export const DEFAULT_MAX_COLUMN_WIDTH = 1200;

/** A column that shares the spare width: its `fill` share and its minimum
 * width in px. */
export interface FillingColumn {
  share: number;
  min: number;
}

/**
 * Share `spare` px among filling columns by their shares, as a CSS grid
 * shares its free space among `minmax(min, Nfr)` tracks. Each pass works out
 * one width per share from what is left; every column whose part falls under
 * its minimum takes its minimum, and the next pass shares the rest among the
 * others. Returns the columns' widths in the order given; when `spare` cannot
 * cover the minimums, every column takes its minimum.
 */
export function shareSpare(columns: FillingColumn[], spare: number): number[] {
  const widths = columns.map(() => 0);
  let open = columns.map((_, i) => i);
  let left = spare;
  while (open.length > 0) {
    const weight = open.reduce((total, i) => total + columns[i]!.share, 0);
    const perShare = Math.max(0, left) / weight;
    const under = open.filter((i) => perShare * columns[i]!.share < columns[i]!.min);
    if (under.length === 0) {
      for (const i of open) widths[i] = perShare * columns[i]!.share;
      break;
    }
    for (const i of under) {
      widths[i] = columns[i]!.min;
      left -= columns[i]!.min;
    }
    open = open.filter((i) => !under.includes(i));
  }
  return widths;
}

<script lang="ts" generics="T">
  import type { Snippet } from "svelte";
  import { setContext, untrack } from "svelte";
  import type { HTMLTableAttributes, KeyboardEventHandler } from "svelte/elements";
  import { cssZoom } from "../utils/css-zoom.js";
  import { isComposingKey } from "../utils/ime.js";
  import Table from "./Table.svelte";
  import {
    columnSizingContext,
    DEFAULT_MAX_COLUMN_WIDTH,
    DEFAULT_MIN_COLUMN_WIDTH,
    shareSpare,
    tableGridContext,
    type ColumnResize,
    type ColumnSizing,
    type TableGrid,
  } from "./table-columns.js";
  import {
    isComposedAncestor,
    parentInComposedTree,
    RowHeights,
    scrollerOf,
    scrollRowIntoAncestors,
    virtualSlice,
    visibleWindow,
  } from "./virtual.js";

  /** Other attributes, such as `aria-label` (the table's name), `id`, and
   * event handlers, go to the <table>. */
  interface Props extends Omit<HTMLTableAttributes, "class" | "children" | "onkeydown"> {
    /** Every row's data; only the rows on screen are rendered. */
    items: T[];
    /** Header cells — <TableHeaderCell> (or <th>) elements. */
    header: Snippet;
    /** Renders exactly one `<tr>` for `items[index]`. With `grid`, the third
     * argument is whether the row is the active one. */
    row: Snippet<[T, number, boolean]>;
    /** A `<tr>` shown in the body when `items` is empty. */
    empty?: Snippet;
    /** Stable identity of a row, for keyed rendering and for keeping its
     * measured height when rows are inserted, removed, or reordered around
     * it. Defaults to the index, whose heights a new `items` array drops. */
    rowKey?: (item: T, index: number) => unknown;
    /** What scrolls the rows: the table's own wrapper (give it a bounded
     * height), or the page or panel the table sits in. */
    scroll?: "self" | "page";
    /** With `scroll="page"`, the element that scrolls the table. Defaults to
     * the nearest scrolling ancestor, or the document. */
    scrollElement?: () => HTMLElement | null;
    /** Height in px of rows not yet rendered. Set it near the real row
     * height: it sizes the scrollbar and places unmeasured rows. The window
     * follows measured heights one frame later, so an estimate far above the
     * real height, with little overscan, can show a gap for that frame. */
    estimateRowHeight?: number;
    /** Rows rendered beyond each edge of the visible area. They also cover
     * the frame before the window follows newly measured heights. */
    overscan?: number;
    /** Keep the header visible while the body scrolls. */
    stickyHeader?: boolean;
    /** Stripe even rows. */
    zebra?: boolean;
    /** Opts this table out of sorting, as on Table. */
    unsorted?: boolean;
    /** The width in px the content of column `column` needs, for fitting it
     * when its resize handle is double-clicked; undefined measures the
     * column's rows sampled across the list. The table adds the header
     * cell's padding and clamps to the column's limits. */
    fitColumn?: (column: number) => number | undefined;
    /** Called when a person sets a column's width: a drag or arrow key that
     * changed it, or a fit (Enter or double-click on the handle). Names the
     * column, for an app to keep its width. Automatic sizing, including
     * refitting to a new table width, never calls it. */
    oncolumnresize?: (change: ColumnResize) => void;
    /** Make the table an ARIA grid that is one Tab stop and keeps an active
     * row: the arrow keys, Page Up, Page Down, Home, and End move it and
     * scroll it into view, Enter calls `onactivate`, and pressing a row makes
     * it active. Up from the first row moves focus to the header, where Left
     * and Right move between columns, Enter or Space activates the column's
     * control, Shift+Left or Shift+Right resizes it, and Shift+Enter fits it.
     * Header buttons and resize handles leave the Tab order. Give a grid an
     * `aria-label`. */
    grid?: boolean;
    /** With `grid`, the active row's index (bindable); -1 for none. Setting it
     * does not scroll; call `moveTo` to also bring the row into view. */
    activeIndex?: number;
    /** With `grid`, Enter on the active row. */
    onactivate?: (item: T, index: number) => void;
    /** Runs before the grid's own keys while the table itself has focus; call
     * `preventDefault()` to handle a key yourself. Interactive controls in the
     * header and rows keep their own keys. */
    onkeydown?: KeyboardEventHandler<HTMLTableElement>;
    /** The rendered rows changed: rows `start` up to, not including, `end`. */
    onrangechange?: (start: number, end: number) => void;
    /** Every row's height in px, when the app fixes it, as one-line rows do.
     * Rows are not measured, and the window is exact. */
    rowHeight?: number;
    /** How many rows the whole list has when `items` holds only those loaded
     * so far, for assistive technology; -1 when unknown. Defaults to
     * `items.length`. */
    rowCount?: number;
    /** The element that scrolls the rows (bindable, read only): the table's
     * own wrapper, or with `scroll="page"` the page's scroller. Bind it to
     * read and restore a scroll position of your own. */
    scroller?: HTMLElement;
    class?: string;
    /** Use `class` so the visible table and its measuring copy share styles. */
    style?: never;
  }

  let {
    items,
    header,
    row,
    empty = undefined,
    rowKey = undefined,
    scroll = "self",
    scrollElement = undefined,
    estimateRowHeight = 36,
    overscan = 8,
    stickyHeader = true,
    zebra = true,
    unsorted = false,
    fitColumn = undefined,
    oncolumnresize = undefined,
    grid = false,
    activeIndex = $bindable(-1),
    onactivate = undefined,
    onkeydown = undefined,
    onrangechange = undefined,
    rowHeight = undefined,
    rowCount = undefined,
    scroller = $bindable(),
    class: className = "",
    style: _style,
    ...rest
  }: Props = $props();

  const uid = $props.id();
  // A fixed row height, guarded like the estimate: never zero or negative.
  const fixedHeight = $derived(rowHeight === undefined ? undefined : rowHeight > 0 ? rowHeight : 1);

  const SPACER = "kit-virtual-table__spacer";
  // Rows sampled across the whole list for column widths (see `measuredRows`).
  const SAMPLE_ROWS = 50;
  const PINNED = "kit-virtual-table--pinned";
  const SPACER_ROW = "border: 0; background: none;";
  const SPACER_CELL = "padding: 0; border: 0;";

  // Rows and widths are refreshed after every scroll, resize, and row
  // resize, and most refreshes change nothing. Rewriting an unchanged value
  // is still a DOM change: observers see it, and the browser styles and
  // paints another frame, so only changed values are written.
  function setAttribute(el: Element, name: string, value: string): void {
    if (el.getAttribute(name) !== value) el.setAttribute(name, value);
  }

  let body: HTMLTableSectionElement | undefined;
  let scrollTop = $state(0);
  let viewport = $state(0);
  let columns = $state(1);

  // Row heights by row key, so a row keeps its height when rows are
  // inserted, removed, or reordered around it; without `rowKey`, by index for
  // the current `items` array only. The cache is not reactive;
  // `measureVersion` signals that it changed. Rows not yet measured use the
  // fixed estimate, so measuring one row never moves the estimated rows
  // around it.
  const measured = new RowHeights<T>();
  let measureVersion = $state(0);

  // Whether the last scroll left the view at the very end. Rows reached by a
  // jump to the end render taller than estimated, as wrapped rows do, and
  // push the end down out of view, where an end row that loads the next batch
  // never comes near the view. The bottom spacer is not a scroll anchor, so
  // the table keeps such a view at the end itself while those rows measure.
  // Any change to `items` lets go, so rows appended below a view at the end
  // load one batch, not one after another.
  let heldAtEnd = false;
  let holdFrame = 0;
  // The scroller's height when the rows were last measured. The rows a jump
  // reaches can render, and grow the scroller, before its scroll event, so a
  // scroll to the end of this height counts as a scroll to the end too. New
  // `items` forget it until their rows measure, so the height before a batch
  // was appended never counts as the end.
  let measuredHeight = Infinity;
  // Where the table last moved a held view, so the scroll that causes does
  // not let go when rows grew again before it.
  let heldTop = -1;
  const atEnd = (el: HTMLElement, height = el.scrollHeight): boolean =>
    height - el.clientHeight - el.scrollTop <= 1;
  function followEnd(): void {
    if (!scroller) return;
    heldAtEnd =
      scroller.scrollTop === heldTop ||
      atEnd(scroller) ||
      atEnd(scroller, Math.min(measuredHeight, scroller.scrollHeight));
    if (!heldAtEnd) heldTop = -1;
  }
  function holdEnd(): void {
    if (holdFrame !== 0) return;
    holdFrame = requestAnimationFrame(() => {
      holdFrame = 0;
      if (!heldAtEnd || !scroller || atEnd(scroller)) return;
      scroller.scrollTop = scroller.scrollHeight;
      heldTop = scroller.scrollTop;
    });
  }
  $effect.pre(() => {
    void items;
    heldAtEnd = false;
    heldTop = -1;
    measuredHeight = Infinity;
  });
  // The key each row element was last measured under. A row not yet
  // measured under its key (an index-keyed row after `items` changed) is
  // observed afresh, which makes the observer report it once more after the
  // next layout.
  let measuredAt = new WeakMap<Element, unknown>();

  const rowKeyOf = (item: T, index: number): unknown => (rowKey ? rowKey(item, index) : index);
  // Every row's key, taken again whenever `items` changes, in place too (a
  // push or splice on a reactive array), so measured heights follow their rows.
  const rowKeys = $derived(rowKey ? items.map((item, i) => rowKey(item, i)) : undefined);

  // Where row `index` starts, below the body's top; the body's height for the
  // index past the last row.
  const offsetOf = (index: number): number =>
    fixedHeight === undefined ? measured.offsetOf(index) : index * fixedHeight;

  const windowOf = () => {
    const rowsBeyond = Math.max(0, Math.floor(overscan));
    measured.estimate(estimateRowHeight > 0 ? estimateRowHeight : 1);
    return fixedHeight === undefined
      ? measured.slice(scrollTop, viewport, rowsBeyond)
      : virtualSlice({
          scrollTop,
          viewport,
          count: items.length,
          overscan: rowsBeyond,
          heightOf: () => fixedHeight,
          fixedHeight,
        });
  };

  const slice = $derived.by(() => {
    void measureVersion;
    if (measured.sync(items, rowKeys)) measuredAt = new WeakMap();
    return windowOf();
  });

  // Height of the rows after the rendered window.
  const bottomPad = $derived(Math.max(0, slice.totalHeight - offsetOf(slice.end)));

  // Zebra striping counts rows with nth-child, and the top spacer is the
  // first child. A second, empty spacer before a window that starts on an
  // even index keeps every row on the parity it has in a full table.
  const parityPad = $derived(slice.start % 2 === 0);

  // Columns are measured in a separate, hidden copy of the table holding the
  // rows on screen and rows sampled evenly across the list (first and last
  // included), so the widths fit values from the whole list. The copy lives
  // in its own <form>, mounted only while measuring and unmounted before
  // paint, so the copied rows' form fields never join the app's form or its
  // radio groups, and queries for the table's rows never see them.
  const measuredRows = $derived.by(() => {
    const n = items.length;
    const count = Math.min(SAMPLE_ROWS, n);
    const picked = new Set<number>();
    for (let k = 0; k < count; k += 1) {
      picked.add(count === 1 ? 0 : Math.round((k * (n - 1)) / (count - 1)));
    }
    for (let i = slice.start; i < slice.end; i += 1) picked.add(i);
    return [...picked].sort((a, b) => a - b);
  });

  let sampling = $state(false);
  let measureForm = $state<HTMLFormElement>();
  // The copy is as wide as the live table's wrapper.
  let measureWidth = $state(0);
  // The column a fit measures, or undefined to size unsized columns.
  let fitting: number | undefined;
  // Size every column nobody resized again, for a new table width.
  let refitting = false;

  // Returns whether the columns will be measured: an empty list has no rows
  // to measure.
  function requestSizing(): boolean {
    const frame = body?.parentElement?.parentElement?.parentElement;
    if (items.length === 0 || !frame) return false;
    measureWidth = frame.offsetWidth;
    sampling = true;
    return true;
  }

  $effect(() => {
    if (!sampling) return;
    untrack(() => {
      const column = fitting;
      fitting = undefined;
      // A refit asked for alongside a fit waits for the next width change.
      if (column !== undefined) return measureFit(column);
      const refit = refitting;
      refitting = false;
      sizeColumns(refit);
    });
    sampling = false;
  });

  // The visible part of the body is where it overlaps the scroller's client
  // area, whether or not the scroller itself is on screen, so a table scrolled
  // into view by something else is already rendered (the window stands in
  // for the document scroller). Both rects are divided by the body's CSS zoom
  // so scrollTop, viewport, and measured row heights all live in the table's
  // unzoomed CSS pixels. The body's position is read on every update, so
  // content above the table moving is picked up on the next scroll or resize;
  // a layout change with neither calls `refresh()`.
  function updateWindow(): void {
    if (!body || !scroller) return;
    const bodyZoom = cssZoom(body);
    let view = { top: 0, bottom: window.innerHeight / bodyZoom };
    if (scroller !== document.scrollingElement) {
      const scrollerZoom = cssZoom(scroller);
      const top =
        (scroller.getBoundingClientRect().top + scroller.clientTop * scrollerZoom) / bodyZoom;
      view = { top, bottom: top + (scroller.clientHeight * scrollerZoom) / bodyZoom };
    }
    const next = visibleWindow(body.getBoundingClientRect().top / bodyZoom, view);
    scrollTop = next.scrollTop;
    viewport = next.viewport;
  }

  // Column widths, as in gpui-kit: each column has a width, set on its
  // TableHeaderCell or measured from the visible and sampled rows. A column a
  // person resized or fitted keeps its width; the others follow their
  // header's `width` and are sized again when the table's width changes.
  // Widths are stored by column key (the header's `column` or label), so
  // hiding a column keeps the others'.
  const widths = new Map<string, number>();
  // Keys of the columns a person resized or fitted.
  const chosen = new Set<string>();
  let shown: number[] = [];
  let sized = false;
  // The wrapper width the columns were last sized for.
  let sizedFor = 0;
  let sizingVersion = $state(0);

  const headerCells = (): HTMLTableCellElement[] =>
    Array.from((body?.parentElement as HTMLTableElement | undefined)?.tHead?.rows[0]?.cells ?? []);
  const keyOf = (cell: HTMLTableCellElement): string =>
    cell.dataset["kitColumn"] || String(cell.cellIndex);
  const limitsOf = (cell: HTMLTableCellElement) => ({
    min: Number(cell.dataset["kitMinWidth"]) || DEFAULT_MIN_COLUMN_WIDTH,
    max: Number(cell.dataset["kitMaxWidth"]) || DEFAULT_MAX_COLUMN_WIDTH,
  });
  const clampTo = (cell: HTMLTableCellElement, width: number): number => {
    const { min, max } = limitsOf(cell);
    return Math.min(max, Math.max(min, width));
  };
  const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);
  // The columns that share the spare width, by index, with their shares:
  // the header cells with `fill`. Without any, the last column takes it.
  const fillersOf = (cells: HTMLTableCellElement[]): Map<number, number> => {
    const fillers = new Map<number, number>();
    cells.forEach((cell, i) => {
      const fill = cell.dataset["kitFill"];
      if (fill !== undefined) fillers.set(i, Number(fill) > 0 ? Number(fill) : 1);
    });
    return fillers;
  };
  // Whether the table still needs sizing: it was never sized, which a table
  // whose only columns fill needs too, or a column that does not fill, and so
  // needs a width of its own, still has none.
  const unsized = (cells: HTMLTableCellElement[]): boolean => {
    if (cells.length === 0) return false;
    const fillers = fillersOf(cells);
    return !sized || cells.some((cell, i) => !fillers.has(i) && !widths.has(keyOf(cell)));
  };
  // The width a table has inside its wrapper's padding.
  const innerWidth = (wrapper: HTMLElement): number => {
    const style = getComputedStyle(wrapper);
    return wrapper.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  };

  const copyTable = () => measureForm?.querySelector("table") ?? undefined;
  const copyCells = (): HTMLTableCellElement[] =>
    Array.from(copyTable()?.tHead?.rows[0]?.cells ?? []);

  const explicit = (cell: HTMLTableCellElement): number | undefined =>
    cell.dataset["kitWidth"] ? Number(cell.dataset["kitWidth"]) : undefined;

  // Give every column without a width one: the header's `width`, or its
  // share of the copy's width under automatic layout, the columns with
  // widths keeping theirs. A refit, for a new table width, sizes every
  // column a person did not choose again. With filling columns, which stand
  // at their minimums here, the other columns take their content's width
  // when that leaves the filling columns room, so all the spare width goes
  // to them. Measured widths include padding and borders; pinned cells use
  // border-box sizing, so they become the final widths.
  function sizeColumns(refit: boolean): void {
    const cells = copyCells();
    const table = copyTable();
    // A hidden table (a closed <details>, an inactive tab) has no width to
    // measure against yet; the resize when it appears sizes it. An empty
    // list waits for rows.
    if (!table || cells.length === 0 || items.length === 0 || measureWidth === 0) return;
    columns = headerCells().length;
    const fillers = fillersOf(cells);
    const resize = (key: string) => !widths.has(key) || (refit && !chosen.has(key));
    cells.forEach((cell, i) => {
      const key = keyOf(cell);
      const known = fillers.has(i)
        ? limitsOf(cell).min
        : resize(key)
          ? explicit(cell)
          : widths.get(key);
      if (known === undefined) return;
      cell.style.boxSizing = "border-box";
      cell.style.width = `${known}px`;
    });
    const zoom = cssZoom(table);
    const measure = () => cells.map((cell) => cell.getBoundingClientRect().width / zoom);
    let measured: number[] | undefined;
    if (fillers.size > 0) {
      table.style.width = "max-content";
      const natural = measure();
      table.style.width = "";
      // Each column needs the width it will get, not its content's: a
      // filling column its minimum, the others their stored or set width,
      // or their content's width within their limits. Their text breaks to
      // fit in the live table.
      const needed = sum(
        cells.map((cell, i) =>
          fillers.has(i)
            ? limitsOf(cell).min
            : resize(keyOf(cell))
              ? clampTo(cell, explicit(cell) ?? natural[i]!)
              : widths.get(keyOf(cell))!,
        ),
      );
      if (needed <= innerWidth(table.parentElement!)) measured = natural;
    }
    measured ??= measure();
    cells.forEach((cell, i) => {
      const key = keyOf(cell);
      if (!fillers.has(i) && resize(key))
        widths.set(key, clampTo(cell, explicit(cell) ?? measured[i]!));
    });
    sized = true;
    sizedFor = measureWidth;
    applyWidths();
  }

  // After the wrapper changes width, the columns nobody chose are sized
  // again; otherwise the stored widths are shown again, the filling or last
  // column taking the rest. A hidden table (width 0) keeps its widths for
  // when it shows again. An empty table has no rows to measure: it shows
  // its stored widths in the new width, and the refit waits for rows
  // (`syncRows`). A wrapper back at the width the columns were sized for
  // needs no refit any more.
  function followWidth(): void {
    const width = body?.parentElement?.parentElement?.parentElement?.offsetWidth ?? 0;
    const cells = headerCells();
    const fillers = fillersOf(cells);
    if (width > 0) {
      refitting =
        width !== sizedFor && cells.some((cell, i) => !fillers.has(i) && !chosen.has(keyOf(cell)));
    }
    if (!refitting || !requestSizing()) applyWidths();
  }

  // A header's `width` changed after the columns were sized. A column nobody
  // chose takes the new width; one left without a width is measured again.
  function followHeaderWidth(cell: HTMLTableCellElement): void {
    const key = keyOf(cell);
    if (chosen.has(key)) return;
    const width = explicit(cell);
    if (width === undefined) widths.delete(key);
    else widths.set(key, clampTo(cell, width));
  }

  // Show the stored widths in fixed layout. Filling columns share what the
  // others leave in the wrapper, each at least its minimum. Without one, the
  // last column takes the rest when the widths add up to less than the
  // wrapper, so the table still fills it. When the widths add up to more,
  // the table is wider and scrolls sideways.
  function applyWidths(): void {
    const table = body?.parentElement;
    const wrapper = table?.parentElement;
    const cells = headerCells();
    if (!table || !wrapper || cells.length === 0) return;
    const available = innerWidth(wrapper);
    const fillers = fillersOf(cells);
    // A filling column needs no width of its own. One nobody chose drops the
    // automatic width it had, which no refit keeps current, so it is
    // measured afresh if it stops filling.
    for (const i of fillers.keys()) {
      if (!chosen.has(keyOf(cells[i]!))) widths.delete(keyOf(cells[i]!));
    }
    shown = cells.map((cell, i) =>
      fillers.has(i) ? 0 : (widths.get(keyOf(cell)) ?? clampTo(cell, 100)),
    );
    const total = sum(shown);
    if (fillers.size > 0) {
      const filling = [...fillers];
      const shared = shareSpare(
        filling.map(([i, share]) => ({ share, min: limitsOf(cells[i]!).min })),
        available - total,
      );
      filling.forEach(([i], k) => (shown[i] = shared[k]!));
    } else if (total < available) shown[shown.length - 1]! += available - total;
    cells.forEach((cell, i) => {
      cell.style.boxSizing = "border-box";
      cell.style.width = `${shown[i]}px`;
    });
    table.style.tableLayout = "fixed";
    table.style.width = `${sum(shown)}px`;
    if (!table.classList.contains(PINNED)) table.classList.add(PINNED);
    sizingVersion += 1;
  }

  // A person set a column's width: it keeps that width through refits, and
  // the app hears which column it was.
  function choose(cell: HTMLTableCellElement, width: number): void {
    const column = keyOf(cell);
    chosen.add(column);
    widths.set(column, width);
    applyWidths();
    oncolumnresize?.({ column, index: cell.cellIndex, width });
  }

  // Fit a column to its widest content among the copy's rows: laid out at
  // its natural width, the column's header cell is as wide as its widest
  // cell.
  function measureFit(column: number): void {
    const table = copyTable();
    const cell = copyCells()[column];
    const live = headerCells()[column];
    if (!table || !cell || !live) return;
    table.style.width = "max-content";
    choose(live, clampTo(cell, cell.getBoundingClientRect().width / cssZoom(table)));
  }

  // Where a drag or key press started: the shown width it adds to, the
  // stored width it is compared with, and whether a person had already
  // chosen the column's width.
  let resizeBase = 0;
  let resizeFrom: number | undefined;
  let resizeWasChosen = false;
  // How far the drag or key press has moved, before any clamping.
  let resizeDelta = 0;
  const sizingApi: ColumnSizing = {
    get version() {
      return sizingVersion;
    },
    width: (cell) => (sized ? shown[cell.cellIndex] : undefined),
    limits: limitsOf,
    resizeStart: (cell) => {
      resizeBase = shown[cell.cellIndex] ?? 0;
      resizeFrom = widths.get(keyOf(cell));
      resizeWasChosen = chosen.has(keyOf(cell));
      resizeDelta = 0;
    },
    resize: (cell, delta) => {
      // A drag in progress is a person's choice, which a refit keeps.
      chosen.add(keyOf(cell));
      resizeDelta = delta;
      widths.set(keyOf(cell), clampTo(cell, resizeBase + delta));
      applyWidths();
    },
    resizeEnd: (cell) => {
      const key = keyOf(cell);
      const width = widths.get(key);
      // A drag back to where it started, or an arrow key at the column's
      // limit, changed nothing and reports nothing. The column keeps the
      // width it had, not the wider one a stretched last column showed,
      // which may be past its maxWidth.
      if (
        width === undefined ||
        resizeDelta === 0 ||
        width === resizeFrom ||
        width === resizeBase
      ) {
        if (resizeFrom === undefined) widths.delete(key);
        else widths.set(key, resizeFrom);
        if (!resizeWasChosen) chosen.delete(key);
        applyWidths();
        return;
      }
      choose(cell, width);
    },
    fit: (cell) => {
      const content = fitColumn?.(cell.cellIndex);
      if (content !== undefined) {
        const style = getComputedStyle(cell);
        const frame =
          parseFloat(style.paddingLeft) +
          parseFloat(style.paddingRight) +
          parseFloat(style.borderLeftWidth) +
          parseFloat(style.borderRightWidth);
        choose(cell, clampTo(cell, content + frame));
        return;
      }
      fitting = cell.cellIndex;
      requestSizing();
    },
  };
  setContext(columnSizingContext, sizingApi);

  // Each rendered row is observed, so any row changing height, even when
  // another changes by the opposite amount and the body keeps its size,
  // measures the rows again. Rows are measured in the observer's callback,
  // which the browser runs after it lays out a frame, so reading their
  // positions there costs no layout of its own. Reading them as soon as they
  // render would make the browser lay out the whole page early, and again
  // for the frame.
  let rowObserver: ResizeObserver | undefined;
  let watched = new Set<Element>();
  function watchRows(rows: HTMLTableRowElement[], start: number): void {
    if (!rowObserver) return;
    const next = new Set<Element>(rows);
    for (const el of watched) if (!next.has(el)) rowObserver.unobserve(el);
    rows.forEach((tr, i) => {
      // A row this observer watches at the index it was measured at needs
      // nothing. A new observer, after the scroller changes, watches none.
      if (watched.has(tr) && measuredAt.get(tr) === measured.keyOf(start + i)) return;
      // observe() ignores a row that is already observed.
      if (watched.has(tr)) rowObserver!.unobserve(tr);
      rowObserver!.observe(tr);
    });
    watched = next;
  }

  // New heights of rendered rows change nothing on screen until they move
  // which rows the window holds, since the spacers stand in only for rows
  // outside it. Moving the window resizes the table and the boxes observed
  // around it, and doing that inside an observer's callback would leave
  // their reports undelivered (a "ResizeObserver loop" error), so the move
  // waits for the next frame, before its layout. Rows on screen already show
  // at their real heights; only the overscan rows change a frame later.
  let applyFrame = 0;
  function applyHeights(): void {
    cancelAnimationFrame(applyFrame);
    applyFrame = 0;
    measureVersion += 1;
    schedulePendingReveal();
  }

  const dataRows = (): HTMLTableRowElement[] =>
    Array.from(body?.rows ?? []).filter((tr) => !tr.classList.contains(SPACER));

  // Number the rendered rows for assistive technology, which only sees
  // those, and watch them for measuring. It reads no layout, except to size
  // columns that have no width yet.
  function syncRows(): void {
    if (!body) return;
    syncGrid();
    // An empty table shows only the `empty` row, which neither measures a
    // data row nor should decide the column widths.
    if (items.length === 0) return watchRows([], 0);
    const rows = dataRows();
    const start = slice.start;
    rows.forEach((tr, i) => setAttribute(tr, "aria-rowindex", String(start + i + 2)));
    // Rows of a fixed height need no measuring.
    watchRows(fixedHeight === undefined ? rows : [], start);
    // Size any column still without a width, until it has one: a column
    // added while the list was empty or the table hidden is sized once rows
    // render or the table appears. A refit that found the list empty runs
    // now that rows are back.
    if (refitting || unsized(headerCells())) requestSizing();
    if (pendingReveal !== null) schedulePendingReveal();
  }

  function browserAnchorsScroll(el: HTMLElement): boolean {
    if (typeof CSS === "undefined" || !CSS.supports("overflow-anchor", "auto")) return false;
    if (getComputedStyle(el).overflowAnchor === "none") return false;
    if (el === document.scrollingElement && document.body) {
      if (getComputedStyle(document.body).overflowAnchor === "none") return false;
    }
    return true;
  }

  let syncScrollerFn: (() => boolean) | undefined;

  // Read rendered row heights, from the gap between consecutive row tops so
  // collapsed borders are counted once. Returns whether any height changed and
  // the height delta of rows starting above the scroller's visible top edge
  // (used to keep the viewport steady when scroll anchoring is unavailable).
  function measureRows(): { changed: boolean; scrollDelta: number } {
    if (!body || items.length === 0 || fixedHeight !== undefined) {
      return { changed: false, scrollDelta: 0 };
    }
    const rows = dataRows();
    if (rows.length === 0) return { changed: false, scrollDelta: 0 };
    const start = slice.start;
    const bodyZoom = cssZoom(body);
    const tops = rows.map((tr) => tr.getBoundingClientRect().top / bodyZoom);
    const estimate = estimateRowHeight > 0 ? estimateRowHeight : 1;
    let visibleTop = 0;
    if (scroller && scroller !== document.scrollingElement) {
      const scrollerZoom = cssZoom(scroller);
      visibleTop =
        (scroller.getBoundingClientRect().top + scroller.clientTop * scrollerZoom) / bodyZoom;
    }
    let changed = false;
    let scrollDelta = 0;
    rows.forEach((tr, i) => {
      const index = start + i;
      measuredAt.set(tr, measured.keyOf(index));
      const next = tops[i + 1];
      const h = next === undefined ? tr.getBoundingClientRect().height / bodyZoom : next - tops[i]!;
      if (h > 0) {
        const prev = measured.get(index) ?? estimate;
        if (measured.set(index, h)) {
          changed = true;
          if (scroller && scroller.scrollTop > 0 && tops[i]! - scrollDelta < visibleTop - 0.5) {
            scrollDelta += h - prev;
          }
        }
      }
    });
    return { changed, scrollDelta };
  }

  $effect(() => {
    void slice;
    untrack(syncRows);
  });

  /** Measure the rows and recompute which are visible. Call it after a
   * layout change that neither scrolls nor resizes the scroller, such as
   * content above the table collapsing. */
  export function refresh(): void {
    syncScrollerFn?.();
    syncRows();
    if (measureRows().changed) applyHeights();
    updateWindow();
  }

  /** Place a row using measured heights and estimates for unmeasured rows.
   * placeList repeats this step as measurements settle. */
  export function scrollToIndex(index: number, offset = 0): void {
    if (!body || !scroller || items.length === 0) return;
    const i = Math.min(Math.max(0, index), items.length - 1);
    const bodyZoom = cssZoom(body);
    const scrollerZoom = cssZoom(scroller);
    const boxTop =
      scroller === document.scrollingElement ? 0 : scroller.getBoundingClientRect().top / bodyZoom;
    const row = dataRows()[i - slice.start];
    const top =
      row !== undefined
        ? row.getBoundingClientRect().top / bodyZoom
        : body.getBoundingClientRect().top / bodyZoom + offsetOf(i);
    scroller.scrollTop += ((top - boxTop - offset) * bodyZoom) / scrollerZoom;
    updateWindow();
  }

  // ---- Keyboard grid ----

  const tableGrid: TableGrid = {
    get grid() {
      return grid;
    },
  };
  setContext(tableGridContext, tableGrid);

  // Interactive content in a row keeps its own pointer and keys.
  const INTERACTIVE =
    "a[href], button, input, select, textarea, label, summary, [contenteditable]:not([contenteditable='false']), [role='button'], [role='link'], [role='checkbox'], [role='menuitem'], [tabindex]:not([tabindex='-1'])";

  // Focus buttons and checkboxes directly. Editors need the arrow keys, so
  // navigate to their cell first and let Enter move focus inside.
  const HEADER_CONTROL =
    "a[href], button:not(.kit-split-resize-handle), input, select, textarea, [role='button'], [role='checkbox']";
  const HEADER_EDITOR =
    "input:not([type='checkbox'], [type='button'], [type='submit'], [type='reset']), textarea, select";

  // A row the app rendered without an id gets one while active, so
  // aria-activedescendant can name it. The mark tells those ids apart from the
  // app's own, which a row keeps.
  const OWN_ID = "data-kit-row-id";

  function toggleAttribute(el: Element, name: string, on: boolean): void {
    if (el.hasAttribute(name) !== on) el.toggleAttribute(name, on);
  }

  function ensureId(el: Element, id: string): string {
    if (!el.id || el.hasAttribute(OWN_ID)) {
      setAttribute(el, "id", id);
      setAttribute(el, OWN_ID, "");
    }
    return el.id;
  }

  function clearOwnId(el: Element): void {
    if (!el.hasAttribute(OWN_ID)) return;
    el.removeAttribute("id");
    el.removeAttribute(OWN_ID);
  }

  // The id aria-activedescendant names: the active row's, while it is
  // rendered. The template sets the attribute, so it survives the table's
  // other attributes changing; setting it directly would not, since the
  // template rewrites the attributes it passes whenever any of them changes.
  let activeId = $state<string | undefined>();

  // Mark the active row and point aria-activedescendant at it while rendered.
  // Only the active row gets a synthetic id; an active row scrolled out of the
  // window is named again when it comes back.
  function syncGrid(): void {
    if (!body) return;
    const rows = dataRows();
    let id: string | undefined;
    const start = slice.start;
    rows.forEach((tr, i) => {
      const active = grid && start + i === activeIndex;
      toggleAttribute(tr, "data-kit-active", active);
      if (active) {
        id = ensureId(tr, `${uid}-row-${start + i}`);
      } else {
        clearOwnId(tr);
      }
    });
    activeId = id;
  }

  $effect(() => {
    void grid;
    void activeIndex;
    untrack(syncGrid);
  });

  // A list that shrinks past the active row makes its last row active.
  $effect(() => {
    if (activeIndex >= items.length) activeIndex = items.length - 1;
  });

  let lastRangeStart = -1;
  let lastRangeEnd = -1;
  $effect(() => {
    const { start, end } = slice;
    if (start === lastRangeStart && end === lastRangeEnd) return;
    lastRangeStart = start;
    lastRangeEnd = end;
    untrack(() => onrangechange?.(start, end));
  });

  // The part of the scroller's view that shows rows, in body's unzoomed CSS
  // coordinates: below the sticky header. While the header is stuck in view,
  // use its actual bottom edge; otherwise account for where it will stick
  // (view top plus any positive sticky offset).
  function rowArea(): { top: number; bottom: number } | undefined {
    if (!body || !scroller) return undefined;
    const bodyZoom = cssZoom(body);
    let top = 0;
    let bottom = window.innerHeight / bodyZoom;
    if (scroller !== document.scrollingElement) {
      const scrollerZoom = cssZoom(scroller);
      top = (scroller.getBoundingClientRect().top + scroller.clientTop * scrollerZoom) / bodyZoom;
      bottom = top + (scroller.clientHeight * scrollerZoom) / bodyZoom;
    }
    const table = body.parentElement as HTMLTableElement;
    const head = table.tHead;
    if (stickyHeader && head) {
      const headBox = head.getBoundingClientRect();
      const headTop = headBox.top / bodyZoom;
      const headBottom = headBox.bottom / bodyZoom;
      const headHeight = headBox.height / bodyZoom;
      const tableTop = table.getBoundingClientRect().top / bodyZoom;
      if (headTop > tableTop + 0.5 && headBottom > top && headTop < bottom) {
        top = Math.max(top, headBottom);
      } else {
        const stickyTop = parseFloat(getComputedStyle(head).top) || 0;
        top += Math.max(0, stickyTop) + headHeight;
      }
    }
    return { top, bottom };
  }

  // Scroll the least distance that shows row `index` whole, or its top when
  // it is taller than the view. Returns how far the rows scrolled.
  function reveal(index: number): number {
    const area = rowArea();
    if (!area || !body || !scroller) return 0;
    const bodyZoom = cssZoom(body);
    const scrollerZoom = cssZoom(scroller);
    const tr = dataRows()[index - slice.start];
    const box = tr?.getBoundingClientRect();
    const top = box
      ? box.top / bodyZoom
      : body.getBoundingClientRect().top / bodyZoom + offsetOf(index);
    const bottom = box ? box.bottom / bodyZoom : top + offsetOf(index + 1) - offsetOf(index);
    let delta = 0;
    if (top < area.top) delta = top - area.top;
    else if (bottom > area.bottom) delta = Math.min(bottom - area.bottom, top - area.top);
    const before = scroller.scrollTop;
    if (delta !== 0) scroller.scrollTop += (delta * bodyZoom) / scrollerZoom;
    if (tr) scrollRowIntoAncestors(tr, scroller);
    updateWindow();
    return scroller.scrollTop - before;
  }

  // A row is placed again each frame until it has stayed put for a few
  // frames. A row moved to before it rendered was placed by estimated
  // heights, and content above a table the page scrolls, such as another
  // virtual list measuring its rows, can change height a frame or two after
  // the scroll and push the row out of view, whatever its own height. User
  // input or an external scroll cancels it.
  const SETTLE_INPUTS = ["wheel", "touchstart", "pointerdown"] as const;
  let pendingReveal: number | null = null;
  let pendingScrollTop = 0;
  let pendingPasses = 0;
  let pendingSteady = 0;
  let pendingFrame = 0;

  function clearPendingReveal(): void {
    cancelAnimationFrame(pendingFrame);
    pendingFrame = 0;
    if (pendingReveal === null) return;
    pendingReveal = null;
    for (const input of SETTLE_INPUTS) window.removeEventListener(input, clearPendingReveal, true);
  }

  function schedulePendingReveal(): void {
    if (pendingReveal === null || pendingFrame !== 0) return;
    pendingFrame = requestAnimationFrame(() => {
      pendingFrame = 0;
      if (pendingReveal === null || activeIndex !== pendingReveal || !body || !scroller) {
        clearPendingReveal();
        return;
      }
      if (Math.abs(scroller.scrollTop - pendingScrollTop) > 1) {
        clearPendingReveal();
        return;
      }
      const target = pendingReveal;
      const moved = reveal(target);
      pendingScrollTop = scroller.scrollTop;
      pendingPasses += 1;
      const rendered = dataRows()[target - slice.start] !== undefined;
      const isMeasured = fixedHeight !== undefined || measured.get(target) !== undefined;
      pendingSteady = rendered && isMeasured && Math.abs(moved) < 1 ? pendingSteady + 1 : 0;
      if (pendingSteady >= 3 || pendingPasses >= 12) clearPendingReveal();
      else schedulePendingReveal();
    });
  }

  function startPendingReveal(index: number): void {
    clearPendingReveal();
    if (!scroller) return;
    pendingReveal = index;
    pendingScrollTop = scroller.scrollTop;
    pendingPasses = 0;
    pendingSteady = 0;
    for (const input of SETTLE_INPUTS) {
      window.addEventListener(input, clearPendingReveal, { capture: true, passive: true });
    }
    schedulePendingReveal();
  }

  /** Make row `index` active and scroll it into view, as the arrow keys do. */
  export function moveTo(index: number): void {
    if (items.length === 0) return;
    clearPendingReveal();
    const target = Math.min(Math.max(0, index), items.length - 1);
    activeIndex = target;
    reveal(target);
    startPendingReveal(target);
  }

  /** Move keyboard focus to the table. */
  export function focus(options?: FocusOptions): void {
    (body?.parentElement as HTMLTableElement | undefined)?.focus(options);
  }

  // Rows a Page Up or Page Down moves by: those that fit in the view.
  function pageRows(): number {
    const area = rowArea();
    const height = fixedHeight ?? measured.get(Math.max(0, activeIndex)) ?? estimateRowHeight;
    if (!area) return 1;
    return Math.max(1, Math.floor((area.bottom - area.top) / Math.max(1, height)));
  }

  function headerTarget(cell: HTMLTableCellElement): HTMLElement {
    const control = cell.querySelector<HTMLElement>(HEADER_CONTROL);
    if (control && !control.matches(":disabled") && !control.matches(HEADER_EDITOR)) return control;
    setAttribute(cell, "tabindex", "-1");
    return cell;
  }

  function focusHeader(cell: HTMLTableCellElement | undefined): void {
    if (!cell) return;
    headerTarget(cell).focus({ preventScroll: true });
    cell.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  function headerKey(event: KeyboardEvent, table: HTMLTableElement, target: HTMLElement): void {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    const cell = target.closest("th");
    if (!cell) return;
    const cells = headerCells();
    const col = cells.indexOf(cell);
    if (col < 0) return;
    if (target.matches(HEADER_EDITOR)) {
      if (event.key === "Escape" && !isComposingKey(event)) {
        event.preventDefault();
        focusHeader(cell);
      }
      return;
    }
    const last = cells.length - 1;
    switch (event.key) {
      case "ArrowLeft":
      case "ArrowRight": {
        const step = event.key === "ArrowLeft" ? -1 : 1;
        if (event.shiftKey) {
          // Resize as the column's handle does from the keyboard.
          if (cell.querySelector(".kit-split-resize-handle")) {
            sizingApi.resizeStart(cell);
            sizingApi.resize(cell, step * 24);
            sizingApi.resizeEnd(cell);
            cell.scrollIntoView({ block: "nearest", inline: "nearest" });
          }
        } else {
          focusHeader(cells[Math.min(last, Math.max(0, col + step))]);
        }
        break;
      }
      case "Home":
        if (event.shiftKey) return;
        focusHeader(cells[0]);
        break;
      case "End":
        if (event.shiftKey) return;
        focusHeader(cells[last]);
        break;
      case "ArrowDown":
        if (event.shiftKey) return;
        table.focus({ preventScroll: true });
        if (items.length > 0) moveTo(Math.max(0, activeIndex));
        break;
      case "ArrowUp":
        if (event.shiftKey) return;
        // The header is the first row.
        break;
      case "Enter":
        if (event.shiftKey) {
          if (!cell.querySelector(".kit-split-resize-handle")) return;
          sizingApi.fit(cell);
        } else {
          if (target !== cell) return;
          const editor = cell.querySelector<HTMLElement>(HEADER_EDITOR);
          if (!editor) return;
          editor.focus({ preventScroll: true });
        }
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  function handleKeydown(event: KeyboardEvent & { currentTarget: EventTarget & HTMLTableElement }) {
    if (!grid) {
      onkeydown?.(event);
      return;
    }
    const table = event.currentTarget;
    const target = event.target as HTMLElement | null;
    const head = table.tHead;
    if (head && target && head.contains(target)) {
      headerKey(event, table, target);
      return;
    }
    // Interactive content inside a row keeps its own keys.
    if (target !== table) return;
    onkeydown?.(event);
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    const last = items.length - 1;
    const current = Math.min(Math.max(-1, activeIndex), last);
    let next: number;
    switch (event.key) {
      case "ArrowDown":
        next = Math.min(last, current + 1);
        break;
      case "ArrowUp":
        if (current === 0 || (last < 0 && headerCells().length > 0)) {
          event.preventDefault();
          focusHeader(headerCells()[0]);
          return;
        }
        next = Math.max(0, current - 1);
        break;
      case "PageDown":
        next = Math.min(last, Math.max(0, current) + pageRows());
        break;
      case "PageUp":
        next = Math.max(0, current - pageRows());
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = last;
        break;
      case "Enter":
        if (current < 0) return;
        event.preventDefault();
        onactivate?.(items[current]!, current);
        return;
      default:
        return;
    }
    event.preventDefault();
    if (last >= 0) moveTo(next);
  }

  // Pressing a row makes it active and focuses the table without scrolling,
  // which would move the row from under the pointer before the click.
  function handlePointerdown(
    event: PointerEvent & { currentTarget: EventTarget & HTMLTableElement },
  ) {
    rest.onpointerdown?.(event);
    if (!grid || !body || event.defaultPrevented) return;
    const target = event.target as Element;
    // A table inside a cell has rows of its own.
    let tr = target.closest("tr");
    while (tr && tr.parentElement !== body) tr = tr.parentElement?.closest("tr") ?? null;
    if (!tr || tr.classList.contains(SPACER)) return;
    // Only controls inside the row count: the table itself takes focus too.
    const control = target.closest(INTERACTIVE);
    if (control && tr.contains(control)) return;
    const index = dataRows().indexOf(tr);
    if (index < 0) return;
    activeIndex = slice.start + index;
    event.currentTarget.focus({ preventScroll: true });
  }

  function track(spacer: HTMLTableRowElement) {
    body = spacer.parentElement as HTMLTableSectionElement;
    const viewportEl = body.parentElement!.parentElement as HTMLElement;
    const frame = viewportEl.parentElement;
    const resolveScroller = (): HTMLElement =>
      scroll === "self" ? viewportEl : (scrollElement?.() ?? untrack(() => scrollerOf(viewportEl)));
    let currentScroller: HTMLElement | undefined;
    let target: HTMLElement | Window | undefined;
    let customObservedScroller: HTMLElement | undefined;
    const scrolled = () => {
      followEnd();
      updateWindow();
    };
    let frameId = 0;
    const resized = () => {
      syncScroller();
      if (sized) followWidth();
      refresh();
    };
    const schedule = () => {
      if (frameId === 0)
        frameId = requestAnimationFrame(() => {
          frameId = 0;
          resized();
        });
    };
    // The scroller's size decides how many rows show; the viewport/frame width
    // decides the pinned columns, and ancestors resizing can change which
    // element scrolls a page-scrolled table.
    const sizes = new ResizeObserver(schedule);
    const observedBase = new Set<Element>();
    const observeBase = (el: Element | null | undefined) => {
      if (!el || observedBase.has(el)) return;
      observedBase.add(el);
      sizes.observe(el);
    };
    observeBase(viewportEl);
    observeBase(frame);
    if (scroll === "page") {
      for (
        let parent = parentInComposedTree(viewportEl);
        parent && parent !== document.documentElement;
        parent = parentInComposedTree(parent)
      ) {
        observeBase(parent);
      }
    }
    const syncScroller = (): boolean => {
      const next = resolveScroller();
      if (next === currentScroller) return false;
      target?.removeEventListener("scroll", scrolled);
      if (customObservedScroller) {
        sizes.unobserve(customObservedScroller);
        customObservedScroller = undefined;
      }
      currentScroller = next;
      scroller = next;
      target = next === document.scrollingElement ? window : next;
      target.addEventListener("scroll", scrolled, { passive: true });
      if (next !== document.scrollingElement && !observedBase.has(next)) {
        sizes.observe(next);
        customObservedScroller = next;
      }
      return true;
    };
    syncScrollerFn = syncScroller;
    syncScroller();
    const fontsLoaded = () => {
      // New font metrics can leave the wrapper's width unchanged. Invalidate
      // automatic widths so they refit now, or when a hidden table appears.
      sizedFor = 0;
      resized();
    };
    untrack(updateWindow);
    // Catch an ancestor that becomes the scroller without resizing (for
    // example toggling overflow-y on a fixed-height box) as soon as it scrolls.
    const onCapturedScroll = (event: Event) => {
      if (scroll === "self") return;
      if (event.target === currentScroller) return;
      if (event.target instanceof Node && isComposedAncestor(event.target, viewportEl)) {
        if (syncScroller()) scrolled();
      }
    };
    const rootNode = viewportEl.getRootNode();
    document.addEventListener("scroll", onCapturedScroll, { capture: true, passive: true });
    if (rootNode instanceof ShadowRoot) {
      rootNode.addEventListener("scroll", onCapturedScroll, { capture: true, passive: true });
    }
    window.addEventListener("resize", resized);
    document.fonts?.addEventListener("loadingdone", fontsLoaded);
    rowObserver = new ResizeObserver(() => {
      const { changed, scrollDelta } = measureRows();
      if (
        scrollDelta !== 0 &&
        body &&
        scroller &&
        !heldAtEnd &&
        pendingReveal === null &&
        !browserAnchorsScroll(scroller)
      ) {
        const bodyZoom = cssZoom(body);
        const scrollerZoom = cssZoom(scroller);
        scroller.scrollTop += (scrollDelta * bodyZoom) / scrollerZoom;
        updateWindow();
      }
      if (pendingReveal !== null) schedulePendingReveal();
      if (changed && heldAtEnd) holdEnd();
      if (scroller) measuredHeight = scroller.scrollHeight;
      if (!changed || applyFrame !== 0) return;
      const next = windowOf();
      if (next.start !== slice.start || next.end !== slice.end)
        applyFrame = requestAnimationFrame(applyHeights);
    });
    // Adding or removing a column changes neither the rows nor the sizes
    // observed above, but the pinned widths and spacer colspans must follow.
    // So must the spare width when a column takes or gives up `fill`; a
    // separate observer watches the cells' attributes, since watching the
    // header's whole subtree would also report every sort icon and resize
    // handle.
    const headerRow = (body.parentElement as HTMLTableElement).tHead?.rows[0];
    // A header's `width` changing after sizing is followed the same way.
    const headerChanged = (records: MutationRecord[]) => {
      for (const record of records) {
        if (
          record.attributeName === "data-kit-width" &&
          record.target instanceof HTMLTableCellElement
        )
          followHeaderWidth(record.target);
      }
      columns = Math.max(1, headerRow?.cells.length ?? 1);
      if (!unsized(headerCells())) applyWidths();
      syncRows();
    };
    const columnsChanged = new MutationObserver(headerChanged);
    const cellsChanged = new MutationObserver(headerChanged);
    if (headerRow) {
      columnsChanged.observe(headerRow, { childList: true });
      cellsChanged.observe(headerRow, {
        subtree: true,
        attributeFilter: ["data-kit-width", "data-kit-fill"],
      });
    }
    return () => {
      cancelAnimationFrame(frameId);
      cancelAnimationFrame(applyFrame);
      applyFrame = 0;
      cancelAnimationFrame(holdFrame);
      holdFrame = 0;
      heldAtEnd = false;
      heldTop = -1;
      measuredHeight = Infinity;
      clearPendingReveal();
      if (syncScrollerFn === syncScroller) syncScrollerFn = undefined;
      target?.removeEventListener("scroll", scrolled);
      document.removeEventListener("scroll", onCapturedScroll, true);
      if (rootNode instanceof ShadowRoot) {
        rootNode.removeEventListener("scroll", onCapturedScroll, true);
      }
      window.removeEventListener("resize", resized);
      document.fonts?.removeEventListener("loadingdone", fontsLoaded);
      sizes.disconnect();
      columnsChanged.disconnect();
      cellsChanged.disconnect();
      rowObserver?.disconnect();
      rowObserver = undefined;
      watched = new Set();
      body = undefined;
      scroller = undefined;
    };
  }
</script>

<!-- Spacers stand in for the rows that are not rendered. Inline styles keep
     row styling (padding, borders, stripes, hover) from Table or the app off
     them. -->
<Table
  {...rest}
  {header}
  {scroll}
  {stickyHeader}
  {zebra}
  {unsorted}
  class={className}
  role={grid ? "grid" : rest.role}
  tabindex={grid ? (rest.tabindex ?? 0) : rest.tabindex}
  aria-activedescendant={grid ? activeId : rest["aria-activedescendant"]}
  aria-rowcount={rowCount === -1 ? -1 : (rowCount ?? items.length) + 1}
  onkeydown={handleKeydown}
  onpointerdown={handlePointerdown}
>
  <tr class={SPACER} aria-hidden="true" style={SPACER_ROW} {@attach track}>
    <td colspan={columns} style={SPACER_CELL} style:height="{slice.topPad}px"></td>
  </tr>
  {#if parityPad}
    <tr class={SPACER} aria-hidden="true" style={SPACER_ROW}></tr>
  {/if}
  {#each items.slice(slice.start, slice.end) as item, i (rowKeyOf(item, slice.start + i))}
    {@render row(item, slice.start + i, grid && slice.start + i === activeIndex)}
  {/each}
  <!-- Only a table with no items is empty; a window scrolled out of view
       renders no rows, not the empty row. -->
  {#if items.length === 0}
    {@render empty?.()}
  {/if}
  <!-- Never a scroll anchor: at the very end of the list the anchor would be
       this spacer, and rows appended above it would push it, and the view
       with it, down past them, loading page after page. -->
  <tr class={SPACER} aria-hidden="true" style="{SPACER_ROW} overflow-anchor: none;">
    <td colspan={columns} style={SPACER_CELL} style:height="{bottomPad}px"></td>
  </tr>
</Table>
{#if sampling}
  <form
    bind:this={measureForm}
    class="kit-virtual-table__measure"
    aria-hidden="true"
    inert
    style:width="{measureWidth}px"
  >
    <Table {header} {zebra} {unsorted} stickyHeader={false} class={className}>
      {#each measuredRows as index (rowKeyOf(items[index]!, index))}
        {@render row(items[index]!, index, false)}
      {/each}
    </Table>
  </form>
{/if}

<style>
  /* A pinned column no longer widens for a long value that scrolls in
   * later, so its text breaks anywhere rather than spilling into the next
   * cell. */
  :global(.kit-virtual-table--pinned td) {
    overflow-wrap: anywhere;
  }

  /* A grid's active row is tinted like a VirtualList's active option. The tint
   * has no specificity, so any row style of the app's wins; stripes and hover
   * leave the active row to it (Table). Unsortable header cells focused via
   * keyboard take an inset focus ring inside the clipped cell. */
  :global(:where(.kit-table tbody tr[data-kit-active])) {
    background: color-mix(in srgb, var(--accent-blue) 10%, transparent);
  }

  :global(.kit-table th:focus-visible) {
    outline: var(--focus-ring);
    outline-offset: -2px;
  }

  /* The measuring copy lays out at the live table's width but takes no
   * space, never shows, and adds nothing to any scrollable area. */
  .kit-virtual-table__measure {
    position: fixed;
    top: 0;
    left: 0;
    height: 0;
    margin: 0;
    overflow: hidden;
    visibility: hidden;
    pointer-events: none;
  }
</style>

import type { Snippet } from "svelte";
import type { HTMLTableAttributes, KeyboardEventHandler } from "svelte/elements";
import { type ColumnResize } from "./table-columns.js";
declare function $$render<T>(): {
    props: Omit<HTMLTableAttributes, "children" | "class" | "onkeydown"> & {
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
    };
    exports: {
        refresh: () => void;
        scrollToIndex: (index: number, offset?: number) => void;
        moveTo: (index: number) => void;
        focus: (options?: FocusOptions) => void;
    };
    bindings: "activeIndex" | "scroller";
    slots: {};
    events: {};
};
declare class __sveltets_Render<T> {
    props(): ReturnType<typeof $$render<T>>['props'];
    events(): ReturnType<typeof $$render<T>>['events'];
    slots(): ReturnType<typeof $$render<T>>['slots'];
    bindings(): "activeIndex" | "scroller";
    exports(): {
        refresh: () => void;
        scrollToIndex: (index: number, offset?: number) => void;
        moveTo: (index: number) => void;
        focus: (options?: FocusOptions) => void;
    };
}
interface $$IsomorphicComponent {
    new <T>(options: import('svelte').ComponentConstructorOptions<ReturnType<__sveltets_Render<T>['props']>>): import('svelte').SvelteComponent<ReturnType<__sveltets_Render<T>['props']>, ReturnType<__sveltets_Render<T>['events']>, ReturnType<__sveltets_Render<T>['slots']>> & {
        $$bindings?: ReturnType<__sveltets_Render<T>['bindings']>;
    } & ReturnType<__sveltets_Render<T>['exports']>;
    <T>(internal: unknown, props: ReturnType<__sveltets_Render<T>['props']> & {}): ReturnType<__sveltets_Render<T>['exports']>;
    z_$$bindings?: ReturnType<__sveltets_Render<any>['bindings']>;
}
declare const VirtualTable: $$IsomorphicComponent;
type VirtualTable<T> = InstanceType<typeof VirtualTable<T>>;
export default VirtualTable;

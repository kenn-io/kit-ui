/**
 * Pure windowing math, separated so the slice logic is unit-testable without
 * a DOM. {@link virtualSlice} and {@link offsetOfIndex} take any height
 * function and walk the rows, or skip the walk with `fixedHeight`. VirtualList
 * and VirtualTable window on every scroll event, so rows they measure go
 * through {@link RowHeights}, which finds rows and offsets in O(log count).
 */
export interface VirtualSliceInput {
    /** Scroll offset of the viewport within the list. */
    scrollTop: number;
    /** Viewport height in px. */
    viewport: number;
    /** Total row count. */
    count: number;
    /** Extra rows rendered on each side of the visible range. */
    overscan?: number;
    /** Height of row `index` in px (fixed value, measurement, or estimate). */
    heightOf: (index: number) => number;
    /** Uniform row height in px (must be > 0). When the caller can
     * guarantee every row is exactly this tall the slice is computed in
     * O(1) and `heightOf` is never called. */
    fixedHeight?: number;
}
export interface VirtualSlice {
    /** First rendered row (inclusive). */
    start: number;
    /** One past the last rendered row (exclusive). */
    end: number;
    /** Offset of row `start` from the top of the list, in px. */
    topPad: number;
    /** Height of the entire list, in px. */
    totalHeight: number;
}
export declare function virtualSlice({ scrollTop, viewport, count, overscan, heightOf, fixedHeight, }: VirtualSliceInput): VirtualSlice;
/** Offset of a row's top edge from the top of the list. `fixedHeight`
 * carries the same uniform-height contract as in {@link VirtualSliceInput}. */
export declare function offsetOfIndex(index: number, count: number, heightOf: (index: number) => number, fixedHeight?: number): number;
/** Measured heights of a virtualized list's rows. With row keys they are
 * kept by key, so a row keeps its height when rows are inserted,
 * removed, reordered, or appended around it, and heights of rows no longer
 * in the list are dropped. Without one they are kept by index, and a new
 * items array drops them all, since an index may now name another row.
 *
 * Offsets come from a Fenwick tree over how far each measured row is from the
 * estimate, so most of it is zeros and measuring a row, finding a row's
 * offset, or finding the row at an offset each visit O(log count) nodes. */
export declare class RowHeights<T> {
    #private;
    /** Follow the list's current items. `keys` holds every row's key in
     * order, for rows that have keys; pass a new array whenever a key may have
     * changed, including after `items` changed in place (a push or splice on a
     * reactive array). Without `keys`, rows are keyed by index and only a new
     * items array counts. Returns whether every height was dropped, which
     * happens for a new array of rows keyed by index. */
    sync(items: readonly T[], keys?: readonly unknown[]): boolean;
    /** The key row `index` is measured under. */
    keyOf(index: number): unknown;
    /** Row `index`'s measured height, or undefined before it is measured. */
    get(index: number): number | undefined;
    /** Record row `index`'s height. Returns whether it changed. */
    set(index: number, height: number): boolean;
    /** The height rows count as until they are measured; must be > 0. */
    estimate(height: number): void;
    /** The offset of row `index`'s top edge from the top of the list; the
     * whole list's height for an index past its end. */
    offsetOf(index: number): number;
    /** The same window {@link virtualSlice} finds for these heights. */
    slice(scrollTop: number, viewport: number, overscan: number): VirtualSlice;
}
/** A box's vertical extent in viewport coordinates. */
export interface VerticalBounds {
    top: number;
    bottom: number;
}
/** Scroll offset and viewport height of a list body, in the body's own
 * coordinates, for virtualizing a list that does not own its scroll
 * container (VirtualTable). `bodyTop` is the body's top edge and `view` the
 * scroller's visible area (its client box, or the window for the document),
 * both in viewport coordinates. The result feeds {@link virtualSlice}. */
export declare function visibleWindow(bodyTop: number, view: VerticalBounds): {
    scrollTop: number;
    viewport: number;
};
/** Next element above `node` in the flat (composed) DOM tree, crossing slot
 * assignments and shadow roots. */
export declare function parentInComposedTree(node: Element): HTMLElement | null;
/** Whether `ancestor` is `descendant` or an ancestor of it in the composed
 * DOM tree (or the document / scrolling element that owns it). */
export declare function isComposedAncestor(ancestor: Node, descendant: Element): boolean;
/** The element that scrolls `el` vertically: its nearest ancestor in the
 * composed tree with `overflow-y` auto, scroll, or overlay that actually
 * overflows vertically, or the document's scrolling element when the page
 * scrolls instead of an unoverflowing wrapper (such as an `overflow-x: auto`
 * horizontal scroll container). Falls back to the nearest scrollable ancestor
 * when nothing overflows yet (unless `onlyOverflowing` is set). When
 * requiring overflow, check `el` itself first. */
export declare function scrollerOf(el: Element, onlyOverflowing?: boolean): HTMLElement;
/** Scroll vertically-overflowing ancestors strictly above `ownScroller` (up to
 * and including the document scroller) by the minimum vertical amount needed
 * so `rowEl` is visible on screen. Never scrolls horizontally or touches
 * `ownScroller`. */
export declare function scrollRowIntoAncestors(rowEl: Element, ownScroller: Element): void;
/** How many rows a long option list renders at first, and adds each time the
 * end of those comes near. Rows keep their natural heights, and a list this
 * short renders whole. */
export declare const ROW_BATCH = 100;
/** The number of rows to render: whole batches, up to the one that holds the
 * highlighted row, which `aria-activedescendant` has to find in the page. */
export declare function batchedRows(limit: number, activeRow: number): number;
/** Watch the end of a list half a scroll box ahead of view; inside a
 * `VirtualTable`, as soon as the end row is rendered, which is within
 * `overscan` rows of view. */
export declare function watchListEnd(node: HTMLElement, near: () => void): () => void;
/** Bring a restarted list's top into view. */
export declare function showListTop(node: HTMLElement): void;

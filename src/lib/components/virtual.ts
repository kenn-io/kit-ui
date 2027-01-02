import { cssZoom } from "../utils/css-zoom.js";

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

export function virtualSlice({
  scrollTop,
  viewport,
  count,
  overscan = 4,
  heightOf,
  fixedHeight,
}: VirtualSliceInput): VirtualSlice {
  const top = Math.max(0, scrollTop);

  if (fixedHeight !== undefined) {
    // Closed forms of the general pass below with heightOf ≡ fixedHeight:
    // start is the first row whose bottom edge passes `top`, end the first
    // whose top edge reaches the viewport bottom (both clamped to count,
    // matching the loop running off the end when scrolled past it).
    const h = fixedHeight;
    let start = Math.min(count, Math.floor(top / h));
    let end = Math.min(count, Math.ceil((top + viewport) / h));
    start = Math.max(0, start - overscan);
    end = Math.min(count, Math.max(end + overscan, start));
    return { start, end, topPad: start * h, totalHeight: count * h };
  }

  let offset = 0;
  let start = count;
  let topPad = 0;
  let end = count;
  let startFound = false;
  let endFound = false;

  for (let i = 0; i < count; i += 1) {
    const h = heightOf(i);
    if (!startFound && offset + h > top) {
      start = i;
      topPad = offset;
      startFound = true;
    }
    if (!endFound && offset >= top + viewport) {
      end = i;
      endFound = true;
    }
    offset += h;
  }

  if (!startFound) topPad = offset;

  // Overscan: widen the window so fast scrolling shows content, not blank.
  const widenedStart = Math.max(0, start - overscan);
  for (let i = widenedStart; i < start; i += 1) topPad -= heightOf(i);
  start = widenedStart;
  end = Math.min(count, Math.max(end + overscan, start));

  return { start, end, topPad, totalHeight: offset };
}

/** Offset of a row's top edge from the top of the list. `fixedHeight`
 * carries the same uniform-height contract as in {@link VirtualSliceInput}. */
export function offsetOfIndex(
  index: number,
  count: number,
  heightOf: (index: number) => number,
  fixedHeight?: number,
): number {
  const clamped = Math.min(Math.max(0, index), count);
  if (fixedHeight !== undefined) return clamped * fixedHeight;
  let offset = 0;
  for (let i = 0; i < clamped; i += 1) offset += heightOf(i);
  return offset;
}

/** Measured heights of a virtualized list's rows. With row keys they are
 * kept by key, so a row keeps its height when rows are inserted,
 * removed, reordered, or appended around it, and heights of rows no longer
 * in the list are dropped. Without one they are kept by index, and a new
 * items array drops them all, since an index may now name another row.
 *
 * Offsets come from a Fenwick tree over how far each measured row is from the
 * estimate, so most of it is zeros and measuring a row, finding a row's
 * offset, or finding the row at an offset each visit O(log count) nodes. */
export class RowHeights<T> {
  #heights = new Map<unknown, number>();
  #items: readonly T[] | undefined;
  // Every row's key, in order; undefined when rows are keyed by index.
  #keys: readonly unknown[] | undefined;

  #count = 0;
  #estimate = 1;
  // One-based: node i sums the rows (i - lowbit(i), i]. Undefined until the
  // next offset is asked for, after a change that moved rows.
  #tree: Float64Array | undefined;

  /** Follow the list's current items. `keys` holds every row's key in
   * order, for rows that have keys; pass a new array whenever a key may have
   * changed, including after `items` changed in place (a push or splice on a
   * reactive array). Without `keys`, rows are keyed by index and only a new
   * items array counts. Returns whether every height was dropped, which
   * happens for a new array of rows keyed by index. */
  sync(items: readonly T[], keys?: readonly unknown[]): boolean {
    const keyedBefore = this.#keys !== undefined;
    if (keys ? keys === this.#keys : !keyedBefore && items === this.#items) {
      // An index-keyed array can grow or shrink in place.
      if (items.length !== this.#count) {
        this.#count = items.length;
        this.#tree = undefined;
      }
      return false;
    }
    const before = this.#items;
    this.#items = items;
    this.#keys = keys;
    this.#count = items.length;
    this.#tree = undefined;
    if (keys && keyedBefore) {
      if (this.#heights.size === 0) return false;
      const live = new Set(keys);
      for (const key of this.#heights.keys()) if (!live.has(key)) this.#heights.delete(key);
      return false;
    }
    this.#heights.clear();
    return before !== undefined;
  }

  /** The key row `index` is measured under. */
  keyOf(index: number): unknown {
    return this.#keys ? this.#keys[index] : index;
  }

  /** Row `index`'s measured height, or undefined before it is measured. */
  get(index: number): number | undefined {
    return this.#heights.get(this.keyOf(index));
  }

  /** Record row `index`'s height. Returns whether it changed. */
  set(index: number, height: number): boolean {
    const key = this.keyOf(index);
    const before = this.#heights.get(key);
    if (before === height) return false;
    this.#heights.set(key, height);
    const tree = this.#tree;
    if (tree && index < this.#count) {
      const change = height - (before ?? this.#estimate);
      for (let node = index + 1; node < tree.length; node += node & -node) tree[node]! += change;
    }
    return true;
  }

  /** The height rows count as until they are measured; must be > 0. */
  estimate(height: number): void {
    if (height === this.#estimate) return;
    this.#estimate = height;
    this.#tree = undefined;
  }

  #offsets(): Float64Array {
    if (this.#tree) return this.#tree;
    const tree = new Float64Array(this.#count + 1);
    if (this.#heights.size > 0) {
      for (let i = 0; i < this.#count; i += 1) {
        const height = this.get(i);
        if (height !== undefined) tree[i + 1]! += height - this.#estimate;
        const parent = i + 1 + ((i + 1) & -(i + 1));
        if (parent < tree.length) tree[parent]! += tree[i + 1]!;
      }
    }
    this.#tree = tree;
    return tree;
  }

  /** The offset of row `index`'s top edge from the top of the list; the
   * whole list's height for an index past its end. */
  offsetOf(index: number): number {
    const tree = this.#offsets();
    // A caller's index may be fractional, and only whole ones are in the tree.
    const rows = Math.min(Math.max(0, Math.ceil(index)), this.#count);
    let offset = rows * this.#estimate;
    for (let node = rows; node > 0; node -= node & -node) offset += tree[node]!;
    return offset;
  }

  // How many rows from the top end before `offset`, or at it with `inclusive`.
  #rowsAbove(offset: number, inclusive: boolean): number {
    const tree = this.#offsets();
    let rows = 0;
    let bottom = 0;
    for (let step = 2 ** Math.floor(Math.log2(this.#count || 1)); step >= 1; step /= 2) {
      const node = rows + step;
      if (node > this.#count) continue;
      const next = bottom + step * this.#estimate + tree[node]!;
      if (inclusive ? next <= offset : next < offset) {
        rows = node;
        bottom = next;
      }
    }
    return rows;
  }

  /** The same window {@link virtualSlice} finds for these heights. */
  slice(scrollTop: number, viewport: number, overscan: number): VirtualSlice {
    const count = this.#count;
    const top = Math.max(0, scrollTop);
    const bottom = top + viewport;
    const first = this.#rowsAbove(top, true);
    const last = bottom > 0 ? Math.min(count, this.#rowsAbove(bottom, false) + 1) : 0;
    const start = Math.max(0, first - overscan);
    const end = Math.min(count, Math.max(last + overscan, start));
    return { start, end, topPad: this.offsetOf(start), totalHeight: this.offsetOf(count) };
  }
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
export function visibleWindow(
  bodyTop: number,
  view: VerticalBounds,
): { scrollTop: number; viewport: number } {
  return {
    scrollTop: Math.max(0, view.top - bodyTop),
    viewport: Math.max(0, view.bottom - Math.max(view.top, bodyTop)),
  };
}

/** Next element above `node` in the flat (composed) DOM tree, crossing slot
 * assignments and shadow roots. */
export function parentInComposedTree(node: Element): HTMLElement | null {
  if (node.assignedSlot) return node.assignedSlot;
  if (node.parentElement) return node.parentElement;
  const parent = node.parentNode;
  if (parent instanceof ShadowRoot && parent.host instanceof HTMLElement) return parent.host;
  return null;
}

/** Whether `ancestor` is `descendant` or an ancestor of it in the composed
 * DOM tree (or the document / scrolling element that owns it). */
export function isComposedAncestor(ancestor: Node, descendant: Element): boolean {
  if (
    ancestor === document ||
    ancestor === document.scrollingElement ||
    ancestor === document.documentElement
  ) {
    return true;
  }
  for (let node: Element | null = descendant; node; node = parentInComposedTree(node)) {
    if (node === ancestor) return true;
  }
  return false;
}

/** The element that scrolls `el` vertically: its nearest ancestor in the
 * composed tree with `overflow-y` auto, scroll, or overlay that actually
 * overflows vertically, or the document's scrolling element when the page
 * scrolls instead of an unoverflowing wrapper (such as an `overflow-x: auto`
 * horizontal scroll container). Falls back to the nearest scrollable ancestor
 * when nothing overflows yet (unless `onlyOverflowing` is set). When
 * requiring overflow, check `el` itself first. */
export function scrollerOf(el: Element, onlyOverflowing = false): HTMLElement {
  const doc = (document.scrollingElement ?? document.documentElement) as HTMLElement;
  let fallback: HTMLElement | null = null;
  for (
    let node: HTMLElement | null =
      onlyOverflowing && el instanceof HTMLElement ? el : parentInComposedTree(el);
    node;
    node = parentInComposedTree(node)
  ) {
    if (node === doc || node === document.documentElement) continue;
    const overflow = getComputedStyle(node).overflowY;
    if (overflow !== "auto" && overflow !== "scroll" && overflow !== "overlay") continue;
    if (node.scrollHeight > node.clientHeight + 1) return node;
    fallback ??= node;
  }
  if (onlyOverflowing) return doc;
  if (doc.scrollHeight > doc.clientHeight + 1) return doc;
  return fallback ?? doc;
}

/** Scroll vertically-overflowing ancestors strictly above `ownScroller` (up to
 * and including the document scroller) by the minimum vertical amount needed
 * so `rowEl` is visible on screen. Never scrolls horizontally or touches
 * `ownScroller`. */
export function scrollRowIntoAncestors(rowEl: Element, ownScroller: Element): void {
  const doc = (document.scrollingElement ?? document.documentElement) as HTMLElement;
  const scrollAncestor = (anc: HTMLElement, isDoc: boolean): void => {
    const rowRect = rowEl.getBoundingClientRect();
    let viewTop = 0;
    let viewBottom = window.innerHeight;
    if (!isDoc) {
      const z = cssZoom(anc);
      const ancRect = anc.getBoundingClientRect();
      viewTop = ancRect.top + anc.clientTop * z;
      viewBottom = viewTop + anc.clientHeight * z;
    }
    let delta = 0;
    if (rowRect.top < viewTop) delta = rowRect.top - viewTop;
    else if (rowRect.bottom > viewBottom) {
      delta = Math.min(rowRect.bottom - viewBottom, rowRect.top - viewTop);
    }
    if (Math.abs(delta) > 0.5) anc.scrollTop += delta / cssZoom(anc);
  };

  for (let node = parentInComposedTree(ownScroller); node; node = parentInComposedTree(node)) {
    if (node === doc || node === document.documentElement) continue;
    const overflow = getComputedStyle(node).overflowY;
    if (
      (overflow === "auto" || overflow === "scroll" || overflow === "overlay") &&
      node.scrollHeight > node.clientHeight + 1
    ) {
      scrollAncestor(node, false);
    }
  }
  if (ownScroller !== doc && ownScroller !== document.documentElement) {
    if (doc.scrollHeight > doc.clientHeight + 1) {
      scrollAncestor(doc, true);
    }
  }
}

/** How many rows a long option list renders at first, and adds each time the
 * end of those comes near. Rows keep their natural heights, and a list this
 * short renders whole. */
export const ROW_BATCH = 100;

/** The number of rows to render: whole batches, up to the one that holds the
 * highlighted row, which `aria-activedescendant` has to find in the page. */
export function batchedRows(limit: number, activeRow: number): number {
  return Math.max(limit, (Math.floor(activeRow / ROW_BATCH) + 1) * ROW_BATCH);
}

/** Watch the end of a list half a scroll box ahead of view; inside a
 * `VirtualTable`, as soon as the end row is rendered, which is within
 * `overscan` rows of view. */
export function watchListEnd(node: HTMLElement, near: () => void): () => void {
  let root: HTMLElement | null | undefined;
  let margin = -1;
  let observer: IntersectionObserver;
  function update() {
    const scroller = scrollerOf(node, true);
    const next =
      scroller === document.scrollingElement || scroller === document.documentElement
        ? null
        : scroller;
    const nextMargin = (next ? next.clientHeight : window.innerHeight) / 2;
    if (next === root && nextMargin === margin) return false;
    root = next;
    margin = nextMargin;
    observer?.disconnect();
    observer = new IntersectionObserver(
      (entries) => {
        if (!update() && entries.some((entry) => entry.isIntersecting)) near();
      },
      { root, rootMargin: `0px 0px ${margin}px 0px` },
    );
    observer.observe(node);
    return true;
  }
  const resize = new ResizeObserver(update);
  for (let parent = parentInComposedTree(node); parent; parent = parentInComposedTree(parent))
    resize.observe(parent);
  document.addEventListener("scroll", update, true);
  window.addEventListener("resize", update);
  update();
  return () => {
    document.removeEventListener("scroll", update, true);
    window.removeEventListener("resize", update);
    resize.disconnect();
    observer.disconnect();
  };
}

/** Bring a restarted list's top into view. */
export function showListTop(node: HTMLElement): void {
  const scroller = scrollerOf(node, true);
  if (scroller === node) {
    scroller.scrollTop = 0;
    return;
  }
  const top =
    scroller === document.scrollingElement || scroller === document.documentElement
      ? 0
      : scroller.getBoundingClientRect().top;
  const above = node.getBoundingClientRect().top - top;
  if (above < 0) scroller.scrollTop += above;
}

<script lang="ts" generics="T">
  import type { Snippet } from "svelte";
  import { tick, untrack } from "svelte";
  import { overlayScrollbars } from "../utils/overlay-scrollbars.js";
  import { RowHeights, virtualSlice } from "./virtual.js";

  interface Props {
    items: T[];
    /** Stable identity of a row, for keyed rendering and for keeping its
     * measured height when rows are inserted, removed, or reordered around
     * it. Defaults to the index, whose heights a new `items` array drops. */
    rowKey?: (item: T, index: number) => unknown;
    /** Fixed row height in px — the fast path. Omit for variable-height
     * rows (measured as they render, `estimateHeight` until then). */
    itemHeight?: number;
    /** Initial height guess for unmeasured variable rows. */
    estimateHeight?: number;
    /** Rows rendered beyond each edge of the viewport. */
    overscan?: number;
    /** CSS height of the scroll container. */
    height?: string;
    /** Active (keyboard-highlighted) row index (bindable). −1 = none. */
    activeIndex?: number;
    /** Enter or a double-click on the active row, or a tap on a row. */
    onactivate?: (item: T, index: number) => void;
    /** Fires when the rendered range changes: [start, end). */
    onrangechange?: (start: number, end: number) => void;
    /** Accessible name for the listbox — required: the container is the
     * focusable keyboard target and must be announced with a name. */
    ariaLabel: string;
    row: Snippet<[T, number, boolean]>;
    empty?: Snippet;
    class?: string;
  }

  let {
    items,
    rowKey = undefined,
    itemHeight = undefined,
    estimateHeight = 32,
    overscan = 4,
    height = "100%",
    activeIndex = $bindable(-1),
    onactivate = undefined,
    onrangechange = undefined,
    ariaLabel,
    row,
    empty = undefined,
    class: className = "",
  }: Props = $props();

  const uid = $props.id();
  let containerEl = $state<HTMLDivElement>();
  let scrollTop = $state(0);
  let viewport = $state(0);

  // Measured heights for variable mode, by row key, or by index for the
  // current array when there is no `rowKey` (a new array then drops them,
  // and rows re-measure as they render). The cache is non-reactive (rows
  // write during ResizeObserver callbacks); `measureVersion` is the reactive
  // signal that a measurement changed.
  const measured = new RowHeights<T>();
  let measureVersion = $state(0);

  const rowKeyOf = (item: T, index: number): unknown => (rowKey ? rowKey(item, index) : index);
  // Every row's key, taken again whenever `items` changes, in place too (a
  // push or splice on a reactive array), so measured heights follow their rows.
  const rowKeys = $derived(rowKey ? items.map((item, i) => rowKey(item, i)) : undefined);

  // Zero or negative heights and overscan would break the windowing math.
  const positive = (height: number): number => (height > 0 ? height : 1);
  const rowsBeyond = $derived(Math.max(0, Math.floor(overscan)));

  // Bring the height cache up to date with the rows before reading it.
  function heights(): RowHeights<T> {
    measured.sync(items, rowKeys);
    measured.estimate(positive(itemHeight ?? estimateHeight));
    return measured;
  }

  const slice = $derived.by(() => {
    if (itemHeight !== undefined) {
      const fixedHeight = positive(itemHeight);
      return virtualSlice({
        scrollTop,
        viewport,
        count: items.length,
        overscan: rowsBeyond,
        heightOf: () => fixedHeight,
        fixedHeight,
      });
    }
    void measureVersion;
    return heights().slice(scrollTop, viewport, rowsBeyond);
  });

  $effect(() => {
    onrangechange?.(slice.start, slice.end);
  });

  // Item-change policy: when the list shrinks past the active row, clamp
  // to the last row (−1 when empty) so the bound activeIndex, the visual
  // highlight, and Enter's target never disagree.
  $effect(() => {
    if (activeIndex >= items.length) {
      activeIndex = items.length - 1;
    }
  });

  // The row last scrolled to, and where that left the scroller. Rows drawn on
  // the way can turn out taller than their estimate and push it out of view, so
  // it is scrolled to again after each measurement, until something else
  // scrolls the list or the items change.
  let revealed = -1;
  let revealedAt = 0;
  $effect(() => {
    void items.length;
    revealed = -1;
  });
  $effect(() => {
    void measureVersion;
    untrack(() => {
      if (scrolledAway()) revealed = -1;
      if (revealed >= 0) void scrollToIndex(revealed);
    });
  });

  /** Whether something moved the list after it scrolled to `revealed`. Rows
   * that turn out shorter can also move it, up to its new end. */
  function scrolledAway(): boolean {
    if (!containerEl) return true;
    const end = containerEl.scrollHeight - containerEl.clientHeight;
    return Math.abs(containerEl.scrollTop - Math.min(revealedAt, end)) >= 1;
  }

  // aria-activedescendant can only reference a rendered row, so an
  // activeIndex set from outside the rendered slice (controlled usage,
  // initial selection) is scrolled back into view. `viewport` is tracked
  // so a scroll requested before ResizeObserver has measured (mount-time
  // initial selection → viewport 0) retries once real geometry exists.
  let lastActive = -1;
  $effect(() => {
    const index = activeIndex;
    const measured = viewport > 0;
    untrack(() => {
      if (index === lastActive) return;
      if (index !== revealed) revealed = -1;
      if (index >= 0 && index < items.length && (index < slice.start || index >= slice.end)) {
        if (!measured) return; // leave unhandled — retry when viewport lands
        lastActive = index;
        void scrollToIndex(index);
      } else {
        lastActive = index;
      }
    });
  });

  $effect(() => {
    if (!containerEl) return;
    const observer = new ResizeObserver(() => {
      viewport = containerEl?.clientHeight ?? 0;
    });
    observer.observe(containerEl);
    return () => observer.disconnect();
  });

  // One observer reports every row a render brought in together, so the
  // window moves once for them all rather than once for each.
  const rowIndexes = new WeakMap<Element, number>();
  let rowObserver: ResizeObserver | undefined;

  function measureRow(index: number) {
    return (node: HTMLElement) => {
      if (itemHeight !== undefined) return;
      rowObserver ??= new ResizeObserver((entries) => {
        measure(entries.map(({ target }) => target as HTMLElement));
      });
      const observer = rowObserver;
      rowIndexes.set(node, index);
      observer.observe(node);
      return () => observer.unobserve(node);
    };
  }

  /** Take over the heights of drawn rows. Returns whether any was new. */
  function measure(nodes: HTMLElement[]): boolean {
    const rows = nodes.map((node) => ({
      index: rowIndexes.get(node)!,
      height: node.offsetHeight,
    }));
    let changed = false;
    for (const { index, height } of rows) {
      if (height > 0 && measured.set(index, height)) changed = true;
    }
    if (changed) measureVersion += 1;
    return changed;
  }

  function rowTop(index: number): number {
    return itemHeight === undefined ? heights().offsetOf(index) : index * positive(itemHeight);
  }

  /** The row one page below (`step` 1) or above (-1) `from`: the last one that
   * fits in view together with every row up to it, and at least the next. */
  function pageFrom(from: number, step: 1 | -1): number {
    const last = step === 1 ? items.length - 1 : 0;
    const far = (row: number): number => (step === 1 ? rowTop(row + 1) : rowTop(row));
    let next = from;
    while (next !== last && (next === from || Math.abs(far(next + step) - far(from)) <= viewport)) {
      next += step;
    }
    return next;
  }

  /** Draw and measure the page next to `from`. By the estimate alone, a page of
   * taller rows would skip some of them. */
  async function measurePage(from: number, step: 1 | -1): Promise<void> {
    if (itemHeight !== undefined) return;
    revealed = -1;
    // Each pass can move the page a little. The limit only guards against rows
    // that never settle.
    for (let pass = 0; pass < 5 && containerEl && from < items.length; pass++) {
      containerEl.scrollTop = step === 1 ? rowTop(from + 1) : rowTop(from) - viewport;
      handleScroll();
      await tick();
      if (!containerEl) return;
      if (!measure([...containerEl.querySelectorAll<HTMLElement>(`[id^="${uid}-row-"]`)])) return;
      await tick();
    }
  }

  /** Scroll a row into view (aligned to the nearest edge). */
  export async function scrollToIndex(index: number): Promise<void> {
    if (!containerEl || items.length === 0) return;
    const i = Math.min(Math.max(0, index), items.length - 1);
    const top = rowTop(i);
    const bottom = rowTop(i + 1);
    if (top < containerEl.scrollTop) {
      containerEl.scrollTop = top;
    } else if (bottom > containerEl.scrollTop + viewport) {
      // A row taller than the viewport shows its top.
      containerEl.scrollTop = Math.min(top, bottom - viewport);
    }
    revealed = i;
    revealedAt = containerEl.scrollTop;
    await tick();
  }

  // Keyboard navigation lives on the container, so focus never sits on a
  // row that virtualization might unmount (focus retention by design).
  async function handleKeydown(event: KeyboardEvent): Promise<void> {
    // Only navigate while the container itself has focus — keys typed into
    // interactive row content (inputs, buttons) are none of our business.
    if (event.target !== containerEl) return;
    if (items.length === 0) return;
    const current = Math.min(Math.max(-1, activeIndex), items.length - 1);
    let next = current;
    if (event.key === "ArrowDown") next = Math.min(items.length - 1, current + 1);
    else if (event.key === "ArrowUp") next = Math.max(0, current - 1);
    else if (event.key === "PageDown" || event.key === "PageUp") {
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      event.preventDefault();
      const from = Math.max(0, current);
      const step = event.key === "PageDown" ? 1 : -1;
      await measurePage(from, step);
      // The app can change the items as the page is drawn.
      if (items.length === 0) return;
      next = pageFrom(Math.min(from, items.length - 1), step);
    } else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = items.length - 1;
    else if (event.key === "Enter" && current >= 0) {
      // A combination such as Ctrl+Enter is the app's, and so is Enter when
      // nothing here uses it.
      const item = items[current];
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      if (item === undefined || !onactivate) return;
      event.preventDefault();
      onactivate(item, current);
      return;
    } else {
      return;
    }
    event.preventDefault();
    activeIndex = next;
    await scrollToIndex(next);
  }

  // Clicks that land on interactive row content (buttons, links, fields)
  // belong to that content, not to row selection/activation.
  function onInteractiveContent(event: Event): boolean {
    const el = event.target as HTMLElement | null;
    return (
      el?.closest(
        "button, a[href], input, textarea, select, [contenteditable], [role='button'], [role='link']",
      ) != null
    );
  }

  // A touch screen has no Enter key, and nothing there tells people to tap
  // twice. A double tap must not open the row twice. Firefox counts each of its
  // taps as a first click, so go by the time between them.
  let touched = false;
  interface Tap {
    /** Read at the tap, since an app can look keys up in a list that changes. */
    key: unknown;
    item: T;
    index: number;
    count: number;
    time: number;
  }
  let lastTap: Tap | undefined;

  function handleClick(event: MouseEvent, item: T, index: number): void {
    if (!touched || onInteractiveContent(event)) return;
    const last = lastTap;
    const key = rowKey?.(item, index);
    lastTap = { key, item, index, count: items.length, time: event.timeStamp };
    const again = last && event.timeStamp - last.time < 500 && sameRow(last, lastTap);
    if (!again) onactivate?.(item, index);
  }

  /** The app can change the list as it opens a row: take the row out, add
   * others, or put a changed copy in its place. Without keys, a row in the same
   * place is another one if both its item and the length of the list differ. */
  function sameRow(a: Tap, b: Tap): boolean {
    if (rowKey) return a.key === b.key;
    return a.index === b.index && (a.item === b.item || a.count === b.count);
  }

  function handleScroll(): void {
    scrollTop = containerEl?.scrollTop ?? 0;
    if (scrolledAway()) revealed = -1;
  }
</script>

{#if items.length === 0 && empty}
  {@render empty()}
{:else}
  <!-- The container is the keyboard-nav target so focus never sits on a
       row that virtualization might unmount. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <div
    class={["kit-virtual-list", className]}
    bind:this={containerEl}
    style:height
    tabindex="0"
    role="listbox"
    aria-label={ariaLabel}
    aria-activedescendant={
      activeIndex >= slice.start && activeIndex < slice.end
        ? `${uid}-row-${activeIndex}`
        : undefined
    }
    onscroll={handleScroll}
    onkeydown={handleKeydown}
    onpointerdown={() => (revealed = -1)}
    {@attach overlayScrollbars({ axis: "both" })}
  >
    <div class="kit-virtual-list__spacer" style:height="{slice.totalHeight}px">
      <div class="kit-virtual-list__window" style:transform="translateY({slice.topPad}px)">
        {#each items.slice(slice.start, slice.end) as item, i (rowKeyOf(item, slice.start + i))}
          {@const index = slice.start + i}
          <!-- Pointer shortcuts only — Enter on the focused container is the
               accessible activation path. A row takes no focus itself, so a
               click on it focuses the container, which handles the keys. -->
          <!-- svelte-ignore a11y_click_events_have_key_events, a11y_interactive_supports_focus -->
          <div
            class="kit-virtual-list__row"
            class:kit-virtual-list__row--active={index === activeIndex}
            role="option"
            id="{uid}-row-{index}"
            aria-selected={index === activeIndex}
            aria-posinset={index + 1}
            aria-setsize={items.length}
            onpointerdown={(event) => {
              touched = event.pointerType === "touch";
              if (!onInteractiveContent(event)) activeIndex = index;
            }}
            onclick={(event) => handleClick(event, item, index)}
            ondblclick={(event) => {
              if (!touched && !onInteractiveContent(event)) onactivate?.(item, index);
            }}
            {@attach measureRow(index)}
          >
            {@render row(item, index, index === activeIndex)}
          </div>
        {/each}
      </div>
    </div>
  </div>
{/if}

<style>
  .kit-virtual-list {
    position: relative;
    overflow-y: auto;
    overflow-anchor: none;
    min-height: 0;
  }

  .kit-virtual-list:focus-visible {
    outline: var(--focus-ring);
    outline-offset: -2px;
  }

  .kit-virtual-list__spacer {
    position: relative;
    width: 100%;
    pointer-events: none;
  }

  .kit-virtual-list__window {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    pointer-events: auto;
  }

  .kit-virtual-list__row--active {
    background: color-mix(in srgb, var(--accent-blue) 10%, transparent);
  }
</style>

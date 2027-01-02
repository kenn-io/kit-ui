<script lang="ts">
  import { tick, untrack, type Snippet } from "svelte";
  import { MediaQuery } from "svelte/reactivity";
  import { MEDIA } from "../breakpoints.js";
  import { containOverlayFocus, firstTabStop } from "../utils/focus-trap.js";
  import { overlayScrollbars } from "../utils/overlay-scrollbars.js";
  import SidebarToggle from "./SidebarToggle.svelte";
  import SplitResizeHandle from "./SplitResizeHandle.svelte";
  import type { SplitResizeEvent } from "./split-resize.js";

  interface Props {
    /** Main-area content. */
    children?: Snippet | undefined;
    sidebar: Snippet;
    /** Rendered after the main area (e.g. a right-hand rail). */
    trailing?: Snippet | undefined;
    isCollapsed?: boolean;
    hideSidebar?: boolean;
    sidebarWidth?: number;
    /** Sidebar fills the layout; no main area or resize handle. */
    sidebarOnly?: boolean;
    hasMain?: boolean;
    /** When collapsed, keep a thin strip with an expand toggle. */
    showCollapsedStrip?: boolean;
    mainEmpty?: boolean;
    mainOverflow?: "auto" | "hidden";
    minSidebarWidth?: number;
    maxSidebarWidth?: number;
    /** Below the `wide` breakpoint (900px), float the expanded sidebar over
     * the main area instead of squeezing it. */
    overlayOnNarrow?: boolean;
    /** Host-driven overlay: when set, floats (or doesn't float) the expanded
     * sidebar regardless of viewport width — for hosts whose narrow signal is
     * a measured container width rather than the viewport (embedded panes,
     * split-pane layouts). Leave unset to let `overlayOnNarrow`'s media query
     * drive. */
    overlay?: boolean | undefined;
    onSidebarResize?: ((width: number) => void) | undefined;
    onExpand?: (() => void) | undefined;
  }

  let {
    children = undefined,
    sidebar,
    trailing = undefined,
    isCollapsed = false,
    hideSidebar = false,
    sidebarWidth = 340,
    sidebarOnly = false,
    hasMain = true,
    showCollapsedStrip = false,
    mainEmpty = false,
    mainOverflow = "auto",
    minSidebarWidth = 200,
    maxSidebarWidth = 600,
    overlayOnNarrow = false,
    overlay = undefined,
    onSidebarResize = undefined,
    onExpand = undefined,
  }: Props = $props();

  const HANDLE_WIDTH = 1;
  const MIN_MAIN_WIDTH = 200;

  // Overlaying only means something when a main area exists to float over;
  // with sidebarOnly / hasMain={false} the sidebar already fills the layout.
  const canOverlay = $derived(hasMain && !sidebarOnly);
  // Host-driven overlay (kit-sidebar-layout--overlay, any viewport width).
  const overlayForced = $derived(overlay === true && canOverlay);
  // Viewport-driven overlay stays pure CSS (kit-sidebar-layout--overlay-narrow
  // under a 900px media query) so it applies before hydration / without JS;
  // a defined `overlay` takes the driver's seat and suppresses it.
  const overlayNarrow = $derived(overlayOnNarrow && overlay === undefined && canOverlay);
  const narrowMedia = new MediaQuery(MEDIA.wide);
  const overlayActive = $derived(overlayForced || (overlayNarrow && narrowMedia.current));
  const overlayOpen = $derived(overlayActive && !isCollapsed && !hideSidebar);

  let layoutEl = $state<HTMLDivElement>();
  const mainScrollbars = $derived(
    mainOverflow === "auto" ? overlayScrollbars({ axis: "both", host: layoutEl }) : undefined,
  );
  let sidebarEl = $state<HTMLElement>();
  let collapsedAsideEl = $state<HTMLElement>();
  let mainEl = $state<HTMLElement>();

  // Measure the layout container (and any trailing rail) so a wide saved
  // sidebar width yields space to keep the main area and resize handle on
  // screen in narrower windows, while keeping `committedWidth` intact for
  // wider windows.
  let layoutWidth = $state<number | null>(null);
  let trailingWidth = $state(0);

  function measureTrailingWidth(): number {
    if (!layoutEl || !mainEl) return 0;
    let total = 0;
    for (let el = mainEl.nextElementSibling; el; el = el.nextElementSibling) {
      if (el instanceof HTMLElement && !el.hasAttribute("data-kit-focus-guard")) {
        total += el.getBoundingClientRect().width;
      }
    }
    return total;
  }

  $effect(() => {
    const root = layoutEl;
    if (!root) return;
    const update = () => {
      layoutWidth = root.getBoundingClientRect().width;
      trailingWidth = measureTrailingWidth();
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(root);
    if (mainEl) {
      for (let el = mainEl.nextElementSibling; el; el = el.nextElementSibling) {
        if (el instanceof HTMLElement && !el.hasAttribute("data-kit-focus-guard")) {
          observer.observe(el);
        }
      }
    }
    return () => observer.disconnect();
  });

  // Writable derived: tracks the prop until a drag commits a new width.
  let committedWidth = $derived(sidebarWidth);
  let dragWidth: number | null = $state(null);
  let currentWidth = $derived(dragWidth ?? committedWidth);
  let resizeStartWidth = 0;

  const maxAvailableWidth = $derived.by(() => {
    if (sidebarOnly || !hasMain || overlayActive || layoutWidth === null) return null;
    const available = Math.max(0, Math.floor(layoutWidth - trailingWidth - HANDLE_WIDTH));
    const reservedMain = Math.min(MIN_MAIN_WIDTH, Math.floor(available / 2));
    return Math.max(0, available - reservedMain);
  });

  const effectiveMaxWidth = $derived(
    maxAvailableWidth === null ? maxSidebarWidth : Math.min(maxSidebarWidth, maxAvailableWidth),
  );
  const effectiveMinWidth = $derived(Math.min(minSidebarWidth, effectiveMaxWidth));
  const renderedWidth = $derived(
    maxAvailableWidth === null ? currentWidth : Math.min(currentWidth, effectiveMaxWidth),
  );

  function handleResizeStart(): void {
    resizeStartWidth = renderedWidth;
  }

  function widthFromResize(event: SplitResizeEvent): number {
    return Math.max(effectiveMinWidth, Math.min(effectiveMaxWidth, resizeStartWidth + event.delta));
  }

  function handleResize(event: SplitResizeEvent): void {
    dragWidth = widthFromResize(event);
  }

  function handleResizeEnd(event: SplitResizeEvent): void {
    const finalWidth = widthFromResize(event);
    onSidebarResize?.(finalWidth);
    committedWidth = finalWidth;
    dragWidth = null;
  }

  // Remember scroll positions inside the sidebar before hiding it (display: none
  // resets scrollTop in browsers) so reopening restores where the user left off.
  interface ScrollPosition {
    element: HTMLElement;
    top: number;
    left: number;
  }

  let savedScrollPositions: ScrollPosition[] = [];
  let restoreScrollPending = false;

  function captureSidebarScroll(root: HTMLElement): ScrollPosition[] {
    const positions: ScrollPosition[] = [];
    const record = (el: HTMLElement) => {
      if (el.scrollTop !== 0 || el.scrollLeft !== 0) {
        positions.push({ element: el, top: el.scrollTop, left: el.scrollLeft });
      }
    };
    record(root);
    for (const child of root.querySelectorAll<HTMLElement>("*")) record(child);
    return positions;
  }

  let wasCollapsed = untrack(() => isCollapsed);
  let wasHidden = untrack(() => hideSidebar);
  let wasOverlayOpen = untrack(() => overlayOpen);

  $effect.pre(() => {
    const collapsed = isCollapsed;
    const hidden = hideSidebar;
    const overlaying = overlayOpen;

    if (!wasCollapsed && collapsed && sidebarEl) {
      savedScrollPositions = captureSidebarScroll(sidebarEl);
    }
    if (wasCollapsed && !collapsed && !hidden) {
      restoreScrollPending = true;
    }

    // Move focus to the collapsed strip toggle when collapsing from inside
    // the sidebar, unless the app already moved focus elsewhere.
    if ((!wasCollapsed && collapsed) || (!wasHidden && hidden)) {
      const hadFocus = Boolean(sidebarEl?.contains(document.activeElement));
      if (hadFocus && collapsed && !hidden && showCollapsedStrip) {
        void tick().then(() => {
          const active = document.activeElement;
          if (
            active === null ||
            active === document.body ||
            !active.isConnected ||
            sidebarEl?.contains(active)
          ) {
            collapsedAsideEl
              ?.querySelector<HTMLButtonElement>("button")
              ?.focus({ preventScroll: true });
          }
        });
      }
    }

    // Move focus into the expanded sidebar when expanding from the strip or
    // when an overlay opens over a focused main area.
    if (wasCollapsed && !collapsed && !hidden) {
      const fromStrip = Boolean(collapsedAsideEl?.contains(document.activeElement));
      if (fromStrip) {
        void tick().then(() => {
          const active = document.activeElement;
          if (active === null || active === document.body || !active.isConnected) {
            const target = sidebarEl ? (firstTabStop(sidebarEl) ?? sidebarEl) : null;
            target?.focus({ preventScroll: true });
          }
        });
      }
    } else if (!wasOverlayOpen && overlaying) {
      const fromMain = Boolean(mainEl?.contains(document.activeElement));
      if (fromMain) {
        void tick().then(() => {
          const active = document.activeElement;
          if (
            active === null ||
            active === document.body ||
            !active.isConnected ||
            mainEl?.contains(active)
          ) {
            const target = sidebarEl ? (firstTabStop(sidebarEl) ?? sidebarEl) : null;
            target?.focus({ preventScroll: true });
          }
        });
      }
    }

    wasCollapsed = collapsed;
    wasHidden = hidden;
    wasOverlayOpen = overlaying;
  });

  $effect(() => {
    void isCollapsed;
    void hideSidebar;
    if (!restoreScrollPending || isCollapsed || hideSidebar) return;
    restoreScrollPending = false;
    const positions = savedScrollPositions;
    savedScrollPositions = [];
    for (const pos of positions) {
      if (!pos.element.isConnected) continue;
      pos.element.scrollTop = pos.top;
      pos.element.scrollLeft = pos.left;
    }
  });
</script>

<div
  bind:this={layoutEl}
  class="kit-sidebar-layout"
  class:kit-sidebar-layout--overlay={overlayForced}
  class:kit-sidebar-layout--overlay-narrow={overlayNarrow}
>
  {#if !hideSidebar}
    <aside
      bind:this={sidebarEl}
      class="kit-sidebar-layout__sidebar"
      class:kit-sidebar-layout__sidebar--split={!sidebarOnly && hasMain}
      class:kit-sidebar-layout__sidebar--hidden={isCollapsed}
      data-collapsed="false"
      hidden={isCollapsed}
      inert={isCollapsed}
      style={`width: ${sidebarOnly || !hasMain ? "100%" : `${renderedWidth}px`}`}
      {@attach overlayOpen ? containOverlayFocus : undefined}
    >
      {@render sidebar()}
    </aside>
    {#if !isCollapsed && !sidebarOnly && hasMain}
      <SplitResizeHandle
        ariaLabel="Resize sidebar"
        orientation="horizontal"
        ariaValueMin={effectiveMinWidth}
        ariaValueMax={effectiveMaxWidth}
        ariaValueNow={renderedWidth}
        onResizeStart={handleResizeStart}
        onResize={handleResize}
        onResizeEnd={handleResizeEnd}
      />
    {/if}
    {#if isCollapsed && showCollapsedStrip}
      <aside
        bind:this={collapsedAsideEl}
        class="kit-sidebar-layout__sidebar kit-sidebar-layout__sidebar--collapsed"
        data-collapsed="true"
      >
        <SidebarToggle
          state="collapsed"
          label="sidebar"
          onclick={onExpand}
          class="kit-sidebar-toggle--compact"
        />
      </aside>
    {/if}
  {/if}

  {#if hasMain}
    <section
      bind:this={mainEl}
      class="kit-sidebar-layout__main"
      class:kit-sidebar-layout__main--empty={mainEmpty}
      class:kit-sidebar-layout__main--hidden={mainOverflow === "hidden"}
      inert={overlayOpen}
      {@attach mainScrollbars}
    >
      {#if children}
        {@render children()}
      {/if}
    </section>
  {/if}

  {#if trailing}
    {@render trailing()}
  {/if}
</div>

<style>
  .kit-sidebar-layout {
    display: flex;
    flex: 1;
    min-height: 0;
    overflow: hidden;
  }

  .kit-sidebar-layout__sidebar {
    width: 340px;
    flex-shrink: 0;
    background: var(--bg-surface);
    border-right: 1px solid var(--border-default);
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }

  /* The resize handle is the divider; a border beside it would thicken it.
   * Cap width before ResizeObserver runs so a wide saved width leaves room
   * for the main area and handle on first paint too. */
  .kit-sidebar-layout__sidebar--split {
    border-right: 0;
    max-width: calc(100% - min(200px, 50%) - 1px);
  }

  .kit-sidebar-layout__sidebar--hidden {
    display: none;
  }

  .kit-sidebar-layout__sidebar--collapsed {
    width: 28px;
    align-items: center;
    padding-top: 6px;
  }

  .kit-sidebar-layout__main {
    flex: 1;
    min-width: 0;
    min-height: 0;
    overflow-y: auto;
    background: var(--bg-primary);
    display: flex;
    flex-direction: column;
  }

  .kit-sidebar-layout__main--empty {
    align-items: center;
    justify-content: center;
    padding: 16px;
  }

  .kit-sidebar-layout__main--hidden {
    overflow: hidden;
  }

  /* The expanded sidebar floats over the main area rather than squeezing it.
   * Two drivers share this presentation — keep the two blocks below in sync:
   * `overlay` (host signal, kit-sidebar-layout--overlay, any width) and
   * `overlayOnNarrow` (kit-sidebar-layout--overlay-narrow under the shared
   * `wide` breakpoint from src/lib/breakpoints.ts, kept as a pure media
   * query so it applies before hydration / without JS). Dragging can't
   * change the forced overlay width, so the resize handle hides. */
  .kit-sidebar-layout--overlay {
    position: relative;
  }

  .kit-sidebar-layout--overlay
    > .kit-sidebar-layout__sidebar:not(.kit-sidebar-layout__sidebar--collapsed):not(
      .kit-sidebar-layout__sidebar--hidden
    ) {
    position: absolute;
    inset: 0 auto 0 0;
    z-index: 20;
    width: min(100%, 390px) !important;
    max-width: 100%;
    border-right: 1px solid var(--border-default);
    box-shadow: var(--shadow-lg);
  }

  .kit-sidebar-layout--overlay > .kit-sidebar-layout__sidebar--collapsed {
    width: 36px;
    padding-top: 8px;
  }

  .kit-sidebar-layout--overlay > :global(.kit-split-resize-handle) {
    display: none;
  }

  @media (max-width: 900px) {
    .kit-sidebar-layout--overlay-narrow {
      position: relative;
    }

    .kit-sidebar-layout--overlay-narrow
      > .kit-sidebar-layout__sidebar:not(.kit-sidebar-layout__sidebar--collapsed):not(
        .kit-sidebar-layout__sidebar--hidden
      ) {
      position: absolute;
      inset: 0 auto 0 0;
      z-index: 20;
      width: min(100%, 390px) !important;
      max-width: 100%;
      border-right: 1px solid var(--border-default);
      box-shadow: var(--shadow-lg);
    }

    .kit-sidebar-layout--overlay-narrow > .kit-sidebar-layout__sidebar--collapsed {
      width: 36px;
      padding-top: 8px;
    }

    .kit-sidebar-layout--overlay-narrow > :global(.kit-split-resize-handle) {
      display: none;
    }
  }
</style>

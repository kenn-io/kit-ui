<script module lang="ts">
  import type {
    SplitMobileMode,
    SplitResizeConfig,
    SplitSidePosition,
    SplitSideWidth,
  } from "./layout.js";

  export type { SplitMobileMode, SplitResizeConfig, SplitSidePosition, SplitSideWidth };
</script>

<script lang="ts">
  import { onMount, untrack, type Snippet } from "svelte";
  import SplitResizeHandle from "./SplitResizeHandle.svelte";
  import type { SplitResizeEvent } from "./split-resize.js";
  import { resolveSplitSideWidth } from "./layout.js";

  interface Props {
    /** Which edge the fixed/resizable side pane occupies on wide viewports. */
    sidePosition?: SplitSidePosition;
    /** Default width of the side pane (sm=260px, md=320px, lg=380px, or px number). */
    sideWidth?: SplitSideWidth;
    /** Optional interactive resize handle with clamping and localStorage persistence. */
    resizable?: SplitResizeConfig;
    /** Narrow-viewport (<=760px) behavior: stack vertically, or show either side or main. */
    mobileMode?: SplitMobileMode;
    /** When `mobileMode="detail"`, show `main` (true) or `side` (false) at <=760px. */
    showDetail?: boolean;
    /** Bindable DOM node for the side pane (e.g. IntersectionObserver scroll root). */
    sideRef?: HTMLElement | undefined;
    /** Bindable DOM node for the main pane. */
    mainRef?: HTMLElement | undefined;
    sideLabel?: string;
    mainLabel?: string;
    class?: string;
    /** Fixed or resizable side pane content. */
    side: Snippet;
    /** Primary content pane. */
    main: Snippet;
  }

  let {
    sidePosition = "left",
    sideWidth = "md",
    resizable = undefined,
    mobileMode = "stack",
    showDetail = false,
    sideRef = $bindable(undefined),
    mainRef = $bindable(undefined),
    sideLabel = "Sidebar",
    mainLabel = undefined,
    class: className = "",
    side,
    main,
  }: Props = $props();

  function clampWidth(value: number): number {
    if (!resizable) return value;
    return Math.min(resizable.max, Math.max(resizable.min, value));
  }

  let userWidth = $state<number | null>(null);
  let dragStart = 0;

  const baseWidth = $derived(resolveSplitSideWidth(sideWidth));
  const resolvedWidth = $derived(clampWidth(userWidth ?? baseWidth));

  onMount(() => {
    const key = untrack(() => resizable?.storageKey);
    if (!key) return;
    try {
      const saved = Number(localStorage.getItem(key));
      if (Number.isFinite(saved) && saved > 0) userWidth = clampWidth(saved);
    } catch {
      // Blocked storage keeps the default width for this session.
    }
  });

  function handleResizeStart() {
    dragStart = resolvedWidth;
  }

  function handleResize(event: SplitResizeEvent) {
    const signedDelta = sidePosition === "right" ? -event.delta : event.delta;
    userWidth = clampWidth(dragStart + signedDelta);
  }

  function handleResizeEnd() {
    if (!resizable?.storageKey || userWidth === null) return;
    try {
      localStorage.setItem(resizable.storageKey, String(userWidth));
    } catch {
      // Blocked storage keeps the width for this session.
    }
  }
</script>

<div
  class={[
    "kit-split-pane",
    sidePosition === "right" && "kit-split-pane--right",
    mobileMode === "detail" && "kit-split-pane--detail-mode",
    mobileMode === "detail" && showDetail && "kit-split-pane--showing-detail",
    className,
  ]}
  style:--kit-split-side-width={`${resolvedWidth}px`}
>
  {#if sidePosition === "right"}
    <section class="kit-split-pane__main" bind:this={mainRef} aria-label={mainLabel}>
      {@render main()}
    </section>
    {#if resizable}
      <div class="kit-split-pane__divider">
        <SplitResizeHandle
          ariaLabel={resizable.ariaLabel ?? `Resize ${sideLabel.toLowerCase()}`}
          edge="end"
          ariaValueMin={resizable.min}
          ariaValueMax={resizable.max}
          ariaValueNow={resolvedWidth}
          onResizeStart={handleResizeStart}
          onResize={handleResize}
          onResizeEnd={handleResizeEnd}
        />
      </div>
    {/if}
    <aside class="kit-split-pane__side" bind:this={sideRef} aria-label={sideLabel}>
      {@render side()}
    </aside>
  {:else}
    <aside class="kit-split-pane__side" bind:this={sideRef} aria-label={sideLabel}>
      {@render side()}
    </aside>
    {#if resizable}
      <div class="kit-split-pane__divider">
        <SplitResizeHandle
          ariaLabel={resizable.ariaLabel ?? `Resize ${sideLabel.toLowerCase()}`}
          edge="start"
          ariaValueMin={resizable.min}
          ariaValueMax={resizable.max}
          ariaValueNow={resolvedWidth}
          onResizeStart={handleResizeStart}
          onResize={handleResize}
          onResizeEnd={handleResizeEnd}
        />
      </div>
    {/if}
    <section class="kit-split-pane__main" bind:this={mainRef} aria-label={mainLabel}>
      {@render main()}
    </section>
  {/if}
</div>

<style>
  .kit-split-pane {
    display: flex;
    flex-direction: row;
    flex: 1 1 auto;
    min-width: 0;
    min-height: 0;
    width: 100%;
  }

  .kit-split-pane__side {
    flex: 0 0 var(--kit-split-side-width, 320px);
    min-width: 0;
    min-height: 0;
    overflow-y: auto;
  }

  .kit-split-pane:not(:has(> .kit-split-pane__divider)) > .kit-split-pane__side {
    border-right: 1px solid var(--border-muted);
  }

  .kit-split-pane--right:not(:has(> .kit-split-pane__divider)) > .kit-split-pane__side {
    border-right: 0;
    border-left: 1px solid var(--border-muted);
  }

  .kit-split-pane__divider {
    flex: none;
    display: flex;
  }

  .kit-split-pane__main {
    flex: 1 1 auto;
    min-width: 0;
    min-height: 0;
  }

  @media (max-width: 760px) {
    .kit-split-pane {
      flex-direction: column;
    }

    .kit-split-pane__side {
      flex: 0 0 auto;
      width: 100%;
      border-right: 0;
      border-left: 0;
      border-bottom: 1px solid var(--border-muted);
    }

    .kit-split-pane--right > .kit-split-pane__side {
      border-bottom: 0;
      border-top: 1px solid var(--border-muted);
    }

    .kit-split-pane__divider {
      display: none;
    }

    .kit-split-pane--detail-mode > .kit-split-pane__side {
      flex: 1 1 auto;
      border-bottom: 0;
      border-top: 0;
    }

    .kit-split-pane--detail-mode:not(.kit-split-pane--showing-detail) > .kit-split-pane__main {
      display: none;
    }

    .kit-split-pane--detail-mode.kit-split-pane--showing-detail > .kit-split-pane__side {
      display: none;
    }
  }
</style>

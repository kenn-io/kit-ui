<script module lang="ts">
  import type { PopoverAlign, PopoverPlacement, PopoverTriggerProps } from "./popover.js";

  export type { PopoverAlign, PopoverPlacement, PopoverTriggerProps };
</script>

<script lang="ts">
  import { flushSync, tick, type Snippet } from "svelte";
  import { floatingPopoverStyle } from "../utils/floating-position.js";
  import { overlayScrollbars } from "../utils/overlay-scrollbars.js";
  import { autoReposition, dismissable } from "../utils/popover.js";
  import { scrollFade } from "../utils/scroll-fade.js";

  interface Props {
    /** Controlled or bindable open state. */
    open?: boolean;
    align?: PopoverAlign;
    placement?: PopoverPlacement;
    /** Accessible name for the popover dialog surface. */
    ariaLabel?: string;
    /** Optional maximum width in pixels (default 320). */
    maxWidth?: number;
    /** Called whenever open changes via trigger toggle, outside click, or Escape. */
    onchange?: (open: boolean) => void;
    class?: string;
    /** Anchor trigger snippet receiving `{ open, toggle, close }`. */
    trigger: Snippet<[PopoverTriggerProps]>;
    /** Floating popover body receiving `{ close }`. */
    children: Snippet<[{ close: () => void }]>;
  }

  let {
    open = $bindable(false),
    align = "start",
    placement = "auto",
    ariaLabel = undefined,
    maxWidth = 320,
    onchange = undefined,
    class: className = "",
    trigger,
    children,
  }: Props = $props();

  let triggerWrap = $state<HTMLSpanElement>();
  let panelEl = $state<HTMLDivElement>();
  let position = $state("");
  let maxHeight = $state<string>();

  function setOpen(next: boolean): void {
    if (open === next) return;
    open = next;
    onchange?.(next);
  }

  function toggle(): void {
    setOpen(!open);
  }

  function close(): void {
    setOpen(false);
  }

  function focusReturnTarget(): HTMLElement | null | undefined {
    return (
      triggerWrap?.querySelector<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ) ?? triggerWrap
    );
  }

  function positionPanel(): void {
    if (!panelEl || !triggerWrap) return;
    const zoom = panelEl.currentCSSZoom ?? 1;
    const limit = `${Math.floor((window.innerHeight / zoom) * 0.7)}px`;
    if (maxHeight !== limit) {
      maxHeight = limit;
      flushSync();
    }
    const anchor = triggerWrap.firstElementChild ?? triggerWrap;
    const rect = anchor.getBoundingClientRect();
    const triggerRect = new DOMRect(
      rect.x / zoom,
      rect.y / zoom,
      rect.width / zoom,
      rect.height / zoom,
    );
    position = floatingPopoverStyle({
      trigger: triggerRect,
      viewportWidth: window.innerWidth / zoom,
      viewportHeight: window.innerHeight / zoom,
      popoverWidth: Math.min(panelEl.offsetWidth || maxWidth, maxWidth),
      popoverHeight: panelEl.offsetHeight,
      align,
      placement,
      maxWidth,
      triggerGap: 4,
    });
  }

  $effect(() => {
    if (!open) return;
    let active = true;
    let cleanups: (() => void)[] = [];
    void tick().then(() => {
      if (!active) return;
      positionPanel();
      cleanups = [
        dismissable({
          owners: () => [triggerWrap, panelEl],
          dismiss: close,
          escapeFocus: focusReturnTarget,
        }),
        autoReposition(() => [triggerWrap, panelEl], positionPanel),
      ];
    });
    return () => {
      active = false;
      cleanups.forEach((cleanup) => cleanup());
    };
  });
</script>

<span class="kit-popover__trigger" bind:this={triggerWrap}>
  {@render trigger({ open, toggle, close })}
</span>

{#if open}
  <div
    bind:this={panelEl}
    class={["kit-popover", "kit-popover-card", className]}
    role="dialog"
    aria-label={ariaLabel}
    style={position}
    style:max-width={`${maxWidth}px`}
    style:max-height={maxHeight}
    {@attach scrollFade}
    {@attach overlayScrollbars({ axis: "y" })}
  >
    {@render children({ close })}
  </div>
{/if}

<style>
  .kit-popover__trigger {
    display: inline-flex;
    align-items: center;
  }

  .kit-popover {
    position: fixed;
    z-index: var(--z-popover, 60);
    box-sizing: border-box;
    padding: var(--card-pad-block, var(--space-3)) var(--card-pad-inline, var(--space-4));
    background: var(--bg-surface);
    border: var(--border-width, 1px) solid var(--edge-popover, var(--border-default));
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-popover, var(--shadow-md));
    overflow-y: auto;
    color: var(--text-primary);
  }
</style>

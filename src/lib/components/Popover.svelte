<script module lang="ts">
  import type {
    PopoverAlign,
    PopoverContentProps,
    PopoverPadding,
    PopoverPlacement,
    PopoverTriggerProps,
  } from "./popover.js";

  export type {
    PopoverAlign,
    PopoverContentProps,
    PopoverPadding,
    PopoverPlacement,
    PopoverTriggerProps,
  };
</script>

<script lang="ts">
  import { flushSync, tick, type Snippet } from "svelte";
  import { floatingPopoverStyle } from "../utils/floating-position.js";
  import { TABBABLE_SELECTOR } from "../utils/focus-trap.js";
  import { endKeyPress } from "../utils/held-key.js";
  import { overlayScrollbars } from "../utils/overlay-scrollbars.js";
  import { autoReposition, dismissable } from "../utils/popover.js";
  import { scrollFade } from "../utils/scroll-fade.js";

  interface Props {
    open?: boolean;
    align?: PopoverAlign;
    /** `auto` opens below the trigger and flips above it when there is no room. */
    placement?: PopoverPlacement;
    /** Names the panel, which is a dialog to assistive tech. */
    ariaLabel: string;
    /** A save started in the panel is running. Escape, a press outside and the
     * trigger leave the popover open; `close` and setting `open` still work. */
    busy?: boolean;
    /** Render the panel at the end of the page, for a trigger inside a stacking
     * context or a transformed parent. Inside a dialog or another popover it
     * goes at the end of that instead. */
    portal?: boolean;
    padding?: PopoverPadding;
    width?: string;
    maxWidth?: string;
    onopenchange?: (open: boolean) => void;
    /** Class of the panel. */
    class?: string;
    /** The control that opens the popover. Its first button also gets
     * aria-haspopup, aria-expanded and aria-controls. */
    trigger: Snippet<[PopoverTriggerProps]>;
    children: Snippet<[PopoverContentProps]>;
  }

  let {
    open = $bindable(false),
    align = "start",
    placement = "auto",
    ariaLabel,
    busy = false,
    portal = false,
    padding = "md",
    width = "max-content",
    maxWidth = "min(320px, calc(100vw - 16px))",
    onopenchange = undefined,
    class: className = "",
    trigger,
    children,
  }: Props = $props();

  const id = $props.id();
  let anchor = $state<HTMLSpanElement>();
  let panel = $state<HTMLDivElement>();
  let position = $state("");
  let maxHeight = $state<string>();
  let pressedOutside = false;

  function triggerElement(): HTMLElement | null {
    return anchor?.querySelector<HTMLElement>("button, a[href], [tabindex]") ?? null;
  }

  function setOpen(next: boolean): void {
    if (open === next) return;
    endKeyPress();
    open = next;
    onopenchange?.(next);
  }

  function close(): void {
    setOpen(false);
  }

  function toggle(): void {
    if (!busy) setOpen(!open);
  }

  $effect(() => {
    const element = triggerElement();
    if (!element) return;
    element.setAttribute("aria-haspopup", "dialog");
    element.setAttribute("aria-expanded", String(open));
    if (open) element.setAttribute("aria-controls", `${id}-panel`);
    else element.removeAttribute("aria-controls");
  });

  // Runs before the panel leaves the page, while it is still known whether
  // focus was in it. A press outside moves focus itself.
  $effect.pre(() => {
    if (!open) return;
    pressedOutside = false;
    return () => {
      if (!pressedOutside && panel?.contains(document.activeElement)) {
        triggerElement()?.focus({ preventScroll: true });
      }
    };
  });

  $effect(() => {
    if (!open) return;
    let active = true;
    let cleanups: (() => void)[] = [];
    void tick().then(() => {
      if (!active) return;
      positionPanel();
      focusPanel();
      cleanups = [
        dismissable({
          owners: () => [anchor, panel],
          dismiss: () => {
            if (busy) return;
            pressedOutside = true;
            close();
          },
          escapeFocus: () => (busy ? null : triggerElement()),
        }),
        // The parent too: content that loads beside the trigger moves it.
        autoReposition(
          () => [anchor?.firstElementChild, anchor?.parentElement, panel],
          positionPanel,
        ),
      ];
    });
    return () => {
      active = false;
      cleanups.forEach((cleanup) => cleanup());
    };
  });

  function focusPanel(): void {
    if (!panel || panel.contains(document.activeElement)) return;
    panel.querySelector<HTMLElement>("[autofocus]:not(:disabled)")?.focus({ preventScroll: true });
    if (!panel.contains(document.activeElement)) panel.focus({ preventScroll: true });
  }

  function positionPanel(): void {
    const element = anchor?.firstElementChild;
    if (!panel || !element) return;
    // Rects are zoomed pixels; fixed offsets and offsetWidth are unzoomed CSS
    // pixels. Engines without currentCSSZoom report no zoom.
    const zoom = panel.currentCSSZoom ?? 1;
    // Applied before the panel's height is measured.
    const limit = `${Math.floor((window.innerHeight / zoom) * 0.8)}px`;
    if (maxHeight !== limit) {
      maxHeight = limit;
      flushSync();
    }
    const rect = element.getBoundingClientRect();
    position = floatingPopoverStyle({
      trigger: {
        left: rect.left / zoom,
        right: rect.right / zoom,
        top: rect.top / zoom,
        bottom: rect.bottom / zoom,
      },
      viewportWidth: window.innerWidth / zoom,
      viewportHeight: window.innerHeight / zoom,
      popoverWidth: panel.offsetWidth,
      popoverHeight: panel.offsetHeight,
      align,
      placement,
    });
  }

  function movePanel(node: HTMLElement): () => void {
    // Inside the surface it was opened from, so that a press in the panel
    // does not count as a press outside that surface.
    const host = anchor?.closest('dialog, [role="dialog"]') ?? document.body;
    host.append(node);
    return () => node.remove();
  }

  // At the end of the page, Tab would leave the panel for the browser's own
  // controls. It goes back to the trigger instead, where the panel belongs.
  function returnToTrigger(event: KeyboardEvent): void {
    if (event.key !== "Tab" || event.defaultPrevented || !panel) return;
    const stops = Array.from(panel.querySelectorAll<HTMLElement>(TABBABLE_SELECTOR)).filter(
      (el) => el.tabIndex >= 0 && !el.matches(":disabled") && el.getClientRects().length > 0,
    );
    const active = document.activeElement;
    const atEdge = event.shiftKey
      ? active === panel || active === stops[0]
      : stops.length === 0 || active === stops.at(-1);
    if (!atEdge) return;
    event.preventDefault();
    triggerElement()?.focus({ preventScroll: true });
  }
</script>

<span bind:this={anchor} class="kit-popover__anchor">
  {@render trigger({ open, toggle, close })}
</span>

{#if open}
  <div
    bind:this={panel}
    id={`${id}-panel`}
    class={[
      "kit-popover",
      "kit-popover-card",
      padding === "none" && "kit-popover--flush",
      className,
    ]}
    role="dialog"
    aria-label={ariaLabel}
    tabindex="-1"
    style={position}
    style:width
    style:max-width={maxWidth}
    style:--kit-popover-max-height={maxHeight}
    onkeydown={portal ? returnToTrigger : undefined}
    {@attach portal && movePanel}
    {@attach scrollFade}
    {@attach overlayScrollbars({ axis: "y" })}
  >
    {@render children({ close })}
  </div>
{/if}

<style>
  /* Adds no box, so the trigger lays out as if it stood here on its own. */
  .kit-popover__anchor {
    display: contents;
  }

  .kit-popover {
    position: fixed;
    z-index: var(--z-popover);
    box-sizing: border-box;
    /* A variable, not an inline max-height, so an app's class rule still wins. */
    max-height: var(--kit-popover-max-height, 80vh);
    padding: var(--card-pad-block) var(--card-pad-inline);
    overflow-y: auto;
    overflow-wrap: anywhere;
    color: var(--text-primary);
    font-size: var(--font-size-sm);
  }

  .kit-popover--flush {
    padding: 0;
  }

  /* It takes focus only so the keyboard starts inside; controls in it keep
   * their focus rings. */
  .kit-popover:focus-visible {
    outline: none;
  }
</style>

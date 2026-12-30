<script module lang="ts">
  import type { ModalTone } from "./modal.js";

  export type { ModalTone };
</script>

<script lang="ts">
  import XIcon from "@lucide/svelte/icons/x";
  import type { Snippet } from "svelte";
  import { pauseAppShortcuts } from "../utils/dialog-shortcuts.svelte.js";
  import { trapFocus } from "../utils/focus-trap.js";
  import { backdropCloses, escapeLayer } from "../utils/overlay.js";
  import { overlayScrollbars } from "../utils/overlay-scrollbars.js";
  import IconButton from "./IconButton.svelte";

  interface Props {
    title?: string;
    /** Header accent. `neutral` is a plain inset header; the others tint the
     * header and title with the matching semantic accent. */
    tone?: ModalTone;
    /** Called when the user dismisses via Escape, overlay click, or the close button. */
    onclose?: () => void;
    /** Render the X button in the header. Defaults to true without a footer
     * and false with one: a footer carries its own way out, such as Cancel,
     * and a second control that does the same is noise. Escape and the
     * backdrop still dismiss either way. */
    closable?: boolean;
    /** Accessible label for the close button. */
    closeLabel?: string;
    /** Dismiss when the overlay backdrop is clicked (default true). */
    closeOnOverlayClick?: boolean;
    /** Suspend the app's `appShortcuts` while the dialog is open (default
     * true), so a key cannot act on the page behind it. */
    pauseShortcuts?: boolean;
    width?: string;
    maxWidth?: string;
    /** Cap on the panel's height. Defaults to the small viewport height less
     * a margin, so the whole dialog, footer included, is on screen even on a
     * phone showing its URL bar. */
    maxHeight?: string;
    ariaLabel?: string;
    children?: Snippet;
    /** Optional footer row, typically action buttons. */
    footer?: Snippet;
  }

  let {
    title = undefined,
    tone = "neutral",
    onclose = undefined,
    closable = undefined,
    closeLabel = "Close",
    closeOnOverlayClick = true,
    pauseShortcuts = true,
    width = "auto",
    maxWidth = "min(480px, calc(100vw - 32px))",
    maxHeight = "calc(100svh - 64px)",
    ariaLabel = undefined,
    children,
    footer,
  }: Props = $props();

  const uid = $props.id();

  pauseAppShortcuts(`kit-modal-${uid}`, () => pauseShortcuts);

  const close = () => onclose?.();
  const showClose = $derived(closable ?? !footer);
  let panelEl = $state<HTMLDivElement>();

  // Marks a body that has only white space, such as the line break between two
  // conditions that are both false. CSS cannot tell that from text.
  function marksBlank(body: HTMLElement): () => void {
    const mark = () => {
      // The style below looks for elements itself.
      if (body.firstElementChild) return;
      body.toggleAttribute("data-kit-blank", /^[ \t\n\r\f]+$/.test(body.textContent));
    };
    const observer = new MutationObserver(mark);
    observer.observe(body, { childList: true, characterData: true, subtree: true });
    mark();
    return () => observer.disconnect();
  }
</script>

<div
  class="kit-modal-overlay"
  role="presentation"
  {@attach (overlay) => escapeLayer(close, overlay)}
  {@attach closeOnOverlayClick && backdropCloses(close)}
>
  <div
    bind:this={panelEl}
    class="kit-modal-panel"
    role="dialog"
    aria-modal="true"
    aria-label={ariaLabel ?? title}
    tabindex="-1"
    data-kit-tone={tone === "neutral" ? undefined : tone}
    class:kit-modal-panel--headered={!!title || showClose}
    style:width
    style:max-width={maxWidth}
    style:max-height={maxHeight}
    {@attach trapFocus}
  >
    {#if title || showClose}
      <div class="kit-modal-header">
        {#if title}
          <span class="kit-modal-title">{title}</span>
        {/if}
        {#if showClose}
          <IconButton
            size="sm"
            class="kit-modal-close"
            ariaLabel={closeLabel}
            onclick={() => onclose?.()}
          >
            <XIcon size="14" strokeWidth="2" aria-hidden="true" />
          </IconButton>
        {/if}
      </div>
    {/if}
    {#if children}
      <div
        class="kit-modal-body"
        {@attach marksBlank}
        {@attach overlayScrollbars({ axis: "both", host: panelEl })}
      >
        {@render children()}
      </div>
    {/if}
    {#if footer}
      <div class="kit-modal-footer">
        {@render footer()}
      </div>
    {/if}
  </div>
</div>

<style>
  .kit-modal-overlay {
    position: fixed;
    inset: 0;
    background: var(--overlay-bg, rgba(0, 0, 0, 0.3));
    -webkit-backdrop-filter: var(--overlay-filter, none);
    backdrop-filter: var(--overlay-filter, none);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: var(--z-overlay);
  }

  /* A modal is a transient floating surface, so it takes --border-modal,
   * falling back to the popover edge.
   * Its fill is --bg-modal: the popover surface in light, and the plain
   * surface in dark, where the scrim already sets it apart. */
  .kit-modal-panel {
    background: var(--bg-modal);
    border: var(--border-width) solid var(--border-modal, var(--border-popover));
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-lg);
    /* No overflow: hidden — the header must be able to overlay the
     * panel's border (see the band comment below); children clip their
     * own corners instead. */
    display: flex;
    flex-direction: column;
    /* The fallback, not the cap. maxHeight is applied inline and inline wins,
     * so this is what a browser too old for svh is left with: without it, such
     * a browser drops the inline declaration as invalid and the panel ends up
     * with no cap at all, which is worse than the bug below.
     *
     * The cap itself is the maxHeight prop. It defaults to
     * svh rather than vh because on a mobile browser 100vh is the height the
     * page gets when the URL bar is hidden, so a panel capped with it can be
     * taller than what is on screen and the footer is what goes: measured
     * through Emulation.setSmallViewportHeightDifferenceOverride at a 120px
     * allowance, 100vh reports 784 where 664 is visible. svh is the height
     * visible whenever the bar is shown, which is the one height always on
     * screen; dvh is the height right now, and a panel using it resizes as
     * the bar hides and reappears, moving a dialog while it is in use. */
    max-height: calc(100vh - 64px);
  }

  .kit-modal-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-5);
    padding: var(--space-3) var(--card-pad-inline);
    /* Distinct from the body surface by default so the header reads as a
     * separate band, not just bolder body text. */
    background: var(--bg-inset);
    /* The band owns every border segment it touches: it pulls out over
     * the panel's border and draws its own, so a toned band can tint its
     * top AND side edges — a grey side edge beside the tinted band reads
     * as a bug (the tone applies to the toned region's whole border
     * area, same principle as the borderless SegmentedControl). */
    margin: calc(-1 * var(--border-width)) calc(-1 * var(--border-width)) 0;
    border: var(--border-width) solid var(--border-modal, var(--border-popover));
    border-radius: var(--radius-lg) var(--radius-lg) 0 0;
    flex-shrink: 0;
  }

  .kit-modal-title {
    font-size: var(--font-size-md);
    font-weight: var(--font-weight-semibold, 600);
    line-height: 1.3;
    color: var(--text-primary);
  }

  /* The panel takes focus only so keyboard focus starts inside the dialog;
   * it is not a control, so it keeps its border instead of a focus ring.
   * Controls inside keep theirs. */
  .kit-modal-panel:focus-visible {
    outline: none;
  }

  /* Tinted header bands for semantic tones: the panel's data-kit-tone
   * opts into the shared tone map + band recipe in theme.css (9% band,
   * 30% border, 72% AA-safe ink — rationale documented there), and the
   * band, borders, title, and close button all follow.
   *
   * Tone reaches the band's full border area (top, sides, and the
   * divider below) via the header's own border. Headerless toned modals
   * render no header element, so no stray colored edge. */
  .kit-modal-panel[data-kit-tone] {
    /* The shared recipe mixes over the plain surface and default border.
     * The panel fills with --bg-modal, so the band mixes over that and
     * stays matched to the panel in either theme. Same 9% and 30% ratios. */
    --kit-tone-band-bg: color-mix(in srgb, var(--kit-tone) 9%, var(--bg-modal));
    --kit-tone-border: color-mix(
      in srgb,
      var(--kit-tone) 30%,
      var(--border-modal, var(--border-popover))
    );
  }

  .kit-modal-panel[data-kit-tone] .kit-modal-header {
    background: var(--kit-tone-band-bg);
    border-color: var(--kit-tone-border);
  }

  .kit-modal-panel[data-kit-tone] .kit-modal-title {
    color: var(--kit-tone-ink);
  }

  .kit-modal-panel[data-kit-tone] :global(.kit-modal-close) {
    color: var(--kit-tone-ink);
  }

  .kit-modal-panel[data-kit-tone] :global(.kit-modal-close):hover {
    /* Keep the contrast-safe mixed ink on hover too — raw amber/green on
     * the tinted band would dip below AA. Only the background changes. */
    color: var(--kit-tone-ink);
    background: color-mix(in srgb, var(--kit-tone) 14%, transparent);
  }

  /* The close chrome is a stock IconButton; only its placement in the
   * header lives here. */
  .kit-modal-header :global(.kit-modal-close) {
    margin-left: auto;
    /* The header's 16px side padding is for text; pull the button's box
     * back out so its edge gap matches the 6px vertical padding. */
    margin-right: calc(var(--space-3) - var(--space-6));
  }

  /* A title-only confirmation has nothing to say in its body, and a body whose
   * content is all conditional can render nothing; either way no empty band
   * sits between the header and the footer. */
  .kit-modal-body:empty {
    display: none;
  }

  /* White space alone takes no height, so the band is only padding. The body
   * stays shown: a text that arrives can take the focus at once, before the
   * mark is gone. */
  .kit-modal-body:global([data-kit-blank]):not(:has(> :global(*))) {
    padding-block: 0;
  }

  .kit-modal-body {
    padding: var(--card-pad-inline);
    overflow-y: auto;
    color: var(--text-secondary);
    font-size: var(--font-size-md);
  }

  /* Without an overflow clip on the panel, the scrollable body rounds
   * its own corners (scrollbar included) where it meets the panel's
   * rounded edge. */
  .kit-modal-body:first-child {
    border-top-left-radius: calc(var(--radius-lg) - var(--border-width));
    border-top-right-radius: calc(var(--radius-lg) - var(--border-width));
  }

  /* The footer, if any, comes after it, and so do the scrollbars. */
  .kit-modal-body:not(:has(~ .kit-modal-footer)) {
    border-bottom-left-radius: calc(var(--radius-lg) - var(--border-width));
    border-bottom-right-radius: calc(var(--radius-lg) - var(--border-width));
  }

  .kit-modal-footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: var(--row-gap);
    padding: var(--card-pad-block) var(--card-pad-inline);
    border-top: 1px solid var(--border-modal, var(--border-popover));
    flex-shrink: 0;
  }
</style>

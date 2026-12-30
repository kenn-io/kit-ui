<script lang="ts">
  import XIcon from "@lucide/svelte/icons/x";
  import {
    dismissFlash,
    getFlashes,
    runFlashAction,
    type FlashTone,
  } from "../stores/flash.svelte.js";
  import { overlayScrollbars } from "../utils/overlay-scrollbars.js";
  import IconButton from "./IconButton.svelte";

  interface Props {
    /** Distance from the top of the viewport, e.g. below an app header. */
    top?: string;
    /** Screen-reader severity prefixes per tone — tone must not be
     * color-only, so for semantic tones an empty override falls back to
     * the English default rather than suppressing the prefix. Only
     * `neutral` (no tone signal to convey) stays prefix-less. */
    toneLabels?: Partial<Record<FlashTone, string>>;
  }

  const DEFAULT_TONE_LABELS: Record<FlashTone, string> = {
    neutral: "",
    info: "Info",
    success: "Success",
    warning: "Warning",
    danger: "Error",
  };

  let { top = "44px", toneLabels = {} }: Props = $props();

  function toneLabel(tone: FlashTone): string {
    if (tone === "neutral") return "";
    // Guard the a11y contract: a semantic tone with an empty label would
    // be color-only, so blank overrides fall back to the default.
    return toneLabels[tone]?.trim() || DEFAULT_TONE_LABELS[tone];
  }

  const flashes = $derived(getFlashes());
  let stackEl = $state<HTMLDivElement>();
</script>

{#if flashes.length > 0}
  <!-- width: max-content on the stack + width: 100% on each banner makes
       the widest message set the width for all of them. -->
  <div class="kit-flash-stack" style:top style:--kit-flash-top={top} bind:this={stackEl}>
    <div
      class="kit-flash-stack__viewport"
      {@attach overlayScrollbars({ axis: "y", host: stackEl })}
    >
      {#each flashes as flash (flash.id)}
        {@const tone = flash.tone ?? "neutral"}
        <div
          class="kit-flash-banner"
          data-kit-tone={tone === "neutral" ? undefined : tone}
          role="status"
        >
          <span class="kit-flash-banner__text">
            <!-- Non-color tone signal for assistive tech (tone must never be
                 color-only); visually hidden, announced as a severity prefix. -->
            {#if toneLabel(tone)}<span class="kit-sr-only">
                {toneLabel(tone)}:
              </span>{/if}{flash.message}
          </span>
          {#if flash.action}
            <button
              type="button"
              class="kit-flash-banner__action"
              onclick={() => runFlashAction(flash.id)}
            >
              {flash.action.label}
            </button>
          {/if}
          <IconButton
            size="sm"
            class="kit-flash-banner__dismiss"
            ariaLabel="Dismiss"
            onclick={() => dismissFlash(flash.id)}
          >
            <XIcon size="14" strokeWidth="2" aria-hidden="true" />
          </IconButton>
          <div
            class="kit-flash-banner__progress"
            style:animation-duration="{flash.durationMs}ms"
            aria-hidden="true"
          ></div>
        </div>
      {/each}
    </div>
  </div>
{/if}

<style>
  /* The stack reads as one card: the container owns radius/shadow, but
   * each banner draws its OWN border (Modal band principle: a toned
   * region's border area takes its tone; a single grey stack border
   * would leave toned banners with grey edges). */
  .kit-flash-stack {
    position: fixed;
    left: 50%;
    transform: translateX(-50%);
    z-index: var(--z-overlay);
    display: flex;
    flex-direction: column;
    align-items: stretch;
    width: max-content;
    max-width: min(480px, calc(100vw - 32px));
    /* Long wrapped messages can outgrow the count cap — scroll inside the
     * card rather than pushing dismiss buttons off-screen. Sized from the
     * actual `top` offset (mirrored into the custom property) plus a
     * matching bottom margin. */
    max-height: calc(100vh - var(--kit-flash-top, 44px) - 52px);
    overflow: hidden;
    background: var(--bg-surface);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-lg);
  }

  .kit-flash-stack__viewport {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
  }

  .kit-flash-banner {
    box-sizing: border-box;
    position: relative;
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 8px 16px;
    font-size: var(--font-size-md);
    color: var(--text-primary);
    border: var(--border-width) solid var(--border-default);
  }

  .kit-flash-banner:first-child {
    border-top-left-radius: var(--radius-md);
    border-top-right-radius: var(--radius-md);
  }

  .kit-flash-banner:last-child {
    border-bottom-left-radius: var(--radius-md);
    border-bottom-right-radius: var(--radius-md);
  }

  /* Stacked banners share one edge: the upper banner's bottom border
   * wins it (its tone bleeds down), so the lower banner drops its top
   * border instead of doubling up. */
  .kit-flash-banner + .kit-flash-banner {
    border-top: 0;
  }

  /* Semantic tones opt into the shared data-kit-tone map + band recipe in
   * theme.css (same band as the Modal header — by construction now, not by
   * copied percentages); band, ink, and countdown bar all derive from it. */
  .kit-flash-banner[data-kit-tone] {
    background: var(--kit-tone-band-bg);
    color: var(--kit-tone-ink);
    border-color: var(--kit-tone-border);
  }

  .kit-flash-banner__text {
    flex: 1;
    min-width: 0;
    /* Long messages wrap at the stack's max-width; unbroken tokens
     * (URLs, ids) break rather than overflowing the card. */
    overflow-wrap: anywhere;
  }

  /* The action is a text button in the banner's ink: the message stays
   * the primary content and the action reads as its follow-up. Long or
   * translated labels wrap within half the banner so the message and the
   * dismiss button keep their room on narrow screens. */
  .kit-flash-banner__action {
    flex: 0 1 auto;
    max-width: 50%;
    overflow-wrap: anywhere;
    padding: var(--space-1) var(--space-3);
    border: 0;
    border-radius: var(--radius-sm);
    background: none;
    color: var(--kit-tone-ink, var(--accent-blue));
    font: inherit;
    font-weight: var(--font-weight-semibold, 600);
    cursor: pointer;
  }

  .kit-flash-banner__action:hover {
    background: color-mix(in srgb, var(--kit-tone, var(--accent-blue)) 12%, transparent);
  }

  .kit-flash-banner__action:focus-visible {
    outline: var(--focus-ring);
    outline-offset: 1px;
  }

  /* The dismiss chrome is a stock IconButton; only its placement in the
   * banner lives here. Pull the button's box back out of the 16px text
   * padding so its edge gap matches the 8px vertical padding (same trick
   * as Modal's close). */
  .kit-flash-banner :global(.kit-flash-banner__dismiss) {
    margin-right: calc(var(--space-4) - var(--space-6));
  }

  .kit-flash-banner[data-kit-tone] :global(.kit-flash-banner__dismiss) {
    color: var(--kit-tone-ink);
  }

  .kit-flash-banner[data-kit-tone] :global(.kit-flash-banner__dismiss):hover {
    background: color-mix(in srgb, var(--kit-tone) 16%, var(--bg-surface));
  }

  /* Countdown to auto-dismiss: full width at show time, empty when the
   * timer fires. Each banner is keyed by flash id, so the animation runs
   * once per flash. */
  .kit-flash-banner__progress {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 2px;
    background: var(--kit-tone, var(--accent-blue));
    transform-origin: left;
    animation-name: kit-flash-countdown;
    animation-timing-function: linear;
    animation-fill-mode: forwards;
  }

  @keyframes kit-flash-countdown {
    from {
      transform: scaleX(1);
    }
    to {
      transform: scaleX(0);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .kit-flash-banner__progress {
      animation: none;
      transform: scaleX(1);
    }
  }
</style>

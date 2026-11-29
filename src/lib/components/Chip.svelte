<script module lang="ts">
  export type ChipSize = "xs" | "sm" | "md";
  export type ChipTone =
    | "muted"
    | "neutral"
    | "success"
    | "warning"
    | "danger"
    | "info"
    | "merged"
    | "canceled"
    | "workspace";
</script>

<script lang="ts">
  import type { Snippet } from "svelte";

  interface Props {
    size?: ChipSize;
    tone?: ChipTone;
    dot?: boolean;
    interactive?: boolean;
    uppercase?: boolean;
    title?: string | undefined;
    style?: string | undefined;
    expanded?: boolean | undefined;
    disabled?: boolean;
    class?: string;
    ariaLabel?: string | undefined;
    dataTestid?: string | undefined;
    onclick?: ((event: MouseEvent) => void) | undefined;
    children?: Snippet | undefined;
    trailing?: Snippet | undefined;
  }

  let {
    size = "md",
    tone = undefined,
    dot = false,
    interactive = false,
    uppercase = true,
    title = undefined,
    style = undefined,
    expanded = undefined,
    disabled = false,
    class: className = "",
    ariaLabel = undefined,
    dataTestid = undefined,
    onclick = undefined,
    children,
    trailing,
  }: Props = $props();
</script>

{#if interactive}
  <button
    type="button"
    class={[
      "kit-chip",
      "kit-control-states",
      `kit-chip--${size}`,
      tone ? `kit-chip--tone-${tone}` : undefined,
      {
        "kit-chip--interactive": interactive,
        "kit-chip--plain-case": !uppercase,
      },
      className,
    ]}
    {title}
    {style}
    aria-expanded={expanded}
    aria-label={ariaLabel}
    data-testid={dataTestid}
    {disabled}
    {onclick}
    >{#if dot}<span class="kit-chip__dot" aria-hidden="true"></span>{/if}{#if children}<span
        class="kit-chip__label">{@render children()}</span
      >{/if}{#if trailing}<span class="kit-chip__trailing">{@render trailing()}</span>{/if}</button
  >
{:else}
  <span
    class={[
      "kit-chip",
      `kit-chip--${size}`,
      tone ? `kit-chip--tone-${tone}` : undefined,
      {
        "kit-chip--plain-case": !uppercase,
      },
      className,
    ]}
    {title}
    {style}
    aria-label={ariaLabel}
    data-testid={dataTestid}
    >{#if dot}<span class="kit-chip__dot" aria-hidden="true"></span>{/if}{#if children}<span
        class="kit-chip__label">{@render children()}</span
      >{/if}{#if trailing}<span class="kit-chip__trailing">{@render trailing()}</span>{/if}</span
  >
{/if}

<style>
  .kit-chip {
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    font-weight: var(--font-weight-semibold, 600);
    line-height: 1;
    letter-spacing: var(--letter-spacing-label, 0.03em);
    text-transform: var(--label-transform, uppercase);
    vertical-align: middle;
    white-space: nowrap;
  }

  /* Pill radius on every size — a large fixed value clamps to half the
   * rendered height, so the shape stays consistent across sizes. Font sizes
   * are fixed tokens (not em-relative), one ladder step apart, so xs < sm <
   * md is visible regardless of the surrounding text size.
   *
   * A round end takes horizontal room away from the label: on average
   * half-height × (1 − π/4). The label gets that room back as a margin at
   * each end it touches, so its space reads as wide as the padding. A dot
   * at the start already sits centered in the round end and needs none. */
  .kit-chip {
    --kit-chip-text-inset: calc(var(--kit-chip-height) / 2 * (1 - pi / 4));
  }

  .kit-chip__label:first-child {
    margin-inline-start: var(--kit-chip-text-inset);
  }

  .kit-chip__label:last-child {
    margin-inline-end: var(--kit-chip-text-inset);
  }

  .kit-chip--xs {
    --kit-chip-height: 16px;
    min-height: var(--kit-chip-height);
    padding: 1px 6px;
    border-radius: 999px;
    font-size: var(--font-size-2xs);
    line-height: 1.15;
  }

  .kit-chip--sm {
    --kit-chip-height: 18px;
    min-height: var(--kit-chip-height);
    padding: 0 6px;
    border-radius: 999px;
    font-size: var(--font-size-xs);
  }

  .kit-chip--md {
    --kit-chip-height: 22px;
    min-height: var(--kit-chip-height);
    padding: 0 8px;
    border-radius: 999px;
    font-size: var(--font-size-sm);
  }

  .kit-chip--interactive {
    appearance: none;
    border: none;
    cursor: pointer;
    font-family: inherit;
    transition: opacity var(--transition-fast) var(--transition-ease, ease);
  }

  .kit-chip--interactive:hover:not(:disabled) {
    opacity: 0.8;
  }

  .kit-chip--interactive:disabled {
    opacity: var(--opacity-disabled);
    cursor: not-allowed;
  }

  .kit-chip--plain-case {
    text-transform: none;
    letter-spacing: normal;
  }

  .kit-chip__dot {
    width: 6px;
    height: 6px;
    border-radius: var(--radius-dot, 50%);
    background: currentColor;
    flex-shrink: 0;
  }

  .kit-chip__label {
    min-width: 0;
    padding-block: 0.1em;
    margin-block: -0.1em;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* Icons composed into the label would otherwise sit on the text baseline
   * and misalign against uppercase labels. The label span must stay inline
   * (flex would break the ellipsis above), so center via vertical-align; the
   * negative block margin keeps an icon taller than the 1-unit line-height
   * from growing the line box and thus the chip. `middle` keys off the
   * x-height, which reads ~0.1em low next to uppercase text — the transform
   * nudges the icon from the x-height midline to the cap-height midline
   * (font-adaptive via ex/cap units) without touching layout. */
  .kit-chip__label :global(svg) {
    vertical-align: middle;
    margin-block: -0.2em;
    transform: translateY(calc((1ex - 1cap) / 2));
  }

  /* Trailing indicator (e.g. a dropdown chevron) — a flex child outside the
   * label span, so it centers exactly and stays visible when the label
   * truncates. */
  .kit-chip__trailing {
    display: inline-flex;
    align-items: center;
    flex-shrink: 0;
  }

  .kit-chip--xs .kit-chip__dot {
    width: 5px;
    height: 5px;
  }

  /* Tone ink mixes 65% toward --text-primary — the band-ink principle
   * from theme.css, one step deeper than the band's 72% because chips run
   * a 15% tint (their pill identity) instead of the 9-12% band tints;
   * amber is the binding constraint for AA at 13px (kata y1v0). Raw
   * light-theme accents measure 2.7-4.2 : 1 on the tint. */
  .kit-chip--tone-success {
    background: color-mix(in srgb, var(--accent-green) 15%, transparent);
    color: color-mix(in srgb, var(--accent-green) 65%, var(--text-primary));
  }

  .kit-chip--tone-danger {
    background: color-mix(in srgb, var(--accent-red) 15%, transparent);
    color: color-mix(in srgb, var(--accent-red) 65%, var(--text-primary));
  }

  .kit-chip--tone-warning {
    background: color-mix(in srgb, var(--accent-amber) 15%, transparent);
    color: color-mix(in srgb, var(--accent-amber) 65%, var(--text-primary));
  }

  .kit-chip--tone-merged {
    background: color-mix(in srgb, var(--accent-purple) 15%, transparent);
    color: color-mix(in srgb, var(--accent-purple) 65%, var(--text-primary));
  }

  .kit-chip--tone-info {
    background: color-mix(in srgb, var(--accent-blue) 15%, transparent);
    color: color-mix(in srgb, var(--accent-blue) 65%, var(--text-primary));
  }

  /* Muted/canceled are DELIBERATELY low-contrast — de-emphasis is their
   * entire meaning, so they sit below AA by design (documented exception
   * in the contrast suite's baseline; every semantic tone above clears
   * 4.5:1). Muted dips below even --text-muted so it reads clearly
   * quieter than the retuned tone inks in both themes. */
  .kit-chip--tone-muted {
    background: var(--bg-inset);
    color: color-mix(in srgb, var(--text-muted) 75%, var(--bg-inset));
  }

  .kit-chip--tone-canceled {
    background: color-mix(in srgb, var(--text-muted) 15%, transparent);
    color: var(--text-muted);
  }

  .kit-chip--tone-neutral {
    background: var(--bg-inset);
    color: var(--text-secondary);
  }

  .kit-chip--tone-workspace {
    background: color-mix(in srgb, var(--accent-teal, var(--accent-green)) 15%, transparent);
    color: color-mix(in srgb, var(--accent-teal, var(--accent-green)) 65%, var(--text-primary));
  }
</style>

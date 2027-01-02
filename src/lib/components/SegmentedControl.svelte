<script module lang="ts">
  import type { SegmentedControlTone, SegmentedControlOption } from "./segmented-control.js";

  export type { SegmentedControlTone, SegmentedControlOption };
</script>

<script lang="ts">
  import type { Snippet } from "svelte";

  interface Props {
    options: SegmentedControlOption[];
    value: string;
    onchange: (value: string) => void;
    /** Accessible name for the group. */
    ariaLabel?: string;
    /** Custom segment content (icons, counts, icon+text) rendered in
     * place of the label text. `option.label` stays the accessible name
     * — it becomes the button's aria-label — so icon-only segments keep
     * a readable name for assistive tech. */
    segment?: Snippet<[SegmentedControlOption, boolean]>;
    /** Stretch to the container width, segments sharing space equally. */
    block?: boolean;
    /** boxed (default): inset pad with a floating surface pill.
     * borderless: flat strip of flush segments, the active one tinted
     * with the accent. Segments draw their own borders, so the border
     * around the active segment takes the accent-tinted color (the Modal
     * tone-border fixup) instead of a uniform outer line fighting the
     * selection. */
    variant?: "boxed" | "borderless";
    disabled?: boolean;
    /** A change is being saved: presses do nothing, and the keyboard focus
     * stays. Wins over `disabled`. */
    busy?: boolean;
    class?: string;
  }

  let {
    options,
    value,
    onchange,
    ariaLabel = undefined,
    segment = undefined,
    block = false,
    variant = "boxed",
    disabled = false,
    busy = false,
    class: className = "",
  }: Props = $props();

  let groupEl = $state<HTMLDivElement>();

  function select(option: SegmentedControlOption): void {
    if (busy || disabled || option.disabled) return;
    if (option.value !== value) onchange(option.value);
  }

  // The one segment Tab lands on: the chosen one, or the first enabled
  // segment when no enabled segment is chosen (unset, stale, or disabled).
  const tabStop = $derived.by(() => {
    const enabled = options.filter((o) => !o.disabled);
    return (enabled.find((o) => o.value === value) ?? enabled[0])?.value;
  });

  const STEPS: Record<string, number> = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 };

  // Roving focus: all four arrows move the selection like a radio group,
  // stepping from the focused segment and wrapping past disabled ones.
  function handleKeydown(event: KeyboardEvent, from: SegmentedControlOption): void {
    const delta = STEPS[event.key];
    if (delta === undefined) return;
    event.preventDefault();
    if (busy) return;
    const enabled = options.filter((o) => !o.disabled);
    if (enabled.length === 0) return;
    const current = enabled.findIndex((o) => o.value === from.value);
    const start = current === -1 ? (delta === 1 ? -1 : 0) : current;
    const next = enabled[(start + delta + enabled.length) % enabled.length];
    if (!next) return;
    onchange(next.value);
    const index = options.findIndex((o) => o.value === next.value);
    const buttons = groupEl?.querySelectorAll<HTMLButtonElement>("button");
    buttons?.[index]?.focus();
  }
</script>

<div
  class={[
    "kit-segmented",
    `kit-segmented--${variant}`,
    { "kit-segmented--block": block },
    className,
  ]}
  role="radiogroup"
  aria-label={ariaLabel}
  aria-busy={busy || undefined}
  bind:this={groupEl}
>
  {#each options as option (option.value)}
    <button
      class="kit-segmented__btn kit-control-states"
      class:active={option.value === value}
      data-kit-tone={option.tone}
      type="button"
      role="radio"
      aria-checked={option.value === value}
      aria-label={segment ? option.label : undefined}
      tabindex={option.value === tabStop ? 0 : -1}
      title={option.title}
      disabled={(disabled && !busy) || option.disabled}
      aria-disabled={(busy && !option.disabled) || undefined}
      onmousedowncapture={(event) => {
        // Or the next arrow key would step from a segment that is not chosen.
        if (busy) event.preventDefault();
      }}
      onclick={() => select(option)}
      onkeydown={(event) => handleKeydown(event, option)}
    >
      {#if segment}
        {@render segment(option, option.value === value)}
      {:else}
        <span class="kit-segmented__label" data-label={option.label}>{option.label}</span>
      {/if}
    </button>
  {/each}
</div>

<style>
  @property --kit-segmented-half {
    syntax: "<length>";
    inherits: false;
    initial-value: 0px;
  }
  .kit-segmented {
    --kit-segmented-radius: var(--kit-control-radius, var(--radius-sm));
    --kit-segmented-height: var(--kit-control-height, 24px);
    --kit-segmented-half: calc(var(--kit-segmented-height) / 2);
    --kit-segmented-ratio: tan(
      atan2(min(var(--kit-segmented-radius), var(--kit-segmented-half)), var(--kit-segmented-half))
    );
    --kit-segmented-curve: calc(
      var(--kit-segmented-half) * var(--kit-segmented-ratio) * var(--kit-segmented-ratio) *
        (1 - pi / 4)
    );
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    min-height: var(--kit-segmented-height);
    gap: 1px;
    background: var(--bg-inset);
    border-radius: var(--kit-segmented-radius);
    padding: 2px;
    box-shadow: var(--shadow-sunken, none);
  }

  .kit-segmented--block {
    display: flex;
    width: 100%;
  }

  /* A block track has a fixed width, and its labels are rem. When enlarged
   * labels no longer fit one row, segments move to a second row and the
   * track grows, instead of the last segment hanging out of the track.
   * The borderless strip shares borders between neighbors, so it stays on
   * one row. */
  .kit-segmented--block:not(.kit-segmented--borderless) {
    flex-wrap: wrap;
  }

  .kit-segmented__btn {
    /* Flex so snippet content (icon + text) aligns and gaps cleanly;
     * inherited line-height keeps text-only segments unchanged. */
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-2);
    padding: 3px calc(10px + var(--kit-segmented-curve));
    border: 0;
    background: transparent;
    font-family: inherit;
    font-size: var(--kit-control-font-size, var(--font-size-xs));
    font-weight: var(--font-weight-medium, 500);
    color: var(--text-muted);
    border-radius: max(0px, calc(var(--kit-segmented-radius) - 1px));
    cursor: pointer;
    transition:
      background var(--transition-fast) var(--transition-ease, ease),
      color var(--transition-fast) var(--transition-ease, ease);
    white-space: nowrap;
  }

  /* Per-segment accent comes from the shared data-kit-tone map in
   * theme.css; untoned segments fall back to the historical active-blue
   * via var(--kit-tone, var(--accent-blue)).
   *
   * Toned active ink follows the shared band recipe (72% toward
   * --text-primary keeps small text at AA on the tint) — applies to the
   * boxed pill too so a toned option reads consistently across variants. */
  .kit-segmented__btn[data-kit-tone].active {
    color: var(--kit-tone-ink);
  }

  .kit-segmented--block .kit-segmented__btn {
    flex: 1;
    padding-inline: 6px;
  }

  /* The shared selected idiom (theme.css). It stays at full strength when
   * the whole control is disabled, so a read-only setting still shows
   * which option is chosen. */
  .kit-segmented__btn.active {
    background: var(--selected-strong-bg);
    color: var(--text-primary);
    font-weight: var(--selected-strong-weight);
    box-shadow: var(--shadow-raised, var(--selected-strong-edge));
  }

  .kit-segmented__btn:hover:not(.active):not(:disabled, [aria-disabled="true"]) {
    color: var(--text-primary);
  }

  .kit-segmented__btn:focus-visible {
    outline: var(--focus-ring);
    outline-offset: -2px;
  }

  .kit-segmented__btn:disabled {
    opacity: var(--opacity-disabled);
    cursor: not-allowed;
  }

  /* Repeated to beat the shared aria-disabled dimming in theme.css. */
  .kit-segmented__btn.kit-segmented__btn[aria-disabled="true"] {
    opacity: 1;
    cursor: progress;
  }

  .kit-segmented__btn.active:disabled {
    opacity: 1;
  }

  /* Borderless (flat strip) variant: flush segments sharing hairline
   * borders. Each segment owns its border so a segment's border area can
   * take its own tone (the Modal band principle) — the outer border is
   * never one uniform color around a tinted pill. Shared-edge precedence:
   * the ACTIVE segment's border wins its edges; between inactive
   * neighbors the LEFTMOST segment's right border owns the shared edge
   * (segments after the first drop their left border, so nothing
   * overlaps by default). */
  .kit-segmented--borderless {
    --kit-segmented-selected-weight: var(--font-weight-semibold, 600);
    gap: 0;
    padding: 0;
    background: transparent;
    box-shadow: none;
  }

  .kit-segmented--borderless .kit-segmented__btn {
    position: relative;
    min-height: var(--kit-control-height, 24px);
    padding: 4px 10px;
    border: var(--border-width) solid var(--edge-control, var(--border-default));
    border-radius: 0;
  }

  .kit-segmented--borderless .kit-segmented__btn + .kit-segmented__btn {
    border-left-width: 0;
  }

  /* Active trumps leftmost: it restores its left border and pulls over
   * the left neighbor's right border, its z-index winning the overlap. */
  .kit-segmented--borderless .kit-segmented__btn + .kit-segmented__btn.active {
    border-left-width: var(--border-width);
    margin-left: calc(-1 * var(--border-width));
  }

  .kit-segmented--borderless .kit-segmented__btn:first-child {
    border-radius: var(--kit-segmented-radius) 0 0 var(--kit-segmented-radius);
    padding-inline-start: calc(10px + var(--kit-segmented-curve));
  }

  .kit-segmented--borderless .kit-segmented__btn:last-child {
    border-radius: 0 var(--kit-segmented-radius) var(--kit-segmented-radius) 0;
    padding-inline-end: calc(10px + var(--kit-segmented-curve));
  }

  /* A lone segment matches first- and last-child; last-child's radius
   * would square the left corners without this. */
  .kit-segmented--borderless .kit-segmented__btn:only-child {
    border-radius: var(--kit-segmented-radius);
  }

  /* Toned segments carry their color while inactive too: tinted border
   * (30% mix, same as the active edge) and ink mixed toward
   * --text-secondary — deliberately quieter than the active band's
   * --kit-tone-ink. */
  .kit-segmented--borderless .kit-segmented__btn[data-kit-tone]:not(.active) {
    border-color: var(--kit-tone-border);
    color: color-mix(in srgb, var(--kit-tone) 72%, var(--text-secondary));
  }

  /* The label stacks over a hidden copy at the selected weight, so a segment
   * is as wide chosen as not and choosing one never shifts its neighbours.
   * The second content declaration keeps the copy out of the accessible
   * name; a browser without that syntax keeps the first, and visibility
   * hidden does the same job. */
  .kit-segmented__label {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
  }

  .kit-segmented__label::after {
    content: attr(data-label);
    content: attr(data-label) / "";
    height: 0;
    overflow: hidden;
    visibility: hidden;
    font-weight: var(--kit-segmented-selected-weight, var(--selected-strong-weight));
    user-select: none;
    pointer-events: none;
  }

  /* Active fill is 12% toward transparent (not the 9%-toward-surface band
   * recipe): segments sit on arbitrary surfaces, so the tint must let the
   * underlying background through. */
  .kit-segmented--borderless .kit-segmented__btn.active {
    background: color-mix(in srgb, var(--kit-tone, var(--accent-blue)) 12%, transparent);
    color: color-mix(in srgb, var(--kit-tone, var(--accent-blue)) 72%, var(--text-primary));
    font-weight: var(--kit-segmented-selected-weight);
    border-color: color-mix(
      in srgb,
      var(--kit-tone, var(--accent-blue)) 30%,
      var(--border-default)
    );
    box-shadow: none;
    z-index: 1;
  }

  .kit-segmented--borderless
    .kit-segmented__btn:hover:not(.active):not(:disabled, [aria-disabled="true"]) {
    background: var(--bg-surface-hover);
    color: var(--text-secondary);
  }

  .kit-segmented--borderless
    .kit-segmented__btn[data-kit-tone]:hover:not(.active):not(:disabled, [aria-disabled="true"]) {
    color: color-mix(in srgb, var(--kit-tone) 82%, var(--text-primary));
  }

  @media (forced-colors: active) {
    .kit-segmented:not(.kit-segmented--borderless) {
      border: var(--border-width, 1px) solid ButtonBorder;
    }

    .kit-segmented__btn.active,
    .kit-segmented__btn[data-kit-tone].active,
    .kit-segmented--borderless .kit-segmented__btn.active {
      forced-color-adjust: none;
      background: SelectedItem;
      color: SelectedItemText;
      border-color: SelectedItem;
      box-shadow: none;
    }

    .kit-segmented__btn:disabled:not(.active) {
      opacity: 1;
      color: GrayText;
    }

    .kit-segmented__btn.active:disabled,
    .kit-segmented--borderless .kit-segmented__btn.active:disabled {
      background: GrayText;
      color: Canvas;
      border-color: GrayText;
    }
  }
</style>

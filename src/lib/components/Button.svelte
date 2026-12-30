<script module lang="ts">
  import type { ButtonTone, ButtonSurface, ButtonSize } from "./button.js";

  export type { ButtonTone, ButtonSurface, ButtonSize };
</script>

<script lang="ts">
  import type { Snippet } from "svelte";
  import type { AriaAttributes } from "svelte/elements";
  import Spinner from "./Spinner.svelte";

  interface Props {
    tone?: ButtonTone;
    surface?: ButtonSurface;
    size?: ButtonSize;
    type?: "button" | "submit" | "reset";
    /** A busy button stays focusable and keeps its resting colors. When busy
     * clears, disabled applies with the focus behavior set by focusableWhenDisabled. */
    disabled?: boolean;
    /** Keep a disabled button focusable so its explanation can be reached. */
    focusableWhenDisabled?: boolean;
    /** Dims the label and icons under a centered spinner and ignores
     * clicks, keeping the button's size, colors, and focus. Takes precedence
     * over `disabled`. */
    busy?: boolean;
    /** Accessible name while busy; falls back to `ariaLabel`, then `label`. */
    busyLabel?: string | undefined;
    title?: string | undefined;
    ariaLabel?: string | undefined;
    ariaDescribedby?: string | undefined;
    label?: string;
    shortLabel?: string;
    ariaExpanded?: boolean;
    ariaCurrent?: AriaAttributes["aria-current"] | undefined;
    class?: string;
    onclick?: ((event: MouseEvent) => void) | undefined;
    children?: Snippet;
    trailing?: Snippet;
  }

  let {
    tone = "neutral",
    surface = "outline",
    size = "md",
    type = "button",
    disabled = false,
    focusableWhenDisabled = false,
    busy = false,
    busyLabel = undefined,
    title = undefined,
    ariaLabel = undefined,
    ariaDescribedby = undefined,
    label = undefined,
    shortLabel = undefined,
    ariaExpanded = undefined,
    ariaCurrent = undefined,
    class: className = "",
    onclick = undefined,
    children,
    trailing,
  }: Props = $props();

  const classes = $derived(
    [
      "kit-button",
      "kit-control-states",
      `kit-button--${tone}`,
      `kit-button--${surface}`,
      `kit-button--${size}`,
      busy && "kit-button--busy",
      children && "kit-button--has-leading",
      trailing && "kit-button--has-trailing",
      className,
    ]
      .filter(Boolean)
      .join(" "),
  );

  const SPINNER_SIZE: Record<ButtonSize, number> = { sm: 10, md: 12, lg: 16 };
  const restingLabel = $derived(ariaLabel ?? (label && shortLabel ? label : undefined));
  const busyName = $derived(busyLabel ?? ariaLabel ?? label);

  // Until the page's code runs, nothing can stop the click on an unavailable
  // button that stays focusable, so the server sends one that does nothing.
  const inertOnServer = $derived(
    typeof window === "undefined" && (busy || (disabled && focusableWhenDisabled)),
  );

  // Runs in the capture phase: a parent's DOM listener can stop the click
  // before Svelte's delegated onclick sees it, and the button's own submit or
  // reset would still happen. A busy click still reaches a clickable parent; a
  // focusable disabled one does not.
  function guardClick(event: MouseEvent) {
    if (busy) {
      event.preventDefault();
    } else if (disabled && focusableWhenDisabled) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  function handleClick(event: MouseEvent) {
    if (!busy) onclick?.(event);
  }

  // Publishes the pointer's element-relative position as --kit-pointer-x/y
  // for themes that paint a cursor-tracking glow (ember's tactile hover in
  // themes.css). Fires only while the pointer is over this button; themes
  // that don't read the vars pay nothing beyond the property write.
  function trackPointer(event: PointerEvent) {
    const el = event.currentTarget as HTMLButtonElement;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--kit-pointer-x", `${event.clientX - rect.left}px`);
    el.style.setProperty("--kit-pointer-y", `${event.clientY - rect.top}px`);
  }
</script>

<button
  type={inertOnServer ? "button" : type}
  class={classes}
  disabled={disabled && !busy && !focusableWhenDisabled}
  {title}
  aria-expanded={ariaExpanded}
  aria-current={ariaCurrent}
  aria-label={busy ? (busyName ?? restingLabel) : restingLabel}
  aria-describedby={ariaDescribedby}
  aria-disabled={busy || (disabled && focusableWhenDisabled) || undefined}
  aria-busy={busy || undefined}
  onclickcapture={guardClick}
  onclick={handleClick}
  onpointermove={trackPointer}
>
  {#if children && !label && !shortLabel}
    <span class="kit-button__children">
      <span class="kit-button__children-text">{@render children()}</span>
    </span>
  {:else if children}
    {@render children()}
  {/if}
  {#if label}
    <span class="kit-button__label"><span class="kit-button__label-text">{label}</span></span>
  {/if}
  {#if shortLabel}
    <span class="kit-button__short-label">
      <span class="kit-button__label-text">{shortLabel}</span>
    </span>
  {/if}
  {#if trailing}
    {@render trailing()}
  {/if}
  {#if busy}
    <span class="kit-button__busy"><Spinner size={SPINNER_SIZE[size]} label={busyName} /></span>
  {/if}
</button>

<style>
  @property --kit-button-half {
    syntax: "<length>";
    inherits: false;
    initial-value: 0px;
  }
  /* The documented properties. Zero specificity, so one class of the app's own
   * sets them. */
  :where(.kit-button) {
    --kit-button-radius: var(--kit-control-radius, var(--radius-sm));
    --kit-button-radius-start: var(--kit-button-radius);
    --kit-button-radius-end: var(--kit-button-radius);
    /* Assumed size of a leading or trailing icon, used as the concentric floor
     * so an edge icon never sits closer to the side edge than to the top and
     * bottom. Override it for icons of another size. */
    --kit-button-icon-size: 14px;
  }

  :where(.kit-button--sm) {
    --kit-button-radius: var(--kit-control-radius, var(--radius-md));
  }

  .kit-button {
    /* The fill of the neutral and danger outline and the neutral soft
     * surfaces: a theme's raised fill at rest, so the button stands lighter
     * than the surface it sits on, and the inset well while pressed or open. */
    --kit-button-fill: var(--bg-raised, var(--bg-inset));
    --kit-button-py: 5px;
    --kit-button-px: 14px;
    --kit-button-min-height: var(--kit-control-height, var(--control-height));
    /* Rounded-end optical balance. A corner of radius r on a control of
     * half-height H removes r²(1 − π/4)/H of horizontal room on average
     * (0 for square corners, ~3px on a 28px pill). A label touching that end
     * gets that room back; an edge icon pulls in by the same amount, clamped
     * to its concentric floor so small stroke icons stay balanced with the
     * label instead of crowding the curve. tan(atan2(a, b)) divides two
     * lengths into a plain number; the half-height is a registered length so it
     * reaches it in px, which WebKitGTK needs to resolve 1lh, em, and rem there. */
    --kit-button-half: calc(
      max(
          var(--kit-button-min-height),
          1lh + 2 * (var(--kit-button-py) + var(--border-width, 1px))
        ) /
        2
    );
    --kit-button-ratio-start: tan(
      atan2(min(var(--kit-button-radius-start), var(--kit-button-half)), var(--kit-button-half))
    );
    --kit-button-ratio-end: tan(
      atan2(min(var(--kit-button-radius-end), var(--kit-button-half)), var(--kit-button-half))
    );
    --kit-button-curve-start: calc(
      var(--kit-button-half) * var(--kit-button-ratio-start) * var(--kit-button-ratio-start) *
        (1 - pi / 4)
    );
    --kit-button-curve-end: calc(
      var(--kit-button-half) * var(--kit-button-ratio-end) * var(--kit-button-ratio-end) *
        (1 - pi / 4)
    );
    --kit-button-icon-floor: calc(
      var(--kit-button-half) - var(--kit-button-icon-size) / 2 - var(--border-width, 1px) -
        var(--kit-button-px)
    );
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: var(--kit-button-min-height);
    font-family: inherit;
    font-size: var(--kit-control-font-size, var(--font-size-md));
    font-weight: var(--font-weight-medium, 500);
    /* A real line box protects ascenders and descenders when consumers clip
     * labels for responsive ellipsis. The reduced block padding keeps the
     * desktop control exactly 28px tall instead of growing it. */
    padding: var(--kit-button-py) var(--kit-button-px);
    border-start-start-radius: var(--kit-button-radius-start);
    border-end-start-radius: var(--kit-button-radius-start);
    border-start-end-radius: var(--kit-button-radius-end);
    border-end-end-radius: var(--kit-button-radius-end);
    cursor: pointer;
    /* Neutral-outline appearance as the base so every tone × surface combo
     * has a sane look — without this, a combo missing a rule below renders
     * with UA button chrome (black border, platform background). */
    background: var(--kit-button-fill);
    color: var(--text-secondary);
    border: var(--border-width) solid var(--edge-control, var(--border-default));
    box-shadow: var(--shadow-raised, none);
    transition:
      background-color var(--transition-fast) var(--transition-ease, ease),
      border-color var(--transition-fast) var(--transition-ease, ease),
      color var(--transition-fast) var(--transition-ease, ease),
      box-shadow var(--transition-fast) var(--transition-ease, ease),
      transform var(--transition-fast) var(--transition-ease, ease),
      opacity var(--transition-fast) var(--transition-ease, ease);
    white-space: nowrap;
    line-height: normal;
  }

  /* The containing block for the busy spinner. Zero specificity, so any
   * position a consumer sets wins; every value but static still contains
   * the spinner. */
  :where(.kit-button) {
    position: relative;
  }

  .kit-button--sm {
    /* The 24px floor contains the protected line box, a 14px icon, and both
     * borders. Touch type remains free to grow the auto block size above it. */
    --kit-button-min-height: var(--control-height-sm);
    --kit-button-py: 2px;
    --kit-button-px: 12px;
    font-size: var(--font-size-sm);
  }

  .kit-button--lg {
    --kit-button-min-height: var(--control-height-lg);
    --kit-button-px: var(--space-5);
  }

  /* A theme can soften the raised highlight on solid fills, where it would
   * read as a bright line. Before the pressed rule, so a pressed solid
   * button still sinks. */
  .kit-button--solid {
    box-shadow: var(--shadow-raised-solid, var(--shadow-raised, none));
  }

  .kit-button:where(:active:not(:disabled, [aria-disabled="true"]), [aria-expanded="true"]) {
    --kit-button-fill: var(--bg-inset);
    box-shadow: var(--shadow-sunken, none);
  }

  .kit-button :global(svg) {
    flex-shrink: 0;
  }

  /* Rounded-end insets (see .kit-button). The busy spinner is absolutely
   * positioned, so it never counts as the item at the end. Explicit leading
   * and trailing classes keep text-node trailing content (such as an arrow)
   * from triggering the end inset on the label. */
  .kit-button > :global(svg:first-child),
  .kit-button > .kit-button__children > .kit-button__children-text > :global(svg:first-child),
  .kit-button > .kit-button__children:has(> .kit-button__children-text:empty) + :global(svg) {
    margin-inline-start: min(
      0px,
      max(var(--kit-button-icon-floor), calc(-1 * var(--kit-button-curve-start)))
    );
  }

  .kit-button > :global(svg:nth-last-child(1 of :not(.kit-button__busy))),
  .kit-button
    > .kit-button__children:nth-last-child(1 of :not(.kit-button__busy))
    > .kit-button__children-text
    > :global(svg:last-child) {
    margin-inline-end: min(
      0px,
      max(var(--kit-button-icon-floor), calc(-1 * var(--kit-button-curve-end)))
    );
  }

  .kit-button:not(.kit-button--has-leading) > .kit-button__label,
  .kit-button:not(.kit-button--has-leading) > .kit-button__short-label {
    margin-inline-start: var(--kit-button-curve-start);
  }

  .kit-button:not(.kit-button--has-trailing) > .kit-button__label,
  .kit-button:not(.kit-button--has-trailing) > .kit-button__short-label {
    margin-inline-end: var(--kit-button-curve-end);
  }

  .kit-button__label,
  .kit-button__short-label,
  .kit-button__children {
    display: inline-flex;
    align-items: center;
    block-size: 1lh;
    min-width: 0;
  }

  .kit-button__label-text,
  .kit-button__children-text {
    display: block;
    /* The clip edge sits 0.25em outside the text on each side, so a label
     * keeps the antialiased edges and overhang of its first and last glyphs
     * at any x and in any theme font. The negative margins keep its layout
     * width unchanged. */
    box-sizing: content-box;
    padding-inline: 0.25em;
    margin-inline: -0.25em;
    min-width: 0;
    max-width: 100%;
    overflow-x: clip;
    overflow-y: visible;
    text-overflow: ellipsis;
    white-space: nowrap;
    text-box-trim: trim-both;
    text-box-edge: cap alphabetic;
  }

  .kit-button__short-label {
    display: none;
  }

  /* Children that hold any element (icons, markup, layout) skip the label
   * treatment: both wrappers drop out of layout, and text wrapping comes from
   * the button again, so each child lays out as if rendered directly. */
  .kit-button__children:has(> .kit-button__children-text > :global(*)),
  .kit-button__children:has(> .kit-button__children-text > :global(*))
    > .kit-button__children-text {
    display: contents;
    white-space: inherit;
  }

  /* Children that render nothing leave no flex item, so they add no gap or
   * inset beside trailing content. */
  .kit-button__children:has(> .kit-button__children-text:empty) {
    display: none;
  }

  /* Busy: the button keeps its resting box, colors, and focus. The class is
   * repeated to beat the shared aria-disabled dimming in theme.css. */
  .kit-button.kit-button--busy[aria-disabled="true"] {
    opacity: 1;
    cursor: progress;
  }

  /* Every child but the spinner dims in place, keeping its space so the
   * button keeps its width. Bare text nodes, such as a trailing arrow, are
   * not elements, so they dim through the text fill instead; each element
   * child resets the fill so its text is not dimmed twice. The spinner draws
   * with borders and keeps the full currentColor. */
  .kit-button--busy {
    -webkit-text-fill-color: color-mix(in srgb, currentColor 35%, transparent);
  }
  .kit-button--busy
    > :global(:not(.kit-button__busy, .kit-button__children:has(> .kit-button__children-text > *))),
  .kit-button--busy > .kit-button__children > .kit-button__children-text > :global(*) {
    opacity: 0.35;
    -webkit-text-fill-color: currentColor;
  }

  /* Fills the button's padding box and centers the spinner there, so its
   * place depends on neither the label's line box nor the button's display
   * or padding. */
  .kit-button__busy {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    pointer-events: none;
  }

  /* The spinner takes the button's ink so it reads on every surface. */
  .kit-button__busy :global(.kit-spinner) {
    border-color: color-mix(in srgb, currentColor 25%, transparent);
    border-top-color: currentColor;
  }

  /* Forced colors paint every border side one system color, so the ring
   * would not visibly turn. Keep the arc distinct from the track. */
  @media (forced-colors: active) {
    .kit-button__busy :global(.kit-spinner) {
      forced-color-adjust: none;
      border-color: GrayText;
      border-top-color: ButtonText;
    }
  }

  /* Neutral outline — cancel / secondary */
  .kit-button--outline.kit-button--neutral {
    background: var(--kit-button-fill);
    color: var(--text-secondary);
    border: var(--border-width) solid var(--edge-control, var(--border-default));
  }
  .kit-button--outline.kit-button--neutral:hover:not(:disabled, [aria-disabled="true"]) {
    background: var(--bg-surface-hover);
    color: var(--text-primary);
  }

  /* Neutral soft — low-emphasis secondary actions */
  .kit-button--soft.kit-button--neutral {
    background: color-mix(in srgb, var(--text-muted) 8%, var(--kit-button-fill));
    color: var(--text-secondary);
    border: var(--border-width) solid color-mix(in srgb, var(--border-default) 80%, transparent);
  }
  .kit-button--soft.kit-button--neutral:hover:not(:disabled, [aria-disabled="true"]) {
    background: var(--bg-surface-hover);
    color: var(--text-primary);
    border-color: var(--border-default);
  }

  /* Danger outline — neutral at rest; hover warns with the shared
   * 9/30/72 toned-band recipe (tint + red ink) instead of flipping to a
   * solid fill, so it moves the same distance on hover as every other
   * outline. The full-red confirmation moment belongs to danger+solid. */
  .kit-button--outline.kit-button--danger {
    background: var(--kit-button-fill);
    color: var(--text-secondary);
    border: var(--border-width) solid var(--edge-control, var(--border-default));
  }
  .kit-button--outline.kit-button--danger:hover:not(:disabled, [aria-disabled="true"]) {
    background: color-mix(in srgb, var(--accent-red) 9%, var(--bg-surface));
    color: color-mix(in srgb, var(--accent-red) 72%, var(--text-primary));
    border-color: color-mix(in srgb, var(--accent-red) 30%, var(--border-default));
  }

  /* Danger solid — destructive confirm */
  .kit-button--solid.kit-button--danger {
    background: var(--accent-red);
    color: var(--bg-surface);
    border: var(--border-width) solid var(--accent-red);
  }
  .kit-button--solid.kit-button--danger:hover:not(:disabled, [aria-disabled="true"]) {
    background: color-mix(in srgb, var(--accent-red) 88%, #000);
    border-color: color-mix(in srgb, var(--accent-red) 88%, #000);
  }

  /* Success solid — merge, confirm. The green is deepened relative to the
   * raw accent: #059669 with light ink sits just below AA for 13px text,
   * and the darker mix clears it in both themes. */
  .kit-button--solid.kit-button--success {
    background: color-mix(in srgb, var(--accent-green) 82%, #000);
    color: var(--bg-surface);
    border: var(--border-width) solid color-mix(in srgb, var(--accent-green) 82%, #000);
  }
  .kit-button--solid.kit-button--success:hover:not(:disabled, [aria-disabled="true"]) {
    background: color-mix(in srgb, var(--accent-green) 72%, #000);
    border-color: color-mix(in srgb, var(--accent-green) 72%, #000);
  }
  .kit-button--solid.kit-button--success:active:not(:disabled, [aria-disabled="true"]),
  .kit-button--solid.kit-button--success[aria-expanded="true"] {
    background: color-mix(in srgb, var(--accent-green) 62%, #000);
    border-color: color-mix(in srgb, var(--accent-green) 62%, #000);
  }

  /* Neutral solid — strong monochrome emphasis (inverse surface) */
  .kit-button--solid.kit-button--neutral {
    background: var(--text-primary);
    color: var(--bg-primary);
    border: var(--border-width) solid var(--text-primary);
  }
  .kit-button--solid.kit-button--neutral:hover:not(:disabled, [aria-disabled="true"]) {
    background: color-mix(in srgb, var(--text-primary) 82%, var(--bg-primary));
    border-color: color-mix(in srgb, var(--text-primary) 82%, var(--bg-primary));
  }

  /* Workflow solid — purple emphasis */
  .kit-button--solid.kit-button--workflow {
    background: var(--accent-purple);
    color: var(--bg-surface);
    border: var(--border-width) solid var(--accent-purple);
  }
  .kit-button--solid.kit-button--workflow:hover:not(:disabled, [aria-disabled="true"]) {
    background: color-mix(in srgb, var(--accent-purple) 88%, #000);
    border-color: color-mix(in srgb, var(--accent-purple) 88%, #000);
  }

  /* Info solid — primary submit / save */
  .kit-button--solid.kit-button--info {
    background: var(--accent-blue);
    color: var(--bg-surface);
    border: var(--border-width) solid var(--accent-blue);
  }
  .kit-button--solid.kit-button--info:hover:not(:disabled, [aria-disabled="true"]) {
    background: color-mix(in srgb, var(--accent-blue) 88%, #000);
    border-color: color-mix(in srgb, var(--accent-blue) 88%, #000);
  }
  .kit-button--solid.kit-button--info:active:not(:disabled, [aria-disabled="true"]),
  .kit-button--solid.kit-button--info[aria-expanded="true"] {
    background: color-mix(in srgb, var(--accent-blue) 78%, #000);
    border-color: color-mix(in srgb, var(--accent-blue) 78%, #000);
  }

  /* Disabled solid. Fading the whole button to half opacity left a pale
   * accent block that read as enabled at a glance, with a label too faint
   * to read. Instead a disabled solid keeps a faint fill and edge in its
   * tone, so it still reads as the panel's main action, and takes the same
   * --disabled-ink as a disabled secondary, so the two read as equally
   * unavailable side by side. Busy buttons are never :disabled, even with
   * the disabled prop set, and keep their resting look. */
  .kit-button--solid {
    --kit-button-tone: var(--accent-blue);
  }
  .kit-button--solid.kit-button--danger {
    --kit-button-tone: var(--accent-red);
  }
  .kit-button--solid.kit-button--success {
    --kit-button-tone: var(--accent-green);
  }
  .kit-button--solid.kit-button--neutral {
    --kit-button-tone: var(--text-primary);
  }
  .kit-button--solid.kit-button--workflow {
    --kit-button-tone: var(--accent-purple);
  }
  .kit-button.kit-button--solid:disabled,
  .kit-button.kit-button--solid[aria-disabled="true"]:not(.kit-button--busy) {
    opacity: 1;
    background: color-mix(in srgb, var(--kit-button-tone) 12%, var(--bg-surface));
    border-color: color-mix(in srgb, var(--kit-button-tone) 24%, var(--disabled-edge));
    color: color-mix(in srgb, var(--kit-button-tone) 18%, var(--disabled-ink));
    box-shadow: none;
  }

  @media (forced-colors: active) {
    .kit-button.kit-button[aria-disabled="true"]:not(.kit-button--busy) {
      color: GrayText;
      border-color: GrayText;
    }
  }

  /* Success soft — approve. Toned soft/outline ink mixes 72% toward
   * --text-primary (the shared band-ink recipe from theme.css): the raw
   * light-theme accents sit below AA for 13px text on white and tinted
   * surfaces (kata y1v0), same reasoning as the deepened solid green. */
  .kit-button--soft.kit-button--success {
    background: color-mix(in srgb, var(--accent-green) 12%, transparent);
    color: color-mix(in srgb, var(--accent-green) 72%, var(--text-primary));
    border: var(--border-width) solid color-mix(in srgb, var(--accent-green) 30%, transparent);
  }
  .kit-button--soft.kit-button--success:hover:not(:disabled, [aria-disabled="true"]) {
    background: color-mix(in srgb, var(--accent-green) 20%, transparent);
  }
  .kit-button--soft.kit-button--success:active:not(:disabled, [aria-disabled="true"]),
  .kit-button--soft.kit-button--success[aria-expanded="true"] {
    background: color-mix(in srgb, var(--accent-green) 26%, transparent);
    border-color: color-mix(in srgb, var(--accent-green) 48%, transparent);
  }

  /* Info soft — ready for review */
  .kit-button--soft.kit-button--info {
    background: color-mix(in srgb, var(--accent-blue) 10%, transparent);
    color: color-mix(in srgb, var(--accent-blue) 72%, var(--text-primary));
    border: var(--border-width) solid color-mix(in srgb, var(--accent-blue) 30%, transparent);
  }
  .kit-button--soft.kit-button--info:hover:not(:disabled, [aria-disabled="true"]) {
    background: color-mix(in srgb, var(--accent-blue) 18%, transparent);
  }

  /* Workflow soft — purple emphasis */
  .kit-button--soft.kit-button--workflow {
    background: color-mix(in srgb, var(--accent-purple) 12%, transparent);
    color: color-mix(in srgb, var(--accent-purple) 72%, var(--text-primary));
    border: var(--border-width) solid color-mix(in srgb, var(--accent-purple) 30%, transparent);
  }
  .kit-button--soft.kit-button--workflow:hover:not(:disabled, [aria-disabled="true"]) {
    background: color-mix(in srgb, var(--accent-purple) 20%, transparent);
  }

  /* Danger soft — request changes, low-emphasis destructive */
  .kit-button--soft.kit-button--danger {
    background: color-mix(in srgb, var(--accent-red) 10%, transparent);
    color: color-mix(in srgb, var(--accent-red) 72%, var(--text-primary));
    border: var(--border-width) solid color-mix(in srgb, var(--accent-red) 30%, transparent);
  }
  .kit-button--soft.kit-button--danger:hover:not(:disabled, [aria-disabled="true"]) {
    background: color-mix(in srgb, var(--accent-red) 18%, transparent);
  }

  /* Accent outlines — accent ink on the surface, tint on hover */
  .kit-button--outline.kit-button--success {
    background: var(--bg-surface);
    color: color-mix(in srgb, var(--accent-green) 72%, var(--text-primary));
    border: var(--border-width) solid
      color-mix(in srgb, var(--accent-green) 40%, var(--border-default));
  }
  .kit-button--outline.kit-button--success:hover:not(:disabled, [aria-disabled="true"]) {
    background: color-mix(in srgb, var(--accent-green) 8%, var(--bg-surface));
  }

  .kit-button--outline.kit-button--info {
    background: var(--bg-surface);
    color: color-mix(in srgb, var(--accent-blue) 72%, var(--text-primary));
    border: var(--border-width) solid
      color-mix(in srgb, var(--accent-blue) 40%, var(--border-default));
  }
  .kit-button--outline.kit-button--info:hover:not(:disabled, [aria-disabled="true"]) {
    background: color-mix(in srgb, var(--accent-blue) 8%, var(--bg-surface));
  }

  .kit-button--outline.kit-button--workflow {
    background: var(--bg-surface);
    color: color-mix(in srgb, var(--accent-purple) 72%, var(--text-primary));
    border: var(--border-width) solid
      color-mix(in srgb, var(--accent-purple) 40%, var(--border-default));
  }
  .kit-button--outline.kit-button--workflow:hover:not(:disabled, [aria-disabled="true"]) {
    background: color-mix(in srgb, var(--accent-purple) 8%, var(--bg-surface));
  }
</style>

<script module lang="ts">
  import type { ThemePickerDefault } from "./theme-picker.js";

  export type { ThemePickerDefault };
</script>

<script lang="ts">
  import { tick } from "svelte";
  import {
    getThemeName,
    isDark,
    KIT_DEFAULT_THEME,
    KIT_WORKSPACE_THEMES,
    setThemeName,
    type KitThemeInfo,
    type KitThemeSwatches,
  } from "../stores/theme.svelte.js";

  interface Props {
    /** The named themes on offer. */
    themes?: readonly KitThemeInfo[];
    /** The choice that clears the named theme, listed first. An app whose
     * own look differs from kit-ui's default pair passes its label and
     * colors; `null` leaves the choice out. */
    defaultTheme?: ThemePickerDefault | null;
    /** The chosen theme name, `null` for the default. Leave it out and the
     * picker reads and writes the theme store. Pass it when something else
     * owns the choice, such as a desktop host's settings; the picker then
     * only reports the choice through `onchange`. */
    value?: string | null;
    /** Called with the newly chosen name, `null` for the default. */
    onchange?: (name: string | null) => void;
    /** Accessible name for the group. */
    ariaLabel?: string;
    class?: string;
  }

  let {
    themes = KIT_WORKSPACE_THEMES,
    defaultTheme = KIT_DEFAULT_THEME,
    value = undefined,
    onchange = undefined,
    ariaLabel = "Theme",
    class: className = "",
  }: Props = $props();

  const uid = $props.id();

  interface Choice {
    name: string | null;
    label: string;
    swatches?: KitThemeSwatches;
  }

  const choices = $derived<Choice[]>([
    ...(defaultTheme ? [{ name: null, ...defaultTheme }] : []),
    ...themes,
  ]);

  // getThemeName() and isDark() read the store's reactive $state, so the
  // picker follows a choice or a mode change made anywhere in the app.
  const selected = $derived(value === undefined ? getThemeName() : value);
  const mode = $derived(isDark() ? "dark" : "light");

  let groupEl = $state<HTMLDivElement>();

  async function choose(name: string | null): Promise<void> {
    if (value === undefined) {
      setThemeName(name);
      onchange?.(name);
      return;
    }
    onchange?.(name);
    // The browser has already moved the checked radio to the clicked card.
    // An owner that keeps its value, because it declined the request or
    // will answer later, changes nothing for Svelte to render, so the
    // radios go back to the owner's value here.
    await tick();
    for (const input of groupEl?.querySelectorAll<HTMLInputElement>("input") ?? []) {
      input.checked = input.value === (value ?? "");
    }
  }
</script>

<div
  class={["kit-theme-picker", className]}
  role="radiogroup"
  aria-label={ariaLabel}
  bind:this={groupEl}
>
  {#each choices as choice (choice.name ?? "")}
    {@const swatch = choice.swatches?.[mode]}
    <label class="kit-theme-picker__option">
      <input
        class="kit-theme-picker__input"
        type="radio"
        name={uid}
        value={choice.name ?? ""}
        checked={choice.name === selected}
        onchange={() => void choose(choice.name)}
      />
      {#if swatch}
        <span
          class="kit-theme-picker__swatch"
          aria-hidden="true"
          style:--kit-theme-picker-canvas={swatch.canvas}
          style:--kit-theme-picker-surface={swatch.surface}
          style:--kit-theme-picker-ink={swatch.ink}
          style:--kit-theme-picker-accent={swatch.accent}
        >
          <span class="kit-theme-picker__sheet">
            <span class="kit-theme-picker__ink">Aa</span>
            <span class="kit-theme-picker__accent"></span>
          </span>
        </span>
      {/if}
      <span class="kit-theme-picker__label">{choice.label}</span>
    </label>
  {/each}
</div>

<style>
  .kit-theme-picker {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
    gap: var(--space-4);
    min-width: 0;
  }

  /* Each choice is a small card: the theme's own colors, then its name. */
  .kit-theme-picker__option {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    min-width: 0;
    padding: var(--space-4);
    box-sizing: border-box;
    background: var(--bg-surface);
    /* A card is a choice, so it takes the field edge the other choice
     * controls (segmented controls, selects) carry, not a box's edge. */
    border: var(--border-width) solid var(--edge-field, var(--border-default));
    border-radius: var(--radius-md);
    cursor: pointer;
    transition:
      border-color var(--transition-fast) var(--transition-ease, ease),
      background-color var(--transition-fast) var(--transition-ease, ease);
  }

  /* Hover takes the neutral strong edge; the accent marks only the choice. */
  .kit-theme-picker__option:hover {
    border-color: var(--edge-control-off, var(--edge-field, var(--border-control)));
  }

  /* Declared after :hover so the chosen card holds its tint. */
  .kit-theme-picker__option:has(.kit-theme-picker__input:checked) {
    border-color: var(--accent-blue);
    background: var(
      --kit-theme-picker-selected-fill,
      color-mix(in srgb, var(--accent-blue) 8%, var(--bg-surface))
    );
    /* The second ring line is drawn inside, so the chosen card keeps its
     * width and its neighbors' gaps. */
    box-shadow: inset 0 0 0 1px var(--accent-blue);
  }

  /* As in RadioGroup: the real input is invisible but stretched over the
   * whole card as the hit target; the card carries the focus ring. */
  .kit-theme-picker__input {
    position: absolute;
    inset: 0;
    margin: 0;
    opacity: 0;
    cursor: inherit;
    z-index: 1;
  }

  .kit-theme-picker__option:has(.kit-theme-picker__input:focus-visible) {
    outline: var(--focus-ring);
    outline-offset: 2px;
  }

  /* Delegated-focus exception to the global ring rule, as in RadioGroup. */
  :global(:root.high-contrast)
    .kit-theme-picker__option:has(.kit-theme-picker__input:focus-visible) {
    outline-width: 3px;
  }

  /* The preview: a sheet on the theme's ground, with a line of its text
   * and a bar of its accent. */
  .kit-theme-picker__swatch {
    display: flex;
    align-items: flex-end;
    height: 48px;
    padding: var(--space-4) var(--space-4) 0;
    box-sizing: border-box;
    overflow: hidden;
    background: var(--kit-theme-picker-canvas);
    border: 1px solid color-mix(in srgb, var(--kit-theme-picker-ink) 16%, transparent);
    border-radius: var(--radius-sm);
  }

  .kit-theme-picker__sheet {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    flex: 1;
    min-width: 0;
    height: 100%;
    padding: 0 var(--space-4);
    box-sizing: border-box;
    background: var(--kit-theme-picker-surface);
    border: 1px solid color-mix(in srgb, var(--kit-theme-picker-ink) 16%, transparent);
    border-bottom: 0;
    border-radius: var(--radius-sm) var(--radius-sm) 0 0;
  }

  .kit-theme-picker__ink {
    color: var(--kit-theme-picker-ink);
    font-size: var(--font-size-md);
    font-weight: var(--font-weight-semibold);
    line-height: 1;
  }

  .kit-theme-picker__accent {
    width: 20px;
    height: 6px;
    flex-shrink: 0;
    background: var(--kit-theme-picker-accent);
    border-radius: 3px;
  }

  .kit-theme-picker__label {
    min-width: 0;
    overflow: hidden;
    color: var(--text-primary);
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-medium);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  @media (forced-colors: active) {
    .kit-theme-picker__option:has(.kit-theme-picker__input:checked) {
      background: Highlight;
      color: HighlightText;
    }

    .kit-theme-picker__option:has(.kit-theme-picker__input:checked) .kit-theme-picker__label {
      forced-color-adjust: none;
      color: HighlightText;
    }

    .kit-theme-picker__swatch,
    .kit-theme-picker__sheet {
      border-color: CanvasText;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .kit-theme-picker__option {
      transition: none;
    }
  }
</style>

<script module lang="ts">
  import type { ColorInputSize, ColorInputSwatch } from "./color-input.js";

  export type { ColorInputSize, ColorInputSwatch };
</script>

<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { on } from "svelte/events";
  import { parseHexColor } from "../utils/color-contrast.js";
  import TextInput from "./TextInput.svelte";

  interface Props {
    /** Current color as `#rrggbb` (bindable). */
    value?: string;
    /** Called with the normalized `#rrggbb` color for every pick: while
     * the native picker is open, on a swatch click, and when a hex color is
     * typed into the field: at the sixth digit, or on Enter, blur or a form
     * submit for a three-digit one. */
    onchange?: (value: string) => void;
    /** Quick picks shown as swatch buttons after the field. */
    swatches?: readonly ColorInputSwatch[];
    /** Accessible name for the whole control. */
    ariaLabel?: string;
    /** Accessible name for the native picker. */
    pickerLabel?: string;
    /** Accessible name for the hex text field. Defaults to "Hex color",
     * unless `id` is set, so an external `<label for>` names the field. */
    hexLabel?: string;
    /** Marks the control invalid, for example when the app finds the color
     * has too little contrast. The hex field also marks itself invalid
     * after a commit of text that is not a hex color. */
    invalid?: boolean;
    /** Points at the app's explanation, such as a contrast warning. */
    ariaDescribedby?: string;
    /** sm = 24px, md = 28px tall, matching TextInput. */
    size?: ColorInputSize;
    disabled?: boolean;
    /** id of the hex text field, for an external `<label for>`. */
    id?: string;
    class?: string;
  }

  let {
    value = $bindable("#000000"),
    onchange = undefined,
    swatches = [],
    ariaLabel = undefined,
    pickerLabel = "Open color picker",
    hexLabel = undefined,
    invalid = false,
    ariaDescribedby = undefined,
    size = "md",
    disabled = false,
    id = undefined,
    class: className = "",
  }: Props = $props();

  const normalized = $derived(parseHexColor(value) ?? "#000000");
  // What a form reset returns to; the hex field keeps its own default.
  const initialColor = untrack(() => normalized);
  // The field shows the committed color until the user types; a new value
  // from the parent (a reset, a swatch) replaces any draft.
  let draft = $derived(normalized);
  // A new value from the parent also clears a rejected draft.
  let draftRejected = $derived.by(() => {
    void normalized;
    return false;
  });

  let pickerEl = $state<HTMLInputElement>();
  let hexEl = $state<HTMLInputElement>();

  function commit(next: string): void {
    const parsed = parseHexColor(next);
    if (parsed === null) {
      draftRejected = true;
      return;
    }
    draftRejected = false;
    take(parsed);
    // The app's binding may have refused the color.
    draft = normalized;
  }

  // While the app hears of a color, which it can answer with a submit.
  let taking = false;

  function take(color: string): void {
    if (color === normalized) return;
    taking = true;
    try {
      value = color;
      onchange?.(color);
    } finally {
      taking = false;
    }
  }

  let composing = false;
  // Whether the text comes from an input event. Before the field listens, it is
  // text that was typed into a page from the server.
  let typed = true;

  function handleTyping(next: string): void {
    draftRejected = false;
    // A form reset. The picker reports its color, so only follow that.
    if (!typed) {
      draft = normalized;
      return;
    }
    typed = false;
    // A shortcut can save while the field has the focus, so take a full code at
    // once. A three-digit one may be the start of a longer one, and an input
    // method can still cancel its text.
    const full = !composing && next.trim().replace("#", "").length === 6;
    const parsed = full ? parseHexColor(next) : null;
    if (parsed !== null) take(parsed);
    // Keep the text as typed, unless the app made another color of it.
    draft = parsed === null || parsed === normalized ? next : normalized;
  }

  $effect(() => {
    const field = hexEl;
    if (!field) return;
    typed = false;
    let composed: ReturnType<typeof setTimeout> | undefined;
    const stops = [
      () => clearTimeout(composed),
      on(field, "input", () => (typed = true), { capture: true }),
      on(field, "compositionstart", () => {
        clearTimeout(composed);
        composing = true;
      }),
      on(field, "compositionend", () => {
        composing = false;
        // Firefox reports the text with an input event after this, and other
        // browsers before it. Wait, so that the app hears of it only once.
        const text = field.value;
        composed = setTimeout(() => {
          if (field.value !== text) return;
          typed = true;
          handleTyping(text);
        });
      }),
    ];
    // Runs before the app's own submit handler reads the color. Text other than
    // the draft is older than a color that the app or a form reset has set.
    const takeText = () => {
      if (composing || taking || field.value !== draft) return;
      if (parseHexColor(draft) !== normalized) commit(draft);
    };
    if (field.form) stops.push(on(field.form, "submit", takeText, { capture: true }));
    return () => stops.forEach((stop) => stop());
  });

  // A hex code typed into a server-rendered field may never get its change
  // event, so take it now.
  onMount(() => {
    if (draft !== normalized) commit(draft);
    // Svelte leaves a focused input alone while hydrating, even when the app
    // refused the color picked before.
    if (pickerEl) pickerEl.value = normalized;
  });
</script>

<div
  class={["kit-color-input", `kit-color-input--${size}`, className]}
  class:kit-color-input--disabled={disabled}
  role="group"
  aria-label={ariaLabel}
>
  <label class="kit-color-input__well" style:--kit-color-input-value={normalized}>
    <input
      bind:this={pickerEl}
      class="kit-color-input__picker"
      type="color"
      bind:value={() => normalized, commit}
      defaultValue={initialColor}
      {disabled}
      aria-label={pickerLabel}
      aria-invalid={invalid ? "true" : undefined}
      aria-describedby={ariaDescribedby}
    />
  </label>
  <TextInput
    bind:inputEl={hexEl}
    class="kit-color-input__hex"
    {size}
    {id}
    bind:value={() => draft, handleTyping}
    {disabled}
    invalid={invalid || draftRejected}
    ariaLabel={hexLabel ?? (id === undefined ? "Hex color" : undefined)}
    {ariaDescribedby}
    autocomplete="off"
    onchange={commit}
  />
  {#if swatches.length > 0}
    <div class="kit-color-input__swatches">
      {#each swatches as swatch, index (index)}
        {@const swatchColor = parseHexColor(swatch.value)}
        {#if swatchColor}
          <button
            type="button"
            class="kit-color-input__swatch kit-control-states"
            style:--kit-color-input-value={swatchColor}
            aria-label={swatch.label}
            title={swatch.label}
            aria-pressed={swatchColor === normalized}
            {disabled}
            onclick={() => commit(swatchColor)}
          ></button>
        {/if}
      {/each}
    </div>
  {/if}
</div>

<style>
  .kit-color-input {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
    max-width: 100%;
  }

  .kit-color-input--disabled {
    opacity: var(--opacity-disabled);
  }

  /* The native input fills the well invisibly: the well draws the color,
   * and clicks and keyboard focus still reach the platform picker. */
  .kit-color-input__well {
    position: relative;
    flex-shrink: 0;
    box-sizing: border-box;
    background: var(--kit-color-input-value);
    border: var(--border-width) solid var(--edge-field, var(--border-default));
    border-radius: var(--radius-md);
    cursor: pointer;
  }

  .kit-color-input--sm .kit-color-input__well {
    width: 24px;
    height: 24px;
  }

  .kit-color-input--md .kit-color-input__well {
    width: 28px;
    height: 28px;
  }

  .kit-color-input--disabled .kit-color-input__well {
    cursor: default;
  }

  .kit-color-input__well:has(.kit-color-input__picker:focus-visible) {
    outline: var(--focus-ring);
    outline-offset: 2px;
  }

  .kit-color-input__picker {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    padding: 0;
    border: 0;
    opacity: 0;
    cursor: inherit;
  }

  .kit-color-input :global(.kit-color-input__hex) {
    width: 92px;
    font-family: var(--font-mono);
  }

  .kit-color-input__swatches {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }

  .kit-color-input__swatch {
    box-sizing: border-box;
    padding: 0;
    background: var(--kit-color-input-value);
    border: var(--border-width) solid var(--border-default);
    border-radius: var(--radius-sm);
  }

  .kit-color-input--sm .kit-color-input__swatch {
    width: 16px;
    height: 16px;
  }

  .kit-color-input--md .kit-color-input__swatch {
    width: 20px;
    height: 20px;
  }

  /* A ring, not a hue change, marks the current pick so the state reads
   * without color vision. */
  .kit-color-input__swatch[aria-pressed="true"] {
    box-shadow:
      0 0 0 2px var(--bg-surface),
      0 0 0 4px var(--text-primary);
  }

  /* Color is the content of the well and swatches, so keep their real fills
   * in forced-colors mode. Draw the selected ring with box-shadow (preserved
   * under forced-color-adjust: none) so outline stays free for focus-visible. */
  @media (forced-colors: active) {
    .kit-color-input__well,
    .kit-color-input__swatch {
      forced-color-adjust: none;
      border-color: ButtonBorder;
    }

    .kit-color-input__swatch[aria-pressed="true"] {
      box-shadow:
        0 0 0 2px Canvas,
        0 0 0 4px SelectedItem;
    }

    .kit-color-input__swatch:focus-visible {
      outline: 2px solid Highlight;
      outline-offset: 2px;
    }

    .kit-color-input__swatch[aria-pressed="true"]:focus-visible {
      outline: 2px solid CanvasText;
      outline-offset: 5px;
    }
  }
</style>

<script module lang="ts">
  import type { TextInputSize } from "./text-input.js";

  export type { TextInputSize };
</script>

<script lang="ts">
  import { onMount, untrack, type Snippet } from "svelte";
  import type { HTMLInputAttributes } from "svelte/elements";

  interface Props {
    /** Current text (bindable). */
    value?: string;
    /** Input type. Text-like types only — date/checkbox/radio/etc. have
     * their own chrome and don't belong in this wrapper. */
    type?: "text" | "search" | "email" | "url" | "password" | "tel";
    placeholder?: string;
    /** sm = 24px, md = 28px tall — the shared toolbar control heights. */
    size?: TextInputSize;
    /** Red border + aria-invalid, e.g. failed validation. */
    invalid?: boolean;
    disabled?: boolean;
    readonly?: boolean;
    required?: boolean;
    /** Stretch to the container width (default shrink-wraps ~180px). */
    block?: boolean;
    id?: string;
    name?: string;
    /** Accessible name when there is no associated `<label for>`. */
    ariaLabel?: string;
    /** Combobox wiring for fields that drive a listbox (CommandPalette):
     * set `role="combobox"` and point these at the list and the
     * highlighted option so keyboard navigation is announced.
     * `role="spinbutton"` with the `ariaValue*` props is the numeric
     * wiring NumberInput uses. */
    role?: "combobox" | "spinbutton";
    ariaExpanded?: boolean;
    ariaControls?: string;
    ariaActivedescendant?: string;
    ariaAutocomplete?: "list" | "inline" | "both" | "none";
    ariaDescribedby?: string;
    ariaValuenow?: number;
    ariaValuemin?: number;
    ariaValuemax?: number;
    /** Longest value the field accepts. */
    maxlength?: number;
    /** Virtual keyboard hint on touch devices, e.g. "decimal". */
    inputmode?: HTMLInputAttributes["inputmode"];
    /** Focus the input when it mounts. */
    autofocus?: boolean;
    autocomplete?: HTMLInputElement["autocomplete"];
    oninput?: (value: string) => void;
    /** Like `oninput`, but waits while an input method composes a word. */
    onaccept?: (value: string) => void;
    onchange?: (value: string) => void;
    onkeydown?: (event: KeyboardEvent) => void;
    /** Runs before an edit lands; `preventDefault()` rejects it. */
    onbeforeinput?: (event: InputEvent) => void;
    onfocus?: () => void;
    onblur?: () => void;
    /** Leading adornment inside the border (icon, unit). */
    prefix?: Snippet;
    /** Trailing adornment inside the border (icon, clear button, kbd). */
    suffix?: Snippet;
    /** The underlying input element (bindable) — for focus management. */
    inputEl?: HTMLInputElement | undefined;
    class?: string;
  }

  let {
    value = $bindable(""),
    type = "text",
    placeholder = undefined,
    size = "md",
    invalid = false,
    disabled = false,
    readonly = false,
    required = false,
    block = false,
    id = undefined,
    name = undefined,
    ariaLabel = undefined,
    role = undefined,
    ariaExpanded = undefined,
    ariaControls = undefined,
    ariaActivedescendant = undefined,
    ariaAutocomplete = undefined,
    ariaDescribedby = undefined,
    ariaValuenow = undefined,
    ariaValuemin = undefined,
    ariaValuemax = undefined,
    maxlength = undefined,
    inputmode = undefined,
    autofocus = false,
    autocomplete = undefined,
    oninput = undefined,
    onaccept = undefined,
    onchange = undefined,
    onkeydown = undefined,
    onbeforeinput = undefined,
    onfocus = undefined,
    onblur = undefined,
    prefix = undefined,
    suffix = undefined,
    inputEl = $bindable(undefined),
    class: className = "",
  }: Props = $props();

  function focusOnMount(node: HTMLInputElement): void {
    if (autofocus) node.focus();
  }

  // The value at mount is the default a form reset returns to, as the `value`
  // attribute is for a native input.
  const initialValue = untrack(() => value);

  let composing: string | undefined;
  let acceptTimer: ReturnType<typeof setTimeout> | undefined;

  function handleInput(next: string): void {
    value = next;
    oninput?.(value);
    clearTimeout(acceptTimer);
    if (composing !== value) onaccept?.(value);
  }

  function handleCompositionEnd(): void {
    // Some browsers send a final input after compositionend. Let it report instead.
    acceptTimer = setTimeout((text?: string) => text === value && onaccept?.(text), 0, composing);
    composing = undefined;
  }

  function handleReset(event: Event): void {
    // Queue before Svelte's document listener restores the binding, but let the form cancel.
    if (event.target === inputEl?.form) {
      queueMicrotask(() => {
        if (!event.defaultPrevented) composing = undefined;
      });
    }
  }

  onMount(() => {
    // Svelte leaves a focused input alone while hydrating, even when the app
    // corrected the text typed before.
    if (inputEl && inputEl.value !== value) inputEl.value = value;
    // Removing the field skips compositionend. Let the same update finish clearing it.
    return () => queueMicrotask(() => composing === value && onaccept?.(value));
  });
</script>

<svelte:window onresetcapture={handleReset} />

<!-- The wrapper carries all the chrome (border, focus, invalid) so prefix/
     suffix adornments sit inside the field; the input itself is chromeless.
     bind:value also takes over text typed into a server-rendered field before
     hydration, and puts back a value that the app's binding corrected. -->
<div
  class={["kit-text-input", `kit-text-input--${size}`, className]}
  class:kit-text-input--invalid={invalid}
  class:kit-text-input--block={block}
  class:kit-text-input--disabled={disabled}
>
  {#if prefix}
    <span class="kit-text-input__adornment">{@render prefix()}</span>
  {/if}
  <input
    bind:this={inputEl}
    class="kit-text-input__control"
    {type}
    bind:value={() => value, handleInput}
    defaultValue={initialValue}
    {placeholder}
    {disabled}
    {readonly}
    {required}
    {id}
    {name}
    {autocomplete}
    {maxlength}
    {inputmode}
    aria-label={ariaLabel}
    aria-invalid={invalid ? "true" : undefined}
    {role}
    aria-expanded={ariaExpanded}
    aria-controls={ariaControls}
    aria-activedescendant={ariaActivedescendant}
    aria-autocomplete={ariaAutocomplete}
    aria-describedby={ariaDescribedby}
    aria-valuenow={ariaValuenow}
    aria-valuemin={ariaValuemin}
    aria-valuemax={ariaValuemax}
    {onbeforeinput}
    oninputcapture={(e) => {
      composing = e instanceof InputEvent && e.isComposing ? e.currentTarget.value : undefined;
    }}
    oncompositionend={handleCompositionEnd}
    onchange={(event) => onchange?.((event.currentTarget as HTMLInputElement).value)}
    {onkeydown}
    {onfocus}
    {onblur}
    {@attach focusOnMount}
  />
  {#if suffix}
    <span class="kit-text-input__adornment">{@render suffix()}</span>
  {/if}
</div>

<style>
  .kit-text-input {
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    width: 180px;
    max-width: 100%;
    padding: 0 var(--space-3);
    background: var(--bg-surface);
    border: var(--border-width) solid var(--edge-field, var(--border-control));
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-sunken, none);
    color: var(--text-primary);
    transition: border-color var(--transition-fast) var(--transition-ease, ease);
  }

  .kit-text-input--sm {
    height: var(--control-height-sm);
    font-size: var(--font-size-xs);
  }

  .kit-text-input--md {
    height: var(--kit-control-height, var(--control-height));
    font-size: var(--font-size-sm);
  }

  .kit-text-input--lg {
    min-height: var(--control-height-lg);
    padding: 5px var(--space-5);
    font-size: var(--font-size-md);
  }

  .kit-text-input--block {
    display: flex;
    width: 100%;
  }

  .kit-text-input:focus-within {
    border-color: var(--accent-blue);
  }

  .kit-text-input--invalid,
  .kit-text-input--invalid:focus-within {
    border-color: var(--accent-red);
  }

  .kit-text-input--disabled {
    opacity: var(--opacity-disabled);
  }

  .kit-text-input__control {
    flex: 1;
    min-width: 0;
    height: 100%;
    padding: 0;
    border: 0;
    background: transparent;
    font-family: inherit;
    font-size: inherit;
    line-height: normal;
    color: inherit;
  }

  .kit-text-input__control:focus-visible {
    outline: var(--focus-ring);
    outline-offset: 2px;
  }

  .kit-text-input__control:focus:not(:focus-visible) {
    outline: none;
  }

  /* The ring sits on the wrapper's border rather than outside it, so
   * keyboard focus reads as one line instead of a border plus a second
   * ring. An invalid field keeps its error color while focused. */
  @supports selector(:has(*)) {
    .kit-text-input:has(.kit-text-input__control:focus-visible) {
      outline: var(--focus-ring);
      outline-offset: calc(-1 * var(--border-width));
    }

    .kit-text-input--invalid:has(.kit-text-input__control:focus-visible) {
      outline-color: var(--accent-red);
    }

    .kit-text-input__control:focus-visible {
      outline: none;
    }
  }

  .kit-text-input__control::placeholder {
    color: var(--text-muted);
  }

  .kit-text-input__control:disabled {
    cursor: default;
  }

  /* type="search": the wrapper owns the clear affordance (SearchInput),
   * so suppress the native webkit cancel button. */
  .kit-text-input__control::-webkit-search-cancel-button,
  .kit-text-input__control::-webkit-search-decoration {
    -webkit-appearance: none;
  }

  .kit-text-input__adornment {
    display: inline-flex;
    align-items: center;
    flex-shrink: 0;
    color: var(--text-muted);
  }
</style>

<script lang="ts">
  import type { Snippet } from "svelte";

  interface Props {
    /** Checked state (bindable). */
    checked?: boolean;
    /** Tri-state "some children selected" dash (Forge's TreeCheckbox).
     * Purely visual on top of `checked`; the consumer owns clearing it. */
    indeterminate?: boolean;
    disabled?: boolean;
    /** Label text after the box; use `children` for rich label content. */
    label?: string | undefined;
    id?: string;
    name?: string;
    /** Submitted form value when checked (native default "on"). */
    value?: string;
    /** Native constraint validation — the form won't submit unchecked. */
    required?: boolean;
    /** Accessible name when there is no visible label. */
    ariaLabel?: string;
    /** Points at hint/error text elsewhere in the form. */
    ariaDescribedby?: string;
    onchange?: (checked: boolean) => void;
    class?: string;
    children?: Snippet;
  }

  let {
    checked = $bindable(false),
    indeterminate = false,
    disabled = false,
    label = undefined,
    id = undefined,
    name = undefined,
    value = undefined,
    required = false,
    ariaLabel = undefined,
    ariaDescribedby = undefined,
    onchange = undefined,
    class: className = "",
    children,
  }: Props = $props();

  // The browser has already moved the check and cleared the dash. When the
  // app's binding refuses the change, the value stays the same and nothing
  // else would put them back. An effect, so that it does not read the binding
  // of a checkbox that the change removed.
  let inputEl = $state<HTMLInputElement>();
  let presses = $state(0);
  $effect(() => {
    void presses;
    if (!inputEl || inputEl.checked === checked) return;
    inputEl.checked = checked;
    inputEl.indeterminate = indeterminate && !checked;
  });
</script>

<label class={["kit-checkbox", className]} class:kit-checkbox--disabled={disabled}>
  <input
    bind:this={inputEl}
    class="kit-checkbox__input"
    type="checkbox"
    bind:checked
    {disabled}
    {id}
    {name}
    {value}
    {required}
    aria-label={ariaLabel}
    aria-describedby={ariaDescribedby}
    onchange={(event) => {
      onchange?.(event.currentTarget.checked);
      presses += 1;
    }}
    {@attach (el) => {
      // `indeterminate` is a DOM property, not an attribute — sync it so
      // the :indeterminate pseudo-class (which draws the dash) tracks the
      // prop. Attachments re-run when their dependencies change.
      el.indeterminate = indeterminate && !checked;
    }}
  />
  <span class="kit-checkbox__box" aria-hidden="true">
    <svg class="kit-checkbox__glyph kit-checkbox__glyph--check" viewBox="0 0 16 16" fill="none">
      <path d="M4 8.5l2.6 2.6L12 5.4" />
    </svg>
    <svg class="kit-checkbox__glyph kit-checkbox__glyph--dash" viewBox="0 0 16 16" fill="none">
      <path d="M4.5 8h7" />
    </svg>
  </span>
  {#if label !== undefined || children}
    <span class="kit-checkbox__label">
      {#if label !== undefined}{label}{/if}
      {#if children}{@render children()}{/if}
    </span>
  {/if}
</label>

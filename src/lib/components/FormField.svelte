<script module lang="ts">
  import type { FieldState, FormFieldType } from "./form-field.js";

  export type { FieldState, FormFieldType };
</script>

<script lang="ts">
  import type { Snippet } from "svelte";
  import TextInput from "./TextInput.svelte";

  interface Props {
    field: FieldState;
    type?: FormFieldType;
    name?: string;
    placeholder?: string;
    autocomplete?: HTMLInputElement["autocomplete"];
    required?: boolean;
    oninput?: (value: string) => void;
    onblur?: () => void;
    /** An action on the whole field, such as "Add" for a list of values,
     * shown at the end of the label's row. */
    action?: Snippet;
    /** The field's own controls in place of the text input, stacked below
     * the label at --row-gap. The label then names the group; give the
     * first control `field.id` to make the label point at it. */
    children?: Snippet;
  }

  let {
    field,
    type = "text",
    name = undefined,
    placeholder = undefined,
    autocomplete = undefined,
    required = false,
    oninput = undefined,
    onblur = undefined,
    action = undefined,
    children = undefined,
  }: Props = $props();

  const errorId = $derived(`${field.id}-error`);
  const labelId = $derived(`${field.id}-label`);
</script>

<div
  class="kit-form-field"
  role={children ? "group" : undefined}
  aria-labelledby={children ? labelId : undefined}
  aria-describedby={children && field.error ? errorId : undefined}
>
  <div class="kit-form-field__label-row">
    <label id={labelId} for={field.id}>{field.label}</label>
    {#if action}{@render action()}{/if}
  </div>
  {#if children}
    <div class="kit-form-field__controls">{@render children()}</div>
  {:else}
    <TextInput
      id={field.id}
      {name}
      {type}
      value={field.value}
      {placeholder}
      {autocomplete}
      {required}
      disabled={field.disabled}
      invalid={!!field.error}
      block
      size="lg"
      ariaDescribedby={field.error ? errorId : undefined}
      {oninput}
      {onblur}
    />
  {/if}
  {#if field.error}
    <p id={errorId} class="kit-form-field__error">{field.error}</p>
  {/if}
</div>

<style>
  .kit-form-field {
    display: flex;
    flex-direction: column;
    gap: var(--field-gap);
    width: 100%;
  }

  /* The label and the field's action share one row: the label at the start,
   * the action at the end, centered on each other. */
  .kit-form-field__label-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--row-gap);
    min-width: 0;
  }

  .kit-form-field__label-row:has(> :nth-child(2)) {
    min-height: var(--control-height-sm);
  }

  .kit-form-field label {
    color: var(--text-secondary);
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-semibold);
    line-height: 1.4;
  }

  .kit-form-field__controls {
    display: flex;
    flex-direction: column;
    gap: var(--row-gap);
    min-width: 0;
  }

  .kit-form-field__controls:empty {
    display: none;
  }

  .kit-form-field__error {
    margin: 0;
    color: var(--accent-red);
    font-size: var(--font-size-sm);
    line-height: 1.4;
  }
</style>

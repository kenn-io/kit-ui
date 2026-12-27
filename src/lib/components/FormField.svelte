<script module lang="ts">
  import type { FieldState, FormFieldType } from "./form-field.js";

  export type { FieldState, FormFieldType };
</script>

<script lang="ts">
  import type { Snippet } from "svelte";
  import TextInput from "./TextInput.svelte";
  import type { TextInputSize } from "./text-input.js";

  interface SharedProps {
    type?: FormFieldType;
    name?: string;
    placeholder?: string;
    autocomplete?: HTMLInputElement["autocomplete"];
    required?: boolean;
    /** Optional short format, limit, or consequence fact below the control. */
    hint?: string;
    /** Input size; defaults to "lg" with `field` (auth forms) and "md" with scalar props. */
    size?: TextInputSize;
    oninput?: (value: string) => void;
    onblur?: () => void;
    /** An action on the whole field, such as "Add" for a list of values,
     * shown at the end of the label's row. */
    action?: Snippet;
    /** The field's own controls in place of the text input, stacked below
     * the label at --row-gap. The label then names the group; give the
     * first control the field's id to make the label point at it. */
    children?: Snippet;
  }

  type Props =
    | (SharedProps & {
        field: FieldState;
        id?: undefined;
        label?: undefined;
        value?: undefined;
        error?: undefined;
        disabled?: undefined;
      })
    | (SharedProps & {
        field?: undefined;
        id?: string;
        label: string;
        value?: string;
        error?: string;
        disabled?: boolean;
      });

  let {
    field = undefined,
    id = undefined,
    label = undefined,
    value = $bindable(""),
    error = undefined,
    disabled = false,
    type = "text",
    name = undefined,
    placeholder = undefined,
    autocomplete = undefined,
    required = false,
    hint = undefined,
    size = undefined,
    oninput = undefined,
    onblur = undefined,
    action = undefined,
    children = undefined,
  }: Props = $props();

  const generatedId = $props.id();
  const resolvedId = $derived(field ? field.id : (id ?? generatedId));
  const resolvedLabel = $derived(field ? field.label : (label ?? ""));
  const resolvedValue = $derived(field ? field.value : value);
  const resolvedError = $derived(field ? field.error : error);
  const resolvedDisabled = $derived(field ? field.disabled : disabled);
  const resolvedSize = $derived<TextInputSize>(size ?? (field ? "lg" : "md"));

  const hintId = $derived(`${resolvedId}-hint`);
  const errorId = $derived(`${resolvedId}-error`);
  const labelId = $derived(`${resolvedId}-label`);
  const describedBy = $derived(
    [hint ? hintId : undefined, resolvedError ? errorId : undefined].filter(Boolean).join(" ") ||
      undefined,
  );

  function handleInput(next: string) {
    if (!field) value = next;
    oninput?.(next);
  }
</script>

<div
  class="kit-form-field"
  role={children ? "group" : undefined}
  aria-labelledby={children ? labelId : undefined}
  aria-describedby={children ? describedBy : undefined}
>
  <div class="kit-form-field__label-row">
    <label id={labelId} for={resolvedId}>{resolvedLabel}</label>
    {#if action}{@render action()}{/if}
  </div>
  {#if children}
    <div class="kit-form-field__controls">{@render children()}</div>
  {:else}
    <TextInput
      id={resolvedId}
      {name}
      {type}
      value={resolvedValue}
      {placeholder}
      {autocomplete}
      {required}
      disabled={resolvedDisabled}
      invalid={!!resolvedError}
      block
      size={resolvedSize}
      ariaDescribedby={describedBy}
      oninput={handleInput}
      {onblur}
    />
  {/if}
  {#if hint}
    <p id={hintId} class="kit-form-field__hint">{hint}</p>
  {/if}
  {#if resolvedError}
    <p id={errorId} class="kit-form-field__error">{resolvedError}</p>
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

  .kit-form-field__hint {
    margin: 0;
    color: var(--text-muted);
    font-size: var(--font-size-xs);
    line-height: 1.4;
  }

  .kit-form-field__error {
    margin: 0;
    color: var(--accent-red);
    font-size: var(--font-size-sm);
    line-height: 1.4;
  }
</style>

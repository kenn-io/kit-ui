<!-- Internal: the typed-date field DatePicker and DateRangePicker show
     with `textEntry`. Not exported from the package. -->
<script lang="ts">
  import { MediaQuery } from "svelte/reactivity";
  import { MEDIA } from "../breakpoints.js";
  import { isComposingKey } from "../utils/ime.js";
  import { DATE_PHRASE_MAX_LENGTH } from "./date-phrase.js";
  import TextInput from "./TextInput.svelte";

  interface Props {
    /** The typed text (bindable). */
    value: string;
    placeholder: string;
    ariaLabel: string;
    /** What the text means, or a no-match message; announced politely. */
    summary: string;
    /** The summary is a no-match message. */
    invalid: boolean;
    oninput: () => void;
    /** Enter, outside an IME composition. */
    onsubmit: () => void;
  }

  let {
    value = $bindable(),
    placeholder,
    ariaLabel,
    summary,
    invalid,
    oninput,
    onsubmit,
  }: Props = $props();

  const summaryId = $props.id();
  // Focus the field when the popover opens, except on touch devices, where
  // the on-screen keyboard would cover the calendar.
  const touch = new MediaQuery(MEDIA.touch);
  let inputEl = $state<HTMLInputElement>();

  function handleKeydown(event: KeyboardEvent): void {
    if (event.key !== "Enter" || isComposingKey(event)) return;
    event.preventDefault();
    onsubmit();
  }

  /** Focus the field, or report false on touch devices. */
  export function focus(options?: FocusOptions): boolean {
    if (touch.current || !inputEl) return false;
    inputEl.focus(options);
    return true;
  }
</script>

<div class="kit-date-text-field">
  <TextInput
    bind:value
    bind:inputEl
    block
    {placeholder}
    {ariaLabel}
    {invalid}
    maxlength={DATE_PHRASE_MAX_LENGTH}
    autocomplete="off"
    ariaDescribedby={summaryId}
    {oninput}
    onkeydown={handleKeydown}
  />
  <p id={summaryId} class="kit-date-text-field__summary" class:invalid aria-live="polite">
    {summary}
  </p>
</div>

<style>
  .kit-date-text-field {
    align-self: stretch;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin-bottom: var(--space-4);
  }

  .kit-date-text-field__summary {
    margin: 0;
    /* Reserve the line so the panel doesn't jump as a summary appears. */
    min-height: 1lh;
    font-size: var(--font-size-xs);
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }

  .kit-date-text-field__summary.invalid {
    color: var(--accent-red);
  }
</style>

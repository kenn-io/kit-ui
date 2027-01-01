<script lang="ts">
  import { untrack, type Snippet } from "svelte";
  import { isComposingKey } from "../utils/ime.js";
  import TextInput from "./TextInput.svelte";
  import type { TextInputSize } from "./text-input.js";
  import {
    allowsDecimals,
    allowsNegative,
    clampNumber,
    decimalSeparator,
    formatNumber,
    isNumberDraft,
    isNumberText,
    isSafeNumber,
    normalizeNumberDraft,
    parseNumberDraft,
    stepNumber,
    type NumberBounds,
  } from "./number-input.js";

  interface Props {
    /** Current number, or null when the field is empty (bindable). */
    value?: number | null;
    min?: number;
    max?: number;
    /** Arrow-key increment, and the grid the arrows snap to (anchored at
     * `min`). Its decimal places, and those of `min` and `max`, decide
     * whether a decimal separator can be typed: the default 1 takes integers
     * only. */
    step?: number;
    /** Hyphenated BCP 47 language tag whose decimal separator the field
     * shows and accepts, such as "de-DE" for "0,5". "." is accepted in
     * every locale and rewritten to the locale's separator. Defaults to
     * the browser's locale. */
    locale?: string;
    placeholder?: string;
    size?: TextInputSize;
    /** Red border + aria-invalid, e.g. failed validation. */
    invalid?: boolean;
    disabled?: boolean;
    readonly?: boolean;
    required?: boolean;
    /** Stretch to the container width. */
    block?: boolean;
    id?: string;
    name?: string;
    /** Accessible name when there is no associated `<label for>`. */
    ariaLabel?: string;
    /** Validation message when a required field holds text that is not a
     * number yet, such as a lone "-". An empty required field uses the
     * browser's own message. */
    requiredMessage?: string;
    /** Validation message while the typed number is below `min`; `{min}` is
     * replaced. Leaving the field still moves the number into the range. */
    minMessage?: string;
    /** Validation message while the typed number is above `max`; `{max}` is
     * replaced. */
    maxMessage?: string;
    ariaDescribedby?: string;
    /** Focus the input when it mounts. */
    autofocus?: boolean;
    /** Called when typing or an arrow key changes the number. */
    oninput?: (value: number | null) => void;
    /** Called when a change is committed: an arrow step, or leaving the
     * field (blur or Enter) with a different number than on entry. */
    onchange?: (value: number | null) => void;
    onkeydown?: (event: KeyboardEvent) => void;
    onblur?: () => void;
    /** Leading adornment inside the border. */
    prefix?: Snippet;
    /** Trailing adornment inside the border, e.g. a unit such as "sec". */
    suffix?: Snippet;
    /** The underlying input element (bindable) — for focus management. */
    inputEl?: HTMLInputElement | undefined;
    class?: string;
  }

  let {
    value = $bindable(null),
    min = undefined,
    max = undefined,
    step = 1,
    locale = undefined,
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
    requiredMessage = undefined,
    minMessage = undefined,
    maxMessage = undefined,
    ariaDescribedby = undefined,
    autofocus = false,
    oninput = undefined,
    onchange = undefined,
    onkeydown = undefined,
    onblur = undefined,
    prefix = undefined,
    suffix = undefined,
    inputEl = $bindable(undefined),
    class: className = "",
  }: Props = $props();

  const bounds: NumberBounds = $derived.by(() => {
    if (!(step > 0)) throw new Error(`NumberInput: step must be a positive number, got ${step}`);
    return { min, max, step };
  });

  const separator = $derived(decimalSeparator(locale));

  // iOS numeric and decimal keypads have no minus key, so a field that
  // takes negatives falls back to the full keyboard.
  const inputmode = $derived(
    allowsNegative(bounds) ? "text" : allowsDecimals(bounds) ? "decimal" : "numeric",
  );

  // What the user typed, kept while it still means the current value so
  // in-progress text like "1." or "-" survives. Any change to value resets
  // it, so a value set from outside shows in its canonical form even when
  // it parses the same as the draft; handleText writes the draft after
  // setting the value, and only while the value is still what it parsed.
  let draft = $derived.by((): string | null => {
    void value;
    return null;
  });
  const text = $derived(draft ?? formatNumber(value, separator));

  // What a form must not submit yet. A shortcut can submit the form while
  // the field has focus, before a commit clamps the number. An empty message
  // would tell the browser the field is valid, so it falls back too.
  const problem = $derived.by(() => {
    if (value === null) {
      // The browser's own required check passes for non-empty text like "-".
      return required && text !== "" ? requiredMessage || "Enter a number." : "";
    }
    // A value the app supplied is the app's to submit, as it is on blur.
    if (draft === null) return "";
    if (min !== undefined && value < min) {
      return (minMessage || "Enter {min} or more.").replace("{min}", formatNumber(min, separator));
    }
    if (max !== undefined && value > max) {
      return (maxMessage || "Enter {max} or less.").replace("{max}", formatNumber(max, separator));
    }
    return "";
  });

  // The app can set a message of its own through `inputEl`, so clear only ours.
  let ownMessage = "";
  function showProblem(): void {
    // A field that cannot be edited is not validated and hides which message it
    // has, so look again when it can be.
    if (!inputEl || disabled || readonly) return;
    const { validity, validationMessage: shown } = inputEl;
    // Inside a disabled fieldset, the message is hidden too.
    const others =
      validity.customError && (ownMessage === "" || (shown !== "" && shown !== ownMessage));
    if (problem || !others) inputEl.setCustomValidity(problem);
    ownMessage = problem;
  }
  $effect(showProblem);

  // What a form reset returns to.
  const initialValue = untrack(() => value);
  const initialText = untrack(() => text);

  // The value when the field was entered or last committed, so onchange
  // fires only for real changes.
  let committed = untrack(() => value);
  // The value this field last had or wrote, to notice when the app sets
  // another one during an edit, and that newer value.
  let known = untrack(() => value);
  let supplied: number | null | undefined;

  function markCommitted(): void {
    committed = value;
    known = value;
    supplied = undefined;
  }

  function setValue(next: number | null): void {
    if (next === value) return;
    if (value !== known) supplied = value;
    value = next;
    oninput?.(next);
    known = value;
  }

  function commit(): void {
    if (readonly || disabled) return;
    if (value !== null) setValue(clampNumber(value, bounds));
    settle(committed);
  }

  /** Drop in-progress text and report a change from `previous`. */
  function settle(previous: number | null): void {
    draft = null;
    showNumber();
    // An edit back to `previous` is still a change from what the app set.
    if (value === previous && (supplied === undefined || value === supplied)) return;
    markCommitted();
    onchange?.(value);
    // The app may have put another number in its place. Or it closed the editor,
    // and its binding has nothing left to read.
    try {
      markCommitted();
      showNumber();
    } catch {
      return;
    }
  }

  // A handler can submit the form before Svelte updates the field.
  function showNumber(): void {
    if (inputEl && inputEl.value !== text) inputEl.value = text;
    showProblem();
  }

  function handleBeforeInput(event: InputEvent): void {
    if (!event.inputType.startsWith("insert")) return;
    // Composition text can't be cancelled; handleText reverts it instead.
    if (event.inputType === "insertCompositionText" || !event.cancelable) return;
    const input = event.currentTarget as HTMLInputElement;
    const raw = event.data ?? event.dataTransfer?.getData("text/plain") ?? "";
    // Pasted or dropped numbers often carry surrounding whitespace.
    const pasted = event.inputType === "insertFromPaste" || event.inputType === "insertFromDrop";
    const inserted = pasted ? raw.trim() : raw;
    // A paste of only whitespace would just delete the selection.
    if (pasted && inserted === "" && raw !== "") {
      event.preventDefault();
      return;
    }
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? input.value.length;
    const next = input.value.slice(0, start) + inserted + input.value.slice(end);
    if (!isNumberDraft(next, bounds, separator)) {
      event.preventDefault();
    } else if (inserted !== raw) {
      // The native insert would keep the whitespace, so insert the trimmed
      // text instead and report it as the same kind of edit.
      event.preventDefault();
      input.setRangeText(inserted, start, end, "end");
      input.dispatchEvent(new InputEvent("input", { inputType: event.inputType, bubbles: true }));
    }
  }

  /** Put `next` in the DOM after it received `raw`, keeping the caret where
   * the edit left it. */
  function replaceText(next: string, raw: string): void {
    if (!inputEl) return;
    const caret = Math.max(0, (inputEl.selectionStart ?? 0) - (raw.length - next.length));
    inputEl.value = next;
    inputEl.setSelectionRange(caret, caret);
  }

  // TextInput writes every edit here. Text that is not an allowed draft,
  // from an edit beforeinput could not cancel (IME composition) or a
  // deletion that leaves too large a number, is reverted. An allowed edit
  // is normalized (surrounding whitespace dropped, "." written as the
  // locale's separator). TextInput reads its text back through `text`, so
  // a rejected edit never reaches its state. A value supplied from outside
  // beyond the safe-integer limit may still be shortened, so Backspace can
  // bring it back into range.
  function handleText(raw: string): void {
    // A form reset writes the original text back. The app chose that number,
    // so it need not be one that the user could type.
    if (raw === initialText) {
      setValue(initialValue);
      if (value === initialValue) draft = raw;
      return;
    }
    const cleaned = normalizeNumberDraft(raw, separator);
    const shortensUnsafe =
      value !== null &&
      !isSafeNumber(value) &&
      cleaned.length < text.length &&
      isNumberText(cleaned, bounds, separator);
    if (!shortensUnsafe && !isNumberDraft(cleaned, bounds, separator)) {
      replaceText(text, raw);
      return;
    }
    const parsed = parseNumberDraft(cleaned, separator);
    setValue(parsed);
    // An oninput handler may already have replaced the value, such as an
    // app capping it; then the field shows the app's value instead.
    if (value === parsed) draft = cleaned;
    if (text !== raw) replaceText(text, raw);
  }

  function handleKeydown(event: KeyboardEvent): void {
    onkeydown?.(event);
    // Enter and the arrows belong to an input method while it composes.
    if (event.defaultPrevented || isComposingKey(event)) return;
    if (event.key === "Enter") {
      commit();
      return;
    }
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    if (disabled || readonly) return;
    event.preventDefault();
    const before = value;
    setValue(stepNumber(value, event.key === "ArrowUp" ? 1 : -1, bounds));
    settle(before);
  }

  function handleBlur(): void {
    commit();
    onblur?.();
  }
</script>

<!-- A text input with spinbutton semantics, not type="number": it has no
     spinner chrome in any engine, and the typed text stays readable so the
     filter can reject characters before they land. -->
<TextInput
  bind:inputEl
  bind:value={() => text, handleText}
  type="text"
  role="spinbutton"
  ariaValuenow={value ?? undefined}
  ariaValuemin={min}
  ariaValuemax={max}
  {inputmode}
  autocomplete="off"
  {placeholder}
  {size}
  {invalid}
  {disabled}
  {readonly}
  {required}
  {block}
  {id}
  {name}
  {ariaLabel}
  {ariaDescribedby}
  {autofocus}
  {prefix}
  {suffix}
  onbeforeinput={handleBeforeInput}
  onkeydown={handleKeydown}
  onfocus={markCommitted}
  onblur={handleBlur}
  class={["kit-number-input", className].filter(Boolean).join(" ")}
/>

<script lang="ts">
  import SearchIcon from "@lucide/svelte/icons/search";
  import XIcon from "@lucide/svelte/icons/x";
  import { isComposingKey } from "../utils/ime.js";
  import KbdBadge from "./KbdBadge.svelte";
  import TextInput from "./TextInput.svelte";
  import type { TextInputSize } from "./text-input.js";

  interface Props {
    /** Current query (bindable). */
    value?: string;
    placeholder?: string;
    size?: TextInputSize;
    invalid?: boolean;
    disabled?: boolean;
    readonly?: boolean;
    /** Stretch to the container width. */
    block?: boolean;
    /** Focus the input when it mounts. */
    autofocus?: boolean;
    id?: string;
    name?: string;
    ariaLabel?: string;
    /** Combobox wiring, forwarded to TextInput (see its docs). */
    role?: "combobox";
    ariaExpanded?: boolean;
    ariaControls?: string;
    ariaActivedescendant?: string;
    ariaAutocomplete?: "list" | "inline" | "both" | "none";
    /** Shortcut hint rendered as a KbdBadge while the field is empty,
     * e.g. ["⌘", "K"]. */
    keys?: string[];
    oninput?: (value: string) => void;
    onchange?: (value: string) => void;
    onkeydown?: (event: KeyboardEvent) => void;
    /** Fires after the clear button or Escape empties the field. */
    onclear?: () => void;
    clearLabel?: string;
    /** The underlying input element (bindable) — e.g. for app shortcut
     * handlers that focus the search field. */
    inputEl?: HTMLInputElement | undefined;
    class?: string;
  }

  let {
    value = $bindable(""),
    placeholder = "Search…",
    size = "md",
    invalid = false,
    disabled = false,
    readonly = false,
    block = false,
    autofocus = false,
    id = undefined,
    name = undefined,
    ariaLabel = "Search",
    role = undefined,
    ariaExpanded = undefined,
    ariaControls = undefined,
    ariaActivedescendant = undefined,
    ariaAutocomplete = undefined,
    keys = undefined,
    oninput = undefined,
    onchange = undefined,
    onkeydown = undefined,
    onclear = undefined,
    clearLabel = "Clear search",
    inputEl = $bindable(undefined),
    class: className = "",
  }: Props = $props();

  // A new query from the app supersedes an unfinished edit.
  const query = $derived(value);
  let candidate = $derived.by((): string | undefined => {
    void query;
    return undefined;
  });

  // Some browsers send `input` after `compositionend` with the same text.
  let echo: string | undefined;

  // A form reset calls the binding without an input event or compositionend.
  let composing = false;

  function handleInput(next: string): void {
    candidate = composing ? next : undefined;
    composing = false;
    if (candidate === undefined && next !== echo) {
      value = next;
      oninput?.(value);
    }
  }

  $effect(() => {
    const input = inputEl;
    if (!input) return;

    const capture = (event: Event) => {
      composing = event instanceof InputEvent && event.isComposing;
    };
    const end = () => {
      candidate = undefined;
      if (input.value !== value) handleInput(input.value);
      echo = input.value;
      setTimeout(() => (echo = undefined));
    };

    input.addEventListener("input", capture, true);
    input.addEventListener("compositionend", end);
    return () => {
      input.removeEventListener("input", capture, true);
      input.removeEventListener("compositionend", end);
    };
  });

  function clear(): void {
    if (disabled || readonly) return;
    value = "";
    oninput?.("");
    onclear?.();
    // The clear button unmounts once the value empties — return focus to
    // the field so keyboard users don't get dropped.
    inputEl?.focus();
  }

  // The last Escape press cleared the field, so its repeats, if the key is
  // held, must not go on to close what is around the field.
  let pressCleared = false;

  function handleKeydown(event: KeyboardEvent): void {
    if (event.key === "Escape") {
      if (!event.repeat) pressCleared = false;
      else if (pressCleared) {
        event.stopPropagation();
        event.preventDefault();
        return;
      }
    }
    // Only swallow Escape when a clear will actually happen — a readonly/
    // disabled field passes Escape through to its owner (modal, popover).
    if (event.key === "Escape" && (candidate ?? value) !== "" && !disabled && !readonly) {
      event.stopPropagation();
      // This Escape cancels an input method's composition, not the text.
      if (isComposingKey(event)) return;
      // The browser closes a native <dialog> on an Escape nobody canceled.
      event.preventDefault();
      pressCleared = true;
      clear();
      return;
    }
    onkeydown?.(event);
  }
</script>

<TextInput
  bind:value={() => candidate ?? value, handleInput}
  bind:inputEl
  type="search"
  {placeholder}
  {size}
  {invalid}
  {disabled}
  {readonly}
  {block}
  {autofocus}
  {id}
  {name}
  {ariaLabel}
  {role}
  {ariaExpanded}
  {ariaControls}
  {ariaActivedescendant}
  {ariaAutocomplete}
  {onchange}
  onkeydown={handleKeydown}
  class={["kit-search-input", className].filter(Boolean).join(" ")}
>
  {#snippet prefix()}
    <SearchIcon size={size === "sm" ? 12 : 13} strokeWidth="2" aria-hidden="true" />
  {/snippet}
  {#snippet suffix()}
    {#if (candidate ?? value) !== "" && !disabled && !readonly}
      <button
        class="kit-search-input__clear kit-control-states"
        type="button"
        title={clearLabel}
        aria-label={clearLabel}
        onclick={clear}
      >
        <XIcon size="12" strokeWidth="2" aria-hidden="true" />
      </button>
    {:else if keys && keys.length > 0}
      <KbdBadge {keys} />
    {/if}
  {/snippet}
</TextInput>

<style>
  .kit-search-input__clear {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
    padding: 0;
    border: 0;
    background: transparent;
    border-radius: var(--radius-sm);
    color: var(--text-muted);
    cursor: pointer;
  }

  .kit-search-input__clear:hover {
    color: var(--text-primary);
    background: var(--bg-surface-hover);
  }
</style>

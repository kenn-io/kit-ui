<script module lang="ts">
  import type { InlineRenameActions, InlineRenameResult } from "./inline-rename.js";

  export type { InlineRenameActions, InlineRenameResult };
</script>

<script lang="ts">
  import { onDestroy, tick, untrack, type Snippet } from "svelte";
  import TextInput from "./TextInput.svelte";
  import type { TextInputSize } from "./text-input.js";
  import { endKeyPress } from "../utils/held-key.js";
  import { isComposingKey } from "../utils/ime.js";
  import { escapeLayer } from "../utils/overlay.js";

  interface Props {
    /** The current name. The field starts with it, selected. */
    name: string;
    ariaLabel: string;
    /** Save the trimmed name, which may be blank. Not called when the name
     * is unchanged. */
    onsave: (name: string) => InlineRenameResult | Promise<InlineRenameResult>;
    /** The rename ended, saved or not: stop rendering the field. */
    onclose: () => void;
    /** The control that gets focus after the field is gone. Called once the
     * page has updated, so it can be one the field replaced. */
    returnFocus?: () => HTMLElement | null | undefined;
    /** Save when focus leaves. Otherwise the field stays open. */
    saveOnBlur?: boolean;
    size?: TextInputSize;
    disabled?: boolean;
    /** Buttons after the field, for a visible Save and Cancel. */
    actions?: Snippet<[InlineRenameActions]>;
    class?: string;
  }

  let {
    name,
    ariaLabel,
    onsave,
    onclose,
    returnFocus = undefined,
    saveOnBlur = false,
    size = "sm",
    disabled = false,
    actions = undefined,
    class: className = "",
  }: Props = $props();

  const errorId = $props.id();
  // The name being replaced, even if the app's copy changes meanwhile.
  const initial = untrack(() => name);

  let draft = $state(initial);
  let saving = $state(false);
  let error = $state("");
  let root = $state<HTMLDivElement>();
  let inputEl = $state<HTMLInputElement>();
  // Set before the field goes away, since removing it can send a blur.
  let closed = false;
  // Whether the user's last move, by focus or press, was to this field.
  // Focus that is merely lost does not count: moving or removing the row drops
  // it, and so does disabling a button.
  let inside = true;

  onDestroy(() => {
    closed = true;
  });

  function trackUser(event: Event): void {
    inside = root?.contains(event.target as Node) ?? false;
  }

  function moveFocus(target: Props["returnFocus"]): void {
    if (!inside) return;
    void tick().then(() => {
      // The field is gone. If something else has focus by now, leave it there.
      if (document.activeElement === document.body) target?.()?.focus({ preventScroll: true });
    });
  }

  function close(): void {
    const target = returnFocus;
    closed = true;
    onclose();
    moveFocus(target);
  }

  async function save(): Promise<void> {
    if (closed || saving || disabled) return;
    // Focus moves on afterwards, and a held key must not press what gets it.
    endKeyPress();
    const target = returnFocus;
    const next = draft.trim();
    if (draft === initial || next === initial) {
      close();
      return;
    }
    saving = true;
    error = "";
    let result: InlineRenameResult;
    try {
      result = await onsave(next);
    } catch (cause) {
      result = cause instanceof Error ? cause.message : String(cause);
    }
    saving = false;
    if (typeof result === "string" || result === false) {
      if (closed) return;
      error = result || "";
      if (inside) inputEl?.focus();
    } else if (closed) {
      // The app removed the field itself, such as when the saved name moved
      // its row to another list.
      moveFocus(target);
    } else {
      close();
    }
  }

  function cancel(): void {
    if (closed || saving) return;
    endKeyPress();
    close();
  }

  function handleKeydown(event: KeyboardEvent): void {
    if (event.key !== "Enter" || event.defaultPrevented || isComposingKey(event)) return;
    event.preventDefault();
    // A repeat belongs to the press that opened the field.
    if (!event.repeat) void save();
  }

  function handleFocusOut(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    if (root?.contains(next)) return;
    if (next) inside = false;
    if (saveOnBlur) void save();
  }

  // Pressing Save or Cancel keeps focus in the field. Browsers that do not
  // focus a clicked button, such as Safari, would report that the user left.
  function keepFocusOnPress(event: MouseEvent): void {
    if (!(event.target as Element).closest("button")) return;
    event.preventDefault();
    inputEl?.focus();
  }

  function focusAndSelect(): void {
    inputEl?.focus();
    inputEl?.select();
  }
</script>

<svelte:document onfocusincapture={trackUser} onpointerdowncapture={trackUser} />

<!-- svelte-ignore a11y_no_static_element_interactions (it only keeps focus where it is) -->
<div
  bind:this={root}
  class={["kit-inline-rename", className]}
  aria-busy={saving ? "true" : undefined}
  onfocusout={handleFocusOut}
  onmousedown={keepFocusOnPress}
  {@attach (node) => escapeLayer(() => cancel(), node)}
  {@attach () => untrack(focusAndSelect)}
>
  <div class="kit-inline-rename__row">
    <TextInput
      bind:value={draft}
      bind:inputEl
      {size}
      block
      {ariaLabel}
      {disabled}
      readonly={saving}
      invalid={error !== ""}
      ariaDescribedby={error ? errorId : undefined}
      onkeydown={handleKeydown}
    />
    {#if actions}
      {@render actions({ name: draft, saving, save: () => void save(), cancel })}
    {/if}
  </div>
  {#if error}
    <span id={errorId} class="kit-inline-rename__error" role="alert" title={error}>{error}</span>
  {/if}
</div>

<style>
  .kit-inline-rename {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: var(--space-1);
    min-width: 0;
  }

  .kit-inline-rename__row {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-width: 0;
  }

  .kit-inline-rename__error {
    color: var(--accent-red);
    font-size: var(--font-size-xs);
    overflow-wrap: anywhere;
  }
</style>

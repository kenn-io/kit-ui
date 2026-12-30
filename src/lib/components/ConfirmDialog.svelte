<script module lang="ts">
  import type { ConfirmDialogTone } from "./confirm-dialog.js";

  export type { ConfirmDialogTone };
</script>

<script lang="ts">
  import type { Snippet } from "svelte";
  import { endKeyPress } from "../utils/held-key.js";
  import Button from "./Button.svelte";
  import Modal from "./Modal.svelte";
  import Notice from "./Notice.svelte";

  interface Props {
    open: boolean;
    title: string;
    /** What will happen, in a sentence. Leave it out when the title says it all. */
    message?: string | undefined;
    /** A quieter line under the message, such as what stays unchanged. */
    hint?: string | undefined;
    /** Why the last attempt failed. Announced when it appears. */
    error?: string | undefined;
    /** Names the action, such as "Delete token", so the button reads on its own. */
    confirmLabel: string;
    cancelLabel?: string;
    /** Accent of the header and the confirm button. */
    tone?: ConfirmDialogTone;
    /** The action is running. Escape, the backdrop and both buttons do nothing. */
    busy?: boolean;
    /** Accessible name of the confirm button while busy; falls back to `confirmLabel`. */
    busyLabel?: string | undefined;
    /** Holds the confirm button until the choices in `children` are complete. */
    confirmDisabled?: boolean;
    maxWidth?: string | undefined;
    onconfirm: (event: MouseEvent) => void;
    /** Escape, the backdrop, or the cancel button. */
    oncancel: () => void;
    /** Details or choices, between the message and the hint. */
    children?: Snippet;
  }

  let {
    open,
    title,
    message = undefined,
    hint = undefined,
    error = undefined,
    confirmLabel,
    cancelLabel = "Cancel",
    tone = "danger",
    busy = false,
    busyLabel = undefined,
    confirmDisabled = false,
    maxWidth = undefined,
    onconfirm,
    oncancel,
    children,
  }: Props = $props();

  function cancel(): void {
    if (busy) return;
    endKeyPress();
    oncancel();
  }

  function confirm(event: MouseEvent): void {
    if (busy || confirmDisabled) return;
    // A held Enter must not press whatever has focus next: the button that
    // opened the dialog, or this one after it starts asking something else.
    endKeyPress();
    onconfirm(event);
  }

  // Start on the safe answer, unless a field in `children` asked for focus.
  function focusCancel(node: HTMLElement): void {
    endKeyPress();
    const dialog = node.closest('[role="dialog"]');
    const active = document.activeElement;
    if (active !== dialog && dialog?.contains(active)) return;
    node.querySelector("button")?.focus({ preventScroll: true });
  }
</script>

{#if open}
  <Modal {title} {tone} {maxWidth} onclose={cancel}>
    {#if message || children || hint || error}
      <div class="kit-confirm-dialog">
        {#if message}<p class="kit-confirm-dialog__message">{message}</p>{/if}
        {@render children?.()}
        {#if hint}<p class="kit-confirm-dialog__hint">{hint}</p>{/if}
        {#if error}<Notice tone="error" message={error} />{/if}
      </div>
    {/if}
    {#snippet footer()}
      <span class="kit-confirm-dialog__cancel" {@attach focusCancel}>
        <Button label={cancelLabel} disabled={busy} focusableWhenDisabled onclick={cancel} />
      </span>
      <Button
        label={confirmLabel}
        tone={tone === "info" ? "info" : "danger"}
        surface="solid"
        {busy}
        {busyLabel}
        disabled={confirmDisabled}
        onclick={confirm}
      />
    {/snippet}
  </Modal>
{/if}

<style>
  .kit-confirm-dialog {
    display: grid;
    gap: var(--space-4);
    overflow-wrap: anywhere;
  }

  .kit-confirm-dialog__message,
  .kit-confirm-dialog__hint {
    margin: 0;
    line-height: 1.45;
  }

  .kit-confirm-dialog__message {
    color: var(--text-primary);
  }

  .kit-confirm-dialog__hint {
    color: var(--text-muted);
    font-size: var(--font-size-sm);
  }

  .kit-confirm-dialog__cancel {
    display: contents;
  }
</style>

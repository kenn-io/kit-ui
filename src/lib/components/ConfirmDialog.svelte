<script lang="ts">
  import type { Snippet } from "svelte";
  import Action from "./Action.svelte";
  import ActionBar from "./ActionBar.svelte";
  import Modal from "./Modal.svelte";
  import type { ButtonTone } from "./button.js";

  interface Props {
    open: boolean;
    title: string;
    /** Optional short explanation of the consequence. */
    message?: string;
    /** Concise verb-noun label for the confirming button (e.g. "Delete token"). */
    confirmLabel: string;
    cancelLabel?: string;
    tone?: "danger" | "warning" | "info";
    busy?: boolean;
    busyLabel?: string;
    onConfirm: () => void;
    onCancel: () => void;
    /** Optional rich content inside the dialog body (replaces or follows `message`). */
    children?: Snippet;
  }

  let {
    open,
    title,
    message = undefined,
    confirmLabel,
    cancelLabel = "Cancel",
    tone = "danger",
    busy = false,
    busyLabel = undefined,
    onConfirm,
    onCancel,
    children = undefined,
  }: Props = $props();

  const confirmTone = $derived<ButtonTone>(tone === "info" ? "info" : "danger");

  function handleCancel() {
    if (busy) return;
    onCancel();
  }
</script>

{#if open}
  <Modal {title} {tone} onclose={handleCancel} closeOnOverlayClick={!busy} closable={false}>
    {#if message}
      <p class="kit-confirm-dialog__message">{message}</p>
    {/if}
    {#if children}
      {@render children()}
    {/if}
    {#snippet footer()}
      <ActionBar align="end">
        {#snippet secondary()}
          <Action
            presentation="text"
            label={cancelLabel}
            surface="outline"
            disabled={busy}
            onclick={handleCancel}
          />
        {/snippet}
        {#snippet primary()}
          <Action
            presentation="text"
            label={confirmLabel}
            surface="solid"
            tone={confirmTone}
            {busy}
            {busyLabel}
            onclick={onConfirm}
          />
        {/snippet}
      </ActionBar>
    {/snippet}
  </Modal>
{/if}

<style>
  .kit-confirm-dialog__message {
    margin: 0;
    color: var(--text-secondary);
    font-size: var(--font-size-sm);
    line-height: 1.5;
  }
</style>

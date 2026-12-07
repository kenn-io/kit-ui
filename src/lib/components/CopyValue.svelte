<script lang="ts">
  import Button from "./Button.svelte";
  import CopyIcon from "@lucide/svelte/icons/copy";
  import CheckIcon from "@lucide/svelte/icons/check";
  import { copyToClipboard } from "../utils/clipboard.js";

  interface Props {
    value: string;
    label: string;
    ariaLabel?: string;
    mono?: boolean;
    wrap?: boolean;
    copiedLabel?: string;
    failedLabel?: string;
  }
  let {
    value,
    label,
    ariaLabel = undefined,
    mono = true,
    wrap = false,
    copiedLabel = "Copied",
    failedLabel = "Couldn't copy",
  }: Props = $props();
  let feedback = $state<{ ok: boolean } | null>(null);
  let generation = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  $effect(() => {
    void value;
    generation++;
    feedback = null;
    return () => {
      generation++;
      clearTimeout(timer);
    };
  });

  async function copy() {
    const request = ++generation;
    const ok = await copyToClipboard(value);
    if (request !== generation) return;
    feedback = { ok };
    clearTimeout(timer);
    timer = setTimeout(() => (feedback = null), 1500);
  }
</script>

<span class="kit-copy-value-wrap">
  <Button
    size="sm"
    surface="soft"
    class={`kit-copy-value ${mono ? "kit-copy-value--mono" : ""}`}
    ariaLabel={ariaLabel ?? `Copy ${label}: ${value}`}
    title={value}
    onclick={() => void copy()}
  >
    <span class={["kit-copy-value__value", { "kit-copy-value__value--wrap": wrap }]}>{value}</span>
    <span
      class:visible={feedback !== null}
      class:ok={feedback?.ok}
      class="kit-copy-value__icon"
      aria-hidden="true"
    >
      {#if feedback?.ok}<CheckIcon size={13} />{:else}<CopyIcon size={13} />{/if}
    </span>
    <span class={["kit-copy-value__feedback", { "kit-sr-only": !feedback }]} aria-hidden="true"
      >{feedback ? (feedback.ok ? copiedLabel : failedLabel) : ""}</span
    >
  </Button>
  <span class="kit-sr-only" role="status"
    >{feedback ? (feedback.ok ? copiedLabel : failedLabel) : ""}</span
  >
</span>

<style>
  .kit-copy-value-wrap {
    display: inline-flex;
    max-width: 100%;
    vertical-align: baseline;
  }
  :global(.kit-copy-value.kit-button.kit-button--soft.kit-button--neutral) {
    display: inline-flex;
    max-width: 100%;
    min-width: 0;
    min-height: 24px;
    vertical-align: baseline;
    gap: var(--space-1);
    padding: 2px var(--space-2);
    border: 1px solid var(--border-default);
    border-radius: var(--radius-md);
    background: var(--bg-inset);
    box-shadow: none;
    color: inherit;
    font-size: inherit;
    font-weight: inherit;
    text-align: left;
  }
  :global(.kit-copy-value.kit-button.kit-button--soft.kit-button--neutral:hover:not(:disabled)) {
    border-color: var(--border-default);
    background: var(--bg-surface-hover);
    box-shadow: none;
  }
  :global(.kit-copy-value--mono) .kit-copy-value__value {
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
  }
  .kit-copy-value__value {
    color: var(--text-primary);
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .kit-copy-value__value--wrap {
    overflow: visible;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .kit-copy-value__icon {
    display: none;
    flex: none;
    color: var(--text-muted);
  }
  .kit-copy-value__icon.visible,
  :global(.kit-copy-value:hover) .kit-copy-value__icon,
  :global(.kit-copy-value:focus-visible) .kit-copy-value__icon {
    display: inline-flex;
  }
  .kit-copy-value__icon.ok {
    color: var(--accent-green);
  }
  .kit-copy-value__feedback {
    font-family: var(--font-sans);
    font-size: var(--font-size-xs);
    color: var(--text-muted);
  }
  @media (hover: none), (pointer: coarse) {
    .kit-copy-value__value--wrap {
      overflow: visible;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .kit-copy-value__icon {
      display: inline-flex;
    }
  }
</style>

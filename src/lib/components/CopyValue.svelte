<script lang="ts">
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
  function click(event: MouseEvent) {
    const selection = window.getSelection();
    if (
      selection &&
      !selection.isCollapsed &&
      selection.anchorNode &&
      (event.currentTarget as HTMLElement).contains(selection.anchorNode)
    )
      return;
    void copy();
  }
  function keydown(event: KeyboardEvent) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      void copy();
    }
  }
</script>

<span class="kit-copy-value-wrap">
  <span
    class={["kit-copy-value", { "kit-copy-value--mono": mono, "kit-copy-value--wrap": wrap }]}
    role="button"
    tabindex="0"
    aria-label={ariaLabel ?? `Copy ${label}: ${value}`}
    title={value}
    onclick={click}
    onkeydown={keydown}
  >
    <span class={["kit-copy-value__value", { "kit-copy-value__value--wrap": wrap }]}>{value}</span>
    <span class="kit-copy-value__status" aria-hidden="true">
      <span class:visible={feedback !== null} class:ok={feedback?.ok} class="kit-copy-value__icon">
        {#if feedback?.ok}<CheckIcon size={13} />{:else}<CopyIcon size={13} />{/if}
      </span>
      <span class="kit-copy-value__feedback">
        <span class:visible={feedback?.ok === true}>{copiedLabel}</span>
        <span class:visible={feedback?.ok === false}>{failedLabel}</span>
      </span>
    </span>
  </span>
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
  .kit-copy-value {
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    max-width: 100%;
    min-width: 0;
    min-height: 24px;
    gap: var(--space-1);
    padding: 2px var(--space-2);
    border: 1px solid var(--border-default);
    border-radius: var(--radius-md);
    background: var(--bg-inset);
    cursor: pointer;
  }
  .kit-copy-value:hover {
    background: var(--bg-surface-hover);
  }
  .kit-copy-value--mono {
    font-size: var(--font-size-xs);
  }
  .kit-copy-value--mono .kit-copy-value__value {
    font-family: var(--font-mono);
  }
  .kit-copy-value--wrap {
    align-items: flex-start;
    line-height: 1.5;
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
  .kit-copy-value__status {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: var(--space-1);
  }
  .kit-copy-value--wrap .kit-copy-value__status {
    height: 1.5em;
  }
  .kit-copy-value__icon {
    display: inline-flex;
    flex: none;
    color: var(--text-muted);
    visibility: hidden;
  }
  .kit-copy-value__icon.visible,
  .kit-copy-value:hover .kit-copy-value__icon,
  .kit-copy-value:focus-visible .kit-copy-value__icon {
    visibility: visible;
  }
  .kit-copy-value__icon.ok {
    color: var(--accent-green);
  }
  .kit-copy-value__feedback {
    display: inline-grid;
    flex: none;
    font-family: var(--font-sans);
    font-size: var(--font-size-xs);
    color: var(--text-muted);
    white-space: nowrap;
  }
  .kit-copy-value__feedback > span {
    grid-area: 1 / 1;
    visibility: hidden;
  }
  .kit-copy-value__feedback > span.visible {
    visibility: visible;
  }
  @media (hover: none), (pointer: coarse) {
    .kit-copy-value__icon {
      visibility: visible;
    }
  }
</style>

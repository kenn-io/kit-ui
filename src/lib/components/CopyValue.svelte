<script lang="ts">
  import { tick } from "svelte";
  import CopyIcon from "@lucide/svelte/icons/copy";
  import CheckIcon from "@lucide/svelte/icons/check";
  import AlertIcon from "@lucide/svelte/icons/circle-alert";
  import { copyToClipboard } from "../utils/clipboard.js";
  import { hasTextSelection } from "./copy-selection.js";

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
  let announcement = $state("");
  let generation = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Parents often pass a field of a record they replace; reset only when the text changes.
  const identity = $derived(value);

  $effect(() => {
    void identity;
    generation++;
    feedback = null;
    announcement = "";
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
    timer = setTimeout(() => {
      feedback = null;
      announcement = "";
    }, 1500);
    // Clear first so a repeated message is a new announcement.
    announcement = "";
    await tick();
    if (request === generation) announcement = ok ? copiedLabel : failedLabel;
  }
  function click(event: MouseEvent) {
    if (hasTextSelection(event.currentTarget as HTMLElement)) return;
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
    title={!wrap && feedback?.ok === false ? failedLabel : value}
    onclick={click}
    onkeydown={keydown}
  >
    <!-- Precedes the value so a wrapped value can float it beside the first line. -->
    <span class="kit-copy-value__status">
      <span
        class:visible={feedback !== null}
        class:ok={feedback?.ok}
        class:failed={!wrap && feedback?.ok === false}
        class="kit-copy-value__icon"
        aria-hidden="true"
      >
        {#if feedback?.ok}<CheckIcon
            size={13}
          />{:else if !wrap && feedback?.ok === false}<AlertIcon size={13} />{:else}<CopyIcon
            size={13}
          />{/if}
      </span>
      {#if wrap}
        <span class="kit-copy-value__feedback" aria-hidden="true">
          <span class:visible={feedback?.ok === true}>{copiedLabel}</span>
          <span class:visible={feedback?.ok === false}>{failedLabel}</span>
        </span>
      {/if}
    </span>
    <span class={["kit-copy-value__value", { "kit-copy-value__value--wrap": wrap }]}>{value}</span>
  </span>
  <span class="kit-sr-only" role="status">{announcement}</span>
</span>

<style>
  .kit-copy-value-wrap {
    display: inline-flex;
    min-width: 0;
    max-width: 100%;
    vertical-align: baseline;
  }
  /* The value track grows to its text and shrinks to zero, so the control
   * never forces its parent wider; the icon slot is always reserved. */
  .kit-copy-value {
    box-sizing: border-box;
    display: inline-grid;
    grid-template-columns: minmax(0, max-content) auto;
    align-items: center;
    max-width: 100%;
    min-width: 0;
    min-height: 24px;
    column-gap: var(--space-3);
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
  /* Later lines of a wrapped value use the full width; the status floats
   * beside the first line, its width still reserved in every state. */
  .kit-copy-value--wrap {
    display: flow-root;
    line-height: 1.5;
  }
  .kit-copy-value__status {
    display: contents;
  }
  .kit-copy-value--wrap .kit-copy-value__status {
    box-sizing: border-box;
    display: flex;
    float: right;
    max-width: 100%;
    height: 1.5em;
    align-items: center;
    column-gap: var(--space-1);
    padding-left: var(--space-3);
  }
  .kit-copy-value__value {
    order: -1;
    color: var(--text-primary);
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  /* Inline, so a short value counts beside the status in the control's
   * width and stays on the first line. */
  .kit-copy-value__value--wrap {
    display: inline;
    overflow: visible;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .kit-copy-value__icon {
    display: inline-flex;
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
  .kit-copy-value__icon.failed {
    color: var(--accent-red);
  }
  .kit-copy-value__feedback {
    display: inline-grid;
    min-width: 0;
    overflow: hidden;
    font-family: var(--font-sans);
    font-size: var(--font-size-xs);
    color: var(--text-muted);
    white-space: nowrap;
  }
  .kit-copy-value__feedback > span {
    grid-area: 1 / 1;
    overflow: hidden;
    text-overflow: ellipsis;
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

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
    title={feedback?.ok === false ? failedLabel : value}
    onclick={click}
    onkeydown={keydown}
  >
    <!-- Precedes the value so a wrapped value can float it beside the first line. -->
    <span class="kit-copy-value__status">
      <span
        class:visible={feedback !== null}
        class:ok={feedback?.ok}
        class:failed={feedback?.ok === false}
        class="kit-copy-value__icon"
        aria-hidden="true"
      >
        {#if feedback?.ok}
          <CheckIcon size={13} />
        {:else if feedback?.ok === false}
          <AlertIcon size={13} />
        {:else}
          <CopyIcon size={13} />
        {/if}
      </span>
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
  /* On the box, so a wrapped value trims to the mono font's cap height. */
  .kit-copy-value--mono {
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
  }
  /* Later lines of a wrapped value use the full width; the icon floats
   * beside the first line, its width reserved in every state. */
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
    height: 1.5em;
    align-items: center;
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
  /* A line box keeps room below the baseline for descenders, so IDs and
   * hashes, which rarely have any, sat above the box's center. Trimming the
   * text to its cap height centers the letters, and the icon with them. */
  @supports (text-box: trim-both cap alphabetic) {
    /* The padding gives descenders room inside the overflow clip; the
     * negative margin keeps it out of the layout. */
    .kit-copy-value__value:not(.kit-copy-value__value--wrap) {
      text-box: trim-both cap alphabetic;
      padding-block: 0.4em;
      margin-block: -0.4em;
    }
    /* 22px is the 24px minimum height less the border, so the first line's
     * letters center 12px from the top, the middle of a one-line box. */
    .kit-copy-value--wrap {
      position: relative;
      text-box: trim-both cap alphabetic;
      padding-block: calc((22px - 1cap) / 2);
    }
    /* The float only keeps the icon's width free on the first line. Chrome
     * moves a float up with a trimmed line only when the value fits on one
     * line, so the icon is placed on its own, centered on the first line:
     * 11px inside the border, or half the cap height once that passes 22px.
     * 13px is the icon size. */
    .kit-copy-value--wrap .kit-copy-value__status {
      width: calc(var(--space-3) + 13px);
      height: 1cap;
    }
    .kit-copy-value--wrap .kit-copy-value__icon {
      position: absolute;
      top: calc(max(22px, 1cap) / 2 - 6.5px);
      right: var(--space-2);
    }
  }
  /* Dimmed at rest so the box has no empty space on the right, and
   * brightened on hover, focus, or feedback; only paint changes, so the
   * layout never moves. */
  .kit-copy-value__icon {
    display: inline-flex;
    color: var(--text-muted);
    opacity: 0.55;
  }
  .kit-copy-value__icon.visible,
  .kit-copy-value:hover .kit-copy-value__icon,
  .kit-copy-value:focus-visible .kit-copy-value__icon {
    opacity: 1;
  }
  .kit-copy-value__icon.ok {
    color: var(--accent-green);
  }
  .kit-copy-value__icon.failed {
    color: var(--accent-red);
  }
  @media (hover: none), (pointer: coarse) {
    .kit-copy-value__icon {
      opacity: 1;
    }
  }
</style>

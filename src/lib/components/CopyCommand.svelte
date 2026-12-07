<script lang="ts">
  import { untrack } from "svelte";
  import { SvelteMap } from "svelte/reactivity";
  import CopyIcon from "@lucide/svelte/icons/copy";
  import CheckIcon from "@lucide/svelte/icons/check";
  import { copyToClipboard } from "../utils/clipboard.js";

  interface Props {
    command: string | string[];
    label?: string;
    wrap?: boolean;
    width?: "fit" | "fill";
    copiedLabel?: string;
    failedLabel?: string;
    oncopy?: (text: string, ok: boolean) => void;
    class?: string;
  }
  let {
    command,
    label = "command",
    wrap = true,
    width = "fit",
    copiedLabel = "Copied",
    failedLabel = "Couldn't copy",
    oncopy,
    class: className = "",
  }: Props = $props();
  let commands = $derived(typeof command === "string" ? [command] : command);
  let rows = $derived(
    commands.map((text, index) => ({ text, index })).filter(({ text }) => text.trim().length > 0),
  );
  const copied = new SvelteMap<number, string>();
  let flash = $state<{ index: number; text: string; ok: boolean } | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    const current = [...commands];
    untrack(() => {
      for (const [index, text] of copied) if (current[index] !== text) copied.delete(index);
      if (flash && current[flash.index] !== flash.text) {
        flash = null;
        clearTimeout(timer);
      }
    });
  });
  $effect(() => () => clearTimeout(timer));
  async function copy(text: string, index: number, row: HTMLElement) {
    const ok = await copyToClipboard(text);
    if (!row.isConnected || commands[index] !== text) {
      oncopy?.(text, ok);
      return;
    }
    if (ok) copied.set(index, text);
    else {
      const selection = window.getSelection();
      const content = row.querySelector(".kit-copy-command__text");
      if (selection && content) selection.selectAllChildren(content);
    }
    flash = { index, text, ok };
    clearTimeout(timer);
    timer = setTimeout(() => (flash = null), 1500);
    oncopy?.(text, ok);
  }
  function click(event: MouseEvent, text: string, index: number) {
    const row = event.currentTarget as HTMLElement;
    const selection = window.getSelection();
    if (
      selection &&
      !selection.isCollapsed &&
      selection.anchorNode &&
      row.contains(selection.anchorNode)
    )
      return;
    void copy(text, index, row);
  }
  function keydown(event: KeyboardEvent, text: string, index: number) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      void copy(text, index, event.currentTarget as HTMLElement);
    }
  }
</script>

{#if rows.length > 0}
  <div class={["kit-copy-command", { "kit-copy-command--fill": width === "fill" }, className]}>
    {#each rows as { text, index } (index)}
      <div
        class="kit-copy-command__row"
        role="button"
        tabindex="0"
        aria-label={`Copy ${label}: ${text}`}
        onclick={(event) => click(event, text, index)}
        onkeydown={(event) => keydown(event, text, index)}
      >
        <code class={["kit-copy-command__text", { "kit-copy-command__text--nowrap": !wrap }]}
          >{#if wrap}{#each text.split(/(\s+)/) as word, i (i)}{#if /\s+/.test(word)}{word}{:else}<span
                  >{word}</span
                >{/if}{/each}{:else}{text}{/if}</code
        >
        <span
          class:active={(flash?.index === index && flash.text === text) ||
            copied.get(index) === text}
          class:done={flash?.index === index && flash.text === text && flash.ok}
          class="kit-copy-command__status"
          aria-hidden="true"
        >
          <span class="kit-copy-command__reserve">{copiedLabel}</span><span
            class="kit-copy-command__reserve">{failedLabel}</span
          >
          <span class="kit-copy-command__status-content"
            >{#if flash?.index === index && flash.text === text && !flash.ok}{failedLabel}{:else if copied.get(index) === text}<CheckIcon
                size={14}
              />{#if flash?.index === index && flash.text === text}{copiedLabel}{/if}{:else}<CopyIcon
                size={14}
              />{/if}</span
          >
        </span>
      </div>
    {/each}
    <span class="kit-sr-only" role="status"
      >{flash ? (flash.ok ? copiedLabel : failedLabel) : ""}</span
    >
  </div>
{/if}

<style>
  .kit-copy-command {
    box-sizing: border-box;
    width: fit-content;
    max-width: 100%;
    border: 1px solid var(--border-default);
    border-radius: var(--radius-md);
    background: var(--bg-inset);
    overflow: hidden;
    font-family: var(--font-mono);
    font-size: var(--font-size-sm);
  }
  .kit-copy-command--fill {
    width: 100%;
  }
  .kit-copy-command__row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-5);
    line-height: 1.5;
    cursor: pointer;
  }
  .kit-copy-command__row + .kit-copy-command__row {
    border-top: 1px solid var(--border-muted);
  }
  .kit-copy-command__row:hover {
    background: var(--bg-surface-hover);
  }
  .kit-copy-command__row:focus-visible {
    outline: var(--focus-ring);
    outline-offset: -2px;
  }
  .kit-copy-command__text {
    min-width: 0;
    white-space: pre-wrap;
    padding-left: 2ch;
    text-indent: -2ch;
  }
  .kit-copy-command__text span {
    display: inline-block;
    max-width: 100%;
    overflow-wrap: anywhere;
    text-indent: 0;
  }
  .kit-copy-command__text--nowrap {
    white-space: pre;
    overflow-x: auto;
    padding-left: 0;
    text-indent: 0;
  }
  .kit-copy-command__status {
    display: grid;
    grid-template-columns: 14px auto;
    gap: var(--space-1);
    align-items: center;
    justify-self: end;
    height: calc(var(--font-size-sm) * 1.5);
    color: var(--text-muted);
    opacity: 0;
    font-family: var(--font-sans);
    font-size: var(--font-size-xs);
  }
  .kit-copy-command__reserve {
    grid-column: 2;
    grid-row: 1;
    visibility: hidden;
  }
  .kit-copy-command__status-content {
    grid-column: 1 / -1;
    grid-row: 1;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: var(--space-1);
  }
  .kit-copy-command__status.done {
    color: var(--accent-green);
  }
  .kit-copy-command__status.active,
  .kit-copy-command__row:hover .kit-copy-command__status,
  .kit-copy-command__row:focus-visible .kit-copy-command__status {
    opacity: 1;
  }
  @media (hover: none), (pointer: coarse) {
    .kit-copy-command__status {
      opacity: 1;
    }
  }
</style>

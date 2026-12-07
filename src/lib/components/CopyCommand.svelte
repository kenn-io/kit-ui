<script lang="ts">
  import { tick, untrack } from "svelte";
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
  let rows = $derived.by(() => {
    const counts = new Map<string, number>();
    return commands
      .map((text) => text.replace(/[\r\n]+$/, ""))
      .filter((text) => text.trim().length > 0)
      .map((text) => {
        const count = counts.get(text) ?? 0;
        counts.set(text, count + 1);
        return { text, key: JSON.stringify([text, count]) };
      });
  });
  const copied = new SvelteMap<string, string>();
  const flashes = new SvelteMap<string, { text: string; ok: boolean }>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const clicks = new Map<string, Set<ReturnType<typeof setTimeout>>>();
  let announcement = $state("");
  let announcementGeneration = 0;
  $effect(() => {
    const keys = new Set(rows.map((row) => row.key));
    untrack(() => {
      for (const key of copied.keys()) if (!keys.has(key)) copied.delete(key);
      for (const key of flashes.keys())
        if (!keys.has(key)) {
          flashes.delete(key);
          clearTimeout(timers.get(key));
          timers.delete(key);
        }
    });
  });
  $effect(() => () => {
    for (const timer of timers.values()) clearTimeout(timer);
    for (const pending of clicks.values()) for (const timer of pending) clearTimeout(timer);
    announcementGeneration++;
  });
  function clearFlash(key: string) {
    flashes.delete(key);
    timers.delete(key);
  }
  function showFlash(key: string, text: string, ok: boolean) {
    flashes.delete(key);
    flashes.set(key, { text, ok });
    clearTimeout(timers.get(key));
    timers.set(
      key,
      setTimeout(() => clearFlash(key), 1500),
    );
  }
  async function announce(message: string) {
    const generation = ++announcementGeneration;
    announcement = "";
    await tick();
    if (generation === announcementGeneration) announcement = message;
  }
  async function copy(text: string, key: string, row: HTMLElement) {
    const ok = await copyToClipboard(text);
    if (!row.isConnected || !rows.some((row) => row.key === key)) {
      oncopy?.(text, ok);
      return;
    }
    if (ok) copied.set(key, text);
    else {
      const selection = window.getSelection();
      const content = row.querySelector(".kit-copy-command__text");
      if (selection && content) selection.selectAllChildren(content);
    }
    showFlash(key, text, ok);
    void announce(ok ? copiedLabel : failedLabel);
    oncopy?.(text, ok);
  }
  function click(event: MouseEvent, text: string, key: string) {
    const row = event.currentTarget as HTMLElement;
    if (event.detail > 1) {
      for (const timer of clicks.get(key) ?? []) clearTimeout(timer);
      clicks.delete(key);
      return;
    }
    const selection = window.getSelection();
    if (
      selection &&
      !selection.isCollapsed &&
      selection.anchorNode &&
      row.contains(selection.anchorNode)
    )
      return;
    if (event.detail === 0) {
      void copy(text, key, row);
      return;
    }
    const pending = clicks.get(key) ?? new Set();
    clicks.set(key, pending);
    const timer = setTimeout(() => {
      pending.delete(timer);
      if (pending.size === 0) clicks.delete(key);
      const selection = window.getSelection();
      if (
        row.isConnected &&
        rows.some((item) => item.key === key) &&
        (!selection ||
          selection.isCollapsed ||
          !selection.anchorNode ||
          !row.contains(selection.anchorNode))
      )
        void copy(text, key, row);
    }, 250);
    pending.add(timer);
  }
  function keydown(event: KeyboardEvent, text: string, key: string) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      void copy(text, key, event.currentTarget as HTMLElement);
    }
  }
</script>

{#if rows.length > 0}
  <div class={["kit-copy-command", { "kit-copy-command--fill": width === "fill" }, className]}>
    {#each rows as { text, key } (key)}
      <div
        class="kit-copy-command__row"
        role="button"
        tabindex="0"
        aria-label={`Copy ${label}: ${text}`}
        onclick={(event) => click(event, text, key)}
        onkeydown={(event) => keydown(event, text, key)}
      >
        <code class={["kit-copy-command__text", { "kit-copy-command__text--nowrap": !wrap }]}
          >{#if wrap}{#each text.split(/(\s+)/) as word, i (i)}{#if /\s+/.test(word)}{word}{:else}<span
                  >{word}</span
                >{/if}{/each}{:else}{text}{/if}</code
        >
        <span
          class:active={flashes.get(key)?.text === text || copied.get(key) === text}
          class:done={flashes.get(key)?.text === text && flashes.get(key)?.ok}
          class="kit-copy-command__status"
          aria-hidden="true"
        >
          <span class="kit-copy-command__reserve">{copiedLabel}</span><span
            class="kit-copy-command__reserve">{failedLabel}</span
          >
          <span class="kit-copy-command__status-content"
            >{#if flashes.get(key)?.text === text && !flashes.get(key)?.ok}{failedLabel}{:else if copied.get(key) === text}<CheckIcon
                size={14}
              />{#if flashes.get(key)?.text === text}{copiedLabel}{/if}{:else}<CopyIcon
                size={14}
              />{/if}</span
          >
        </span>
      </div>
    {/each}
    <span class="kit-sr-only" role="status">{announcement}</span>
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
    grid-template-columns: 14px minmax(0, 1fr);
    width: 64px;
    gap: var(--space-1);
    align-items: center;
    justify-self: end;
    min-height: calc(var(--font-size-sm) * 1.5);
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
    overflow-wrap: anywhere;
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

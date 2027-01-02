<script lang="ts">
  import { tick } from "svelte";
  import { SvelteMap, SvelteSet } from "svelte/reactivity";
  import CopyIcon from "@lucide/svelte/icons/copy";
  import CheckIcon from "@lucide/svelte/icons/check";
  import CircleAlertIcon from "@lucide/svelte/icons/circle-alert";
  import { copyToClipboard } from "../utils/clipboard.js";
  import { hasTextSelection } from "./copy-selection.js";

  interface Props {
    command: string | string[];
    label?: string;
    ariaLabel?: string;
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
    ariaLabel = undefined,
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
      .map((text) => {
        const trimmed = text.trimEnd();
        const backslashes = trimmed.match(/\\+$/)?.[0].length ?? 0;
        return backslashes % 2 === 1 && text[trimmed.length] === " " ? `${trimmed} ` : trimmed;
      })
      .filter((text) => text.trim().length > 0)
      .map((text) => {
        const count = counts.get(text) ?? 0;
        counts.set(text, count + 1);
        return { text, key: JSON.stringify([text, count]) };
      });
  });
  const copied = new SvelteSet<string>();
  let nextAttempt = 0;
  const latestAttempts = new Map<string, number>();
  const flashes = new SvelteMap<string, boolean>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  let announcement = $state("");
  // Parents often rebuild the same commands; reset only when the text changes.
  const identity = $derived(JSON.stringify(commands));
  $effect(() => {
    void identity;
    copied.clear();
    flashes.clear();
    latestAttempts.clear();
    for (const timer of timers.values()) clearTimeout(timer);
    timers.clear();
    nextAttempt++;
    announcement = "";
  });
  $effect(() => () => {
    for (const timer of timers.values()) clearTimeout(timer);
  });
  function clearFlash(key: string) {
    flashes.delete(key);
    timers.delete(key);
  }
  function showFlash(key: string, ok: boolean) {
    flashes.set(key, ok);
    clearTimeout(timers.get(key));
    timers.set(
      key,
      setTimeout(() => clearFlash(key), 1500),
    );
  }
  async function announce(message: string, attempt: number) {
    announcement = "";
    await tick();
    if (attempt === nextAttempt) announcement = message;
  }
  async function copy(text: string, key: string, row: HTMLElement) {
    const attempt = ++nextAttempt;
    latestAttempts.set(key, attempt);
    const ok = await copyToClipboard(text);
    if (!row.isConnected || latestAttempts.get(key) !== attempt) {
      oncopy?.(text, ok);
      return;
    }
    if (ok) {
      copied.add(key);
    } else {
      copied.delete(key);
      if (attempt === nextAttempt) {
        const selection = window.getSelection();
        const content = row.querySelector(".kit-copy-command__text");
        if (selection && content) selection.selectAllChildren(content);
      }
    }
    showFlash(key, ok);
    if (attempt === nextAttempt) void announce(ok ? copiedLabel : failedLabel, attempt);
    oncopy?.(text, ok);
  }
  function click(event: MouseEvent, text: string, key: string) {
    const row = event.currentTarget as HTMLElement;
    if (hasTextSelection(row)) return;
    void copy(text, key, row);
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
        aria-label={ariaLabel ?? `Copy ${label}: ${text}`}
        onclick={(event) => click(event, text, key)}
        onkeydown={(event) => keydown(event, text, key)}
      >
        <code class={["kit-copy-command__text", { "kit-copy-command__text--nowrap": !wrap }]}>
          {#if wrap}
            {#each text.split(/(\s+)/) as word, i (i)}
              {#if /\s+/.test(word)}
                {word}
              {:else if word}
                <span class:first={i === 0}>
                  {word}
                </span>
              {/if}
            {/each}
          {:else}
            {text}
          {/if}
        </code>
        <span
          class:active={flashes.has(key) || copied.has(key)}
          class:done={flashes.get(key) === true}
          class:failed={flashes.get(key) === false}
          class="kit-copy-command__status"
          aria-hidden="true"
        >
          {#if flashes.get(key) === false}
            <CircleAlertIcon size="0.75em" />
          {:else if copied.has(key)}
            <CheckIcon size="0.75em" />
          {:else}
            <CopyIcon size="0.75em" />
          {/if}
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
    font-family: monospace;
  }
  .kit-copy-command--fill {
    width: 100%;
  }
  .kit-copy-command__row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    column-gap: 0.5em;
    padding: 0.5em;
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
    direction: ltr;
    text-align: left;
    unicode-bidi: isolate;
    font-family: inherit;
    font-size: inherit;
    color: var(--text-primary);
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
  .kit-copy-command__text span.first {
    width: max-content;
    padding-left: 2ch;
    text-indent: -2ch;
  }
  .kit-copy-command__text--nowrap {
    white-space: pre;
    overflow-x: auto;
    padding-left: 0;
    text-indent: 0;
  }
  .kit-copy-command__status {
    display: flex;
    width: 0.75em;
    height: 1.5em;
    align-items: center;
    align-self: start;
    justify-self: end;
    color: var(--text-muted);
    opacity: 0;
  }
  .kit-copy-command__status.done {
    color: var(--accent-green);
  }
  .kit-copy-command__status.failed {
    color: var(--accent-red);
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

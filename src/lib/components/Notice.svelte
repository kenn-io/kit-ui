<script module lang="ts">
  import type { NoticeTone, NoticeVariant } from "./notice.js";

  export type { NoticeTone, NoticeVariant };
</script>

<script lang="ts">
  import InfoIcon from "@lucide/svelte/icons/info";
  import type { Snippet } from "svelte";

  interface Props {
    tone?: NoticeTone;
    variant?: NoticeVariant;
    toneLabel?: string;
    title?: string;
    /** Plain-text body. Use `children` for rich content (links, code,
     * lists); when both are passed, `children` wins. */
    message?: string;
    children?: Snippet;
    /** Replaces the tone dot. For inline notices, use an icon that conveys
     * the tone visually. The tone label remains available to assistive tech. */
    icon?: Snippet;
    /** `true` (default) announces the notice as a live status (alert for
     * errors), for feedback that appears in response to something. Set
     * `false` for a static callout in page content; it renders as a
     * `note` and is not announced. */
    live?: boolean;
    actionLabel?: string;
    onaction?: () => void;
    class?: string;
  }

  let {
    tone = "info",
    variant = "card",
    toneLabel = undefined,
    title = undefined,
    message = undefined,
    children = undefined,
    icon = undefined,
    live = true,
    actionLabel = undefined,
    onaction = undefined,
    class: className = "",
  }: Props = $props();

  const DEFAULT_TONE_LABELS: Record<NoticeTone, string> = {
    info: "Info",
    success: "Success",
    warning: "Warning",
    error: "Error",
    note: "Note",
    tip: "Tip",
    important: "Important",
  };
  const resolvedToneLabel = $derived(toneLabel?.trim() || DEFAULT_TONE_LABELS[tone]);
  const role = $derived(live ? (tone === "error" ? "alert" : "status") : "note");
  const ariaLive = $derived(live ? (tone === "error" ? "assertive" : "polite") : undefined);
</script>

<div
  class="kit-notice {className}"
  data-tone={tone}
  data-variant={variant}
  {role}
  aria-live={ariaLive}
>
  {#if icon}
    <span class="kit-notice__icon" aria-hidden="true">{@render icon()}</span>
  {:else if tone === "info"}
    <span class="kit-notice__info" aria-hidden="true"><InfoIcon size={14} /></span>
  {:else}
    <span class="kit-notice__mark" aria-hidden="true"></span>
  {/if}
  <div class="kit-notice__content">
    <p class:kit-sr-only={variant === "inline" && !!icon} class="kit-notice__tone">
      {resolvedToneLabel}
    </p>
    {#if title}<p class="kit-notice__title">{title}</p>{/if}
    {#if children}
      <div class="kit-notice__message kit-notice__body">{@render children()}</div>
    {:else if message}
      <p class="kit-notice__message">{message}</p>
    {/if}
  </div>
  {#if actionLabel && onaction}
    <button class="kit-control-states" type="button" onclick={onaction}>{actionLabel}</button>
  {/if}
</div>

<style>
  .kit-notice {
    --kit-notice-accent: var(--accent-blue);

    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: start;
    gap: var(--space-4);
    /* A row's side inset, so a notice above a table starts its mark on the
       table's text column; the line's half-leading already sits above and
       below the text. */
    padding: var(--card-pad-block) var(--row-pad-inline);
    background: color-mix(in srgb, var(--kit-notice-accent) 8%, var(--bg-surface));
    border: var(--border-width) solid
      color-mix(in srgb, var(--kit-notice-accent) 32%, var(--border-default));
    border-radius: var(--radius-md);
    color: var(--text-primary);
  }

  .kit-notice[data-tone="success"] {
    --kit-notice-accent: var(--accent-green);
  }

  .kit-notice[data-tone="warning"] {
    --kit-notice-accent: var(--accent-amber);
  }

  .kit-notice[data-tone="error"] {
    --kit-notice-accent: var(--accent-red);
  }

  .kit-notice[data-tone="note"] {
    --kit-notice-accent: var(--text-muted);
  }

  .kit-notice[data-tone="tip"] {
    --kit-notice-accent: var(--accent-teal);
  }

  .kit-notice[data-tone="important"] {
    --kit-notice-accent: var(--accent-purple);
  }

  .kit-notice__mark {
    width: 8px;
    height: 8px;
    margin-top: 6px;
    border-radius: 50%;
    background: var(--kit-notice-accent);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--kit-notice-accent) 16%, transparent);
  }

  /* An info notice tells, it doesn't report a state: its mark is the info
   * glyph in secondary ink, never a status dot or ring, and never the
   * accent, which belongs to links and selection. It centers on the
   * message's first line. */
  .kit-notice__info {
    display: inline-flex;
    margin-top: calc((1.5 * var(--font-size-sm) - 14px) / 2);
    color: var(--text-secondary);
    line-height: 0;
  }

  .kit-notice__icon {
    display: inline-flex;
    color: var(--kit-notice-accent);
    line-height: 0;
  }

  .kit-notice__icon :global(svg) {
    width: 16px;
    height: 16px;
  }

  .kit-notice__content {
    min-width: 0;
  }

  .kit-notice__tone:not(:global(.kit-sr-only)),
  .kit-notice__title,
  .kit-notice__message {
    margin: 0;
  }

  .kit-notice__tone {
    color: var(--text-secondary);
    font-size: var(--font-size-xs);
    font-weight: var(--font-weight-semibold);
    line-height: 1.4;
  }

  .kit-notice__tone:not(:global(.kit-sr-only)) {
    margin-bottom: var(--space-1);
  }

  .kit-notice__title {
    margin-bottom: var(--space-1);
    font-size: var(--font-size-md);
    font-weight: var(--font-weight-semibold);
  }

  .kit-notice__message {
    color: var(--text-secondary);
    font-size: var(--font-size-sm);
    line-height: 1.5;
    overflow-wrap: anywhere;
  }

  .kit-notice__body > :global(:first-child) {
    margin-top: 0;
  }

  .kit-notice__body > :global(:last-child) {
    margin-bottom: 0;
  }

  .kit-notice__body :global(ul),
  .kit-notice__body :global(ol) {
    margin: 0;
    padding-left: 1.25em;
  }

  .kit-notice__body :global(a) {
    color: var(--text-primary);
  }

  .kit-notice__body :global(code) {
    font-family: var(--font-mono);
    font-size: 0.92em;
  }

  .kit-notice[data-variant="inline"] {
    box-sizing: border-box;
    align-content: center;
    gap: var(--space-2);
    min-height: var(--space-8);
    padding: var(--space-2) var(--space-4);
    background: color-mix(in srgb, var(--kit-notice-accent) 12%, var(--bg-surface));
    border: 0;
  }

  .kit-notice[data-variant="inline"] .kit-notice__content {
    position: relative;
  }

  .kit-notice[data-variant="inline"] .kit-notice__mark {
    margin-top: calc((var(--font-size-xs) * 1.4 - 8px) / 2);
    margin-inline: 3px;
  }

  .kit-notice[data-variant="inline"] .kit-notice__info {
    margin-top: calc((var(--font-size-xs) * 1.4 - 14px) / 2);
  }

  .kit-notice[data-variant="inline"] .kit-notice__icon {
    margin-top: calc((var(--font-size-sm) * 1.5 - 14px) / 2);
  }

  .kit-notice[data-variant="inline"] .kit-notice__icon :global(svg) {
    width: 14px;
    height: 14px;
  }

  .kit-notice[data-variant="inline"] .kit-notice__message {
    color: var(--text-primary);
  }

  .kit-notice[data-variant="inline"] button {
    align-self: center;
  }

  /* The action is a control-height ghost whose label, not its hover fill,
   * sits the notice's side inset from the edge; the message's first line
   * and the mark center on it. */
  .kit-notice:not([data-variant="inline"]):has(> button) .kit-notice__content {
    padding-top: max(0px, (var(--control-height) - var(--font-size-sm) * 1.5) / 2);
  }

  .kit-notice:not([data-variant="inline"]):has(> button) .kit-notice__mark {
    margin-top: calc(6px + max(0px, (var(--control-height) - var(--font-size-sm) * 1.5) / 2));
  }

  .kit-notice:not([data-variant="inline"]):has(> button) .kit-notice__info {
    margin-top: calc(
      (1.5 * var(--font-size-sm) - 14px) / 2 +
        max(0px, (var(--control-height) - var(--font-size-sm) * 1.5) / 2)
    );
  }

  .kit-notice button {
    display: inline-flex;
    align-items: center;
    height: var(--control-height);
    margin-inline-end: calc(-1 * var(--space-4));
    padding: 0 var(--space-4);
    background: transparent;
    border: 0;
    border-radius: var(--radius-sm);
    color: var(--text-primary);
    cursor: pointer;
    font: inherit;
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-semibold);
  }

  .kit-notice button:hover {
    background: color-mix(in srgb, var(--kit-notice-accent) 10%, transparent);
  }

  .kit-notice button:focus-visible {
    outline: var(--focus-ring);
    outline-offset: 2px;
  }

  @media (max-width: 640px) {
    .kit-notice {
      grid-template-columns: auto minmax(0, 1fr);
    }

    .kit-notice button {
      grid-column: 2;
      justify-self: start;
      margin-left: calc(-1 * var(--space-4));
    }
  }
</style>

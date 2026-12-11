<script module lang="ts">
  import type { NoticeTone, NoticeVariant } from "./notice.js";

  export type { NoticeTone, NoticeVariant };
</script>

<script lang="ts">
  import type { Snippet } from "svelte";
  import Button from "./Button.svelte";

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
    <Button size="sm" class="kit-notice__action" label={actionLabel} onclick={onaction} />
  {/if}
</div>

<style>
  .kit-notice {
    --kit-notice-accent: var(--accent-blue);

    display: grid;
    /* The message and the action share the row, each growing toward its
       one-line width; the message takes whatever room is left. */
    grid-template-columns: max-content minmax(0, auto) minmax(0, max-content);
    align-items: start;
    gap: var(--space-4);
    padding: var(--space-5);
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

  /* The action overhangs its message line by this much on each side; the
     row's padding grows by it so a wrapped label keeps the same room. */
  .kit-notice[data-variant="inline"]:has(> :global(.kit-notice__action)) {
    padding-block: calc(
      var(--space-2) + max(0px, (var(--control-height-sm) - var(--font-size-sm) * 1.5) / 2)
    );
  }

  .kit-notice[data-variant="inline"] .kit-notice__content {
    position: relative;
  }

  .kit-notice[data-variant="inline"] .kit-notice__mark {
    margin-top: calc((var(--font-size-xs) * 1.4 - 8px) / 2);
    margin-inline: 3px;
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

  .kit-notice :global(.kit-notice__action) {
    /* Room for the first and last lines of a wrapped label; a one-line
       label still fits the 24px floor. */
    --kit-button-py: var(--space-3);
    max-width: 100%;
    /* Centers the tone label's line on the button. */
    margin-block-start: calc((var(--font-size-xs) * 1.4 - var(--control-height-sm)) / 2);
  }

  /* A long label wraps instead of clipping, so it reads in full on touch,
     where no hover can reveal it. */
  .kit-notice :global(.kit-notice__action .kit-button__label) {
    block-size: auto;
  }

  .kit-notice :global(.kit-notice__action .kit-button__label-text) {
    white-space: normal;
    overflow-wrap: anywhere;
    text-align: center;
  }

  /* The action takes one message line's height in layout, so a one-line
     message centers on it. */
  .kit-notice[data-variant="inline"] :global(.kit-notice__action) {
    align-self: center;
    margin-block: calc((var(--font-size-sm) * 1.5 - var(--control-height-sm)) / 2);
  }

  @media (max-width: 640px) {
    .kit-notice {
      grid-template-columns: auto minmax(0, 1fr);
    }

    .kit-notice[data-variant="inline"] {
      row-gap: var(--space-4);
    }

    .kit-notice[data-variant="inline"]:has(> :global(.kit-notice__action)) {
      padding-block: var(--space-2);
    }

    /* [data-variant] outranks the inline margin above. */
    .kit-notice[data-variant] :global(.kit-notice__action) {
      grid-column: 2;
      justify-self: start;
      margin-block: 0;
    }
  }
</style>

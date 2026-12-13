<script lang="ts">
  import { tick } from "svelte";
  import TriangleAlertIcon from "@lucide/svelte/icons/triangle-alert";
  import { copyToClipboard } from "../utils/clipboard.js";
  import Button from "./Button.svelte";
  import EmptyState from "./EmptyState.svelte";

  interface Props {
    /** What failed, as a short phrase ("Can't load activity"). */
    title: string;
    /** Runs when the user presses Try again. */
    onretry: () => void;
    /** The failure's error code, such as an HTTP status. Reads "unknown" when
     * missing. */
    code?: string | number | undefined;
    /** The server never answered. The code reads "network" and a sentence says
     * the server could not be reached. */
    unreachable?: boolean;
    /** Server text for a bug report. Copied with the code, never shown. */
    message?: string | undefined;
    align?: "top" | "center";
    retryLabel?: string;
    copyLabel?: string;
    copiedLabel?: string;
    failedLabel?: string;
    codeLabel?: string;
    unreachableLabel?: string;
    /** The code shown when `unreachable` is set. */
    networkLabel?: string;
    /** The code shown when `code` is missing. */
    unknownLabel?: string;
  }

  let {
    title,
    onretry,
    code = undefined,
    unreachable = false,
    message = undefined,
    align = "center",
    retryLabel = "Try again",
    copyLabel = "Copy details",
    copiedLabel = "Copied",
    failedLabel = "Couldn't copy",
    codeLabel = "Error code",
    unreachableLabel = "Couldn't reach the server.",
    networkLabel = "network",
    unknownLabel = "unknown",
  }: Props = $props();

  let feedback = $state<{ text: string; ok: boolean } | null>(null);
  let announcement = $state("");
  let generation = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const codeText = $derived(unreachable ? networkLabel : String(code ?? "") || unknownLabel);
  const codeLine = $derived(`${codeLabel}: ${codeText}`);
  const description = $derived(unreachable ? `${unreachableLabel} ${codeLine}` : codeLine);
  const details = $derived([title, codeLine, message].filter(Boolean).join("\n"));
  // The outcome shows only while the details still match what was tried.
  const outcome = $derived(feedback?.text === details ? feedback.ok : null);

  async function copy() {
    const request = ++generation;
    const text = details;
    clearTimeout(timer);
    feedback = null;
    // Clear first so a repeated failure is a new announcement.
    announcement = "";
    const ok = await copyToClipboard(text);
    await tick();
    if (request !== generation) return;
    feedback = { text, ok };
    announcement = ok ? "" : failedLabel;
    timer = setTimeout(() => {
      feedback = null;
      announcement = "";
    }, 1500);
  }
</script>

<!-- A page or pane whose content failed to load: one message in place of the
     content, with a way to retry and a way to copy the details for a report. -->
<EmptyState {align} role="status" {title} {description}>
  {#snippet icon()}
    <TriangleAlertIcon size="24" aria-hidden="true" />
  {/snippet}
  <Button label={retryLabel} surface="solid" tone="info" onclick={onretry} />
  <Button onclick={copy}>
    <!-- The labels share one grid cell, so the button keeps the widest width
         and Try again stays put. -->
    <span class="kit-load-error__label">
      <span class:kit-load-error__hidden={outcome !== null}>{copyLabel}</span>
      <span class:kit-load-error__hidden={outcome !== true}>{copiedLabel}</span>
      <span class:kit-load-error__hidden={outcome !== false}>{failedLabel}</span>
    </span>
  </Button>
</EmptyState>
<span class="kit-sr-only" role="status">{announcement}</span>

<style>
  /* Matches Button's own label: rounded-end inset and trimmed line box. */
  .kit-load-error__label {
    display: inline-grid;
    place-items: center;
    align-content: center;
    block-size: 1lh;
    margin-inline: var(--kit-button-curve-start) var(--kit-button-curve-end);
  }

  .kit-load-error__label > * {
    grid-area: 1 / 1;
    text-box: trim-both cap alphabetic;
  }

  .kit-load-error__hidden {
    visibility: hidden;
  }
</style>

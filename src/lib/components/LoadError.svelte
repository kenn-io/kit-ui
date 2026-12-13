<script lang="ts">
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
    codeLabel = "Error code",
    unreachableLabel = "Couldn't reach the server.",
    networkLabel = "network",
    unknownLabel = "unknown",
  }: Props = $props();

  let copiedText = $state<string | null>(null);
  let generation = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const codeText = $derived(unreachable ? networkLabel : String(code ?? "") || unknownLabel);
  const codeLine = $derived(`${codeLabel}: ${codeText}`);
  const description = $derived(unreachable ? `${unreachableLabel} ${codeLine}` : codeLine);
  const details = $derived([title, codeLine, message].filter(Boolean).join("\n"));
  // Copied shows only while the clipboard still holds the current details.
  const copied = $derived(copiedText === details);

  $effect(() => () => {
    generation++;
    clearTimeout(timer);
  });

  async function copy() {
    const request = ++generation;
    const text = details;
    clearTimeout(timer);
    copiedText = null;
    if (!(await copyToClipboard(text)) || request !== generation) return;
    copiedText = text;
    timer = setTimeout(() => (copiedText = null), 1500);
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
    <!-- Both labels share one grid cell, so the button keeps the wider width
         and Try again stays put. -->
    <span class="kit-load-error__label">
      <span class:kit-load-error__hidden={copied}>{copyLabel}</span>
      <span class:kit-load-error__hidden={!copied}>{copiedLabel}</span>
    </span>
  </Button>
</EmptyState>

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

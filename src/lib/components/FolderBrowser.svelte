<script module lang="ts">
  import type { FolderBrowserEntry } from "./folder-browser.js";

  export type { FolderBrowserEntry };
</script>

<script lang="ts">
  import type { Snippet } from "svelte";
  import ArrowUp from "@lucide/svelte/icons/arrow-up";
  import FolderIcon from "@lucide/svelte/icons/folder";
  import RefreshCw from "@lucide/svelte/icons/refresh-cw";
  import { isComposingKey } from "../utils/ime.js";
  import Button from "./Button.svelte";
  import Checkbox from "./Checkbox.svelte";
  import IconButton from "./IconButton.svelte";
  import ScrollBox from "./ScrollBox.svelte";
  import Spinner from "./Spinner.svelte";
  import TextInput from "./TextInput.svelte";

  interface Props {
    /** The folder the list shows. The app sets it after each load. */
    path: string;
    /** The folder Up opens. Absent or empty disables Up. */
    parent?: string;
    /** Folders to list, in the app's order. */
    folders: readonly FolderBrowserEntry[];
    /** Asks the app to open a folder: a row, Up (`parent`), Refresh (`path`),
     * or Enter in the path field (the text as typed, unless it's blank). The
     * app loads it, then sets `path`, `parent`, `folders`, and `text`. */
    onnavigate: (path: string) => void;
    /** The path field's content (bindable). The app owns it: it writes the
     * loaded path here and leaves it alone when the person typed meanwhile. */
    text: string;
    /** Whether folders starting with a dot are listed (bindable). Persists
     * across folders. */
    showHidden?: boolean;
    pathLabel?: string;
    upLabel?: string;
    refreshLabel?: string;
    listLabel?: string;
    emptyLabel?: string;
    /** Shows a loading indicator in place of the list while the app reads a folder. */
    loading?: boolean;
    loadingLabel?: string;
    /** Shown under the path field when Enter is pressed on blank text. */
    blankLabel?: string;
    hiddenLabel?: (count: number) => string;
    /** Why the last read failed; replaces the list while set. */
    error?: string;
    /** Shows Retry beside the error. */
    onretry?: () => void;
    retryLabel?: string;
    /** Replaces the default error message and Retry. Receives `error`. */
    errorContent?: Snippet<[string]>;
    class?: string;
  }

  let {
    path,
    parent = undefined,
    folders,
    onnavigate,
    text = $bindable(),
    showHidden = $bindable(false),
    pathLabel = "Folder path",
    upLabel = "Up",
    refreshLabel = "Refresh",
    listLabel = "Folders",
    emptyLabel = "No folders here.",
    loading = false,
    loadingLabel = "Loading…",
    blankLabel = "Enter a folder path.",
    hiddenLabel = (count: number) => `Show hidden (${count})`,
    error = undefined,
    onretry = undefined,
    retryLabel = "Retry",
    errorContent = undefined,
    class: className = "",
  }: Props = $props();

  const hiddenCount = $derived(folders.filter((folder) => folder.name.startsWith(".")).length);
  const visible = $derived(
    showHidden ? folders : folders.filter((folder) => !folder.name.startsWith(".")),
  );

  let root = $state<HTMLDivElement>();
  let viewport = $state<HTMLDivElement>();
  let inputEl = $state<HTMLInputElement>();
  let hadFocus = false;
  let blankAttempt = $state(false);
  const uid = $props.id();
  const blankId = `kit-folder-browser-blank-${uid}`;
  const showBlank = $derived(blankAttempt && !text.trim());

  // A newly opened folder's list, loading state, or a new error, starts at its top.
  $effect(() => {
    void path;
    void error;
    void loading;
    if (viewport) viewport.scrollTop = 0;
  });

  // A folder swap can remove a focused row or checkbox. Return focus to the
  // list region when it was inside the browser and fell to the page.
  $effect.pre(() => {
    void visible;
    void error;
    void loading;
    hadFocus = !!root?.contains(document.activeElement);
  });
  $effect(() => {
    void visible;
    void error;
    void loading;
    if (hadFocus && document.activeElement === document.body) viewport?.focus();
  });

  // Up disables at the root; move focus off the dead control.
  $effect(() => {
    if (parent) return;
    const active = document.activeElement;
    if (active instanceof HTMLButtonElement && active.disabled && root?.contains(active)) {
      inputEl?.focus();
    }
  });

  // The second click of a double-click lands on whatever row the first one
  // brought under the pointer, so it opens nothing.
  function handleRowClick(event: MouseEvent, path: string): void {
    if (event.detail <= 1) open(path);
  }

  // Opening a folder moves focus to the list, which never unmounts, so
  // keyboard focus survives the app swapping `folders`.
  function open(path: string): void {
    viewport?.focus();
    onnavigate(path);
  }

  function handleKeydown(event: KeyboardEvent): void {
    if (event.key !== "Enter" || isComposingKey(event)) return;
    // An enclosing dialog form must not submit on Enter.
    event.preventDefault();
    // Whitespace can be part of a folder name, so forward the text as typed.
    if (text.trim()) {
      blankAttempt = false;
      onnavigate(text);
    } else {
      blankAttempt = true;
    }
  }
</script>

<div class={["kit-folder-browser", className]} bind:this={root}>
  <div class="kit-folder-browser__head">
    <IconButton
      size="sm"
      ariaLabel={upLabel}
      disabled={!parent}
      onclick={() => parent && onnavigate(parent)}
    >
      <ArrowUp size={14} />
    </IconButton>
    <TextInput
      size="sm"
      block
      ariaLabel={pathLabel}
      autocomplete="off"
      invalid={showBlank}
      ariaDescribedby={showBlank ? blankId : undefined}
      oninput={() => (blankAttempt = false)}
      bind:value={text}
      bind:inputEl
      onkeydown={handleKeydown}
    />
    <IconButton size="sm" ariaLabel={refreshLabel} onclick={() => onnavigate(path)}>
      <RefreshCw size={14} />
    </IconButton>
    {#if showBlank}
      <p class="kit-folder-browser__blank" id={blankId} role="alert">{blankLabel}</p>
    {/if}
  </div>

  <div class="kit-folder-browser__frame">
    <ScrollBox label={listLabel} class="kit-folder-browser__scroll" bind:viewport>
      <div class="kit-folder-browser__list" aria-busy={loading || undefined}>
        {#if error}
          <div class="kit-folder-browser__error" role="alert">
            {#if errorContent}
              {@render errorContent(error)}
            {:else}
              <p>{error}</p>
              {#if onretry}<Button size="sm" label={retryLabel} onclick={onretry} />{/if}
            {/if}
          </div>
        {:else if loading}
          <div class="kit-folder-browser__loading" role="status">
            <span aria-hidden="true"><Spinner size={14} /></span>
            <span>{loadingLabel}</span>
          </div>
        {:else if visible.length > 0}
          <ul class="kit-folder-browser__items">
            {#each visible as folder (folder.path)}
              <li>
                <button
                  type="button"
                  class={[
                    "kit-folder-browser__row",
                    "kit-control-states",
                    folder.name.startsWith(".") && "kit-folder-browser__row--hidden",
                  ]}
                  onclick={(event) => handleRowClick(event, folder.path)}
                >
                  <FolderIcon size={16} class="kit-folder-browser__icon" aria-hidden="true" />
                  <span class="kit-folder-browser__name">{folder.name}</span>
                </button>
              </li>
            {/each}
          </ul>
        {:else}
          <p class="kit-folder-browser__empty">{emptyLabel}</p>
        {/if}
      </div>
    </ScrollBox>
    {#if hiddenCount > 0 && !error && !loading}
      <div class="kit-folder-browser__hidden">
        <Checkbox bind:checked={showHidden} label={hiddenLabel(hiddenCount)} />
      </div>
    {/if}
  </div>
</div>

<style>
  .kit-folder-browser {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    min-width: 0;
  }

  .kit-folder-browser__head {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--space-4) var(--space-3);
  }

  /* Sits in the input's column, under the field it describes. */
  .kit-folder-browser__blank {
    grid-column: 2;
    margin: 0;
    color: var(--accent-red);
    font-size: var(--font-size-sm);
  }

  .kit-folder-browser__frame {
    display: flex;
    flex-direction: column;
    min-width: 0;
    border: var(--border-width, 1px) solid var(--border-default);
    border-radius: var(--radius-md);
    overflow: hidden;
  }

  .kit-folder-browser__frame :global(.kit-folder-browser__scroll) {
    /* ScrollBox sets flex: 1, whose zero basis would beat height here. */
    flex: none;
    height: min(320px, 45vh);
  }

  .kit-folder-browser__list {
    padding: var(--space-2);
  }

  .kit-folder-browser__items {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .kit-folder-browser__row {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    width: 100%;
    min-height: 28px;
    padding: 0 var(--space-3);
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--text-secondary);
    font: inherit;
    font-size: var(--font-size-sm);
    text-align: left;
    cursor: pointer;
  }

  .kit-folder-browser__row:hover {
    background: var(--bg-surface-hover);
  }

  .kit-folder-browser__row--hidden {
    color: var(--text-muted);
  }

  .kit-folder-browser__row :global(.kit-folder-browser__icon) {
    flex-shrink: 0;
  }

  /* Touch rows reach the 44px target, and the icon follows the label's
   * larger touch type. */
  @media (hover: none), (pointer: coarse) {
    .kit-folder-browser__row {
      min-height: 44px;
    }

    .kit-folder-browser__row :global(.kit-folder-browser__icon) {
      width: 1.25em;
      height: 1.25em;
    }

    /* Sizes the default Retry and any size="sm" Button in errorContent;
     * other controls there own their touch sizing. */
    .kit-folder-browser__error {
      --control-height-sm: 44px;
    }
  }

  .kit-folder-browser__name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .kit-folder-browser__empty {
    margin: 0;
    padding: var(--space-4) var(--space-3);
    color: var(--text-muted);
    font-size: var(--font-size-sm);
  }

  .kit-folder-browser__loading {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-4) var(--space-3);
    color: var(--text-muted);
    font-size: var(--font-size-sm);
  }

  .kit-folder-browser__error {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-4) var(--space-3);
  }

  .kit-folder-browser__error p {
    margin: 0;
    color: var(--accent-red);
    font-size: var(--font-size-sm);
    overflow-wrap: anywhere;
  }

  /* Flex, so the inline checkbox has no line-box gap below it. The left
   * padding puts the box in the folder icon column: list padding plus row
   * padding. */
  .kit-folder-browser__hidden {
    display: flex;
    align-items: center;
    padding: var(--space-2) var(--space-2) var(--space-2) calc(var(--space-2) + var(--space-3));
    border-top: var(--border-width, 1px) solid var(--border-default);
  }
</style>

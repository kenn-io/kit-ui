<script module lang="ts">
  import type { FolderBrowserEntry } from "./folder-browser.js";

  export type { FolderBrowserEntry };
</script>

<script lang="ts">
  import ArrowUp from "@lucide/svelte/icons/arrow-up";
  import FolderIcon from "@lucide/svelte/icons/folder";
  import RefreshCw from "@lucide/svelte/icons/refresh-cw";
  import { isComposingKey } from "../utils/ime.js";
  import Checkbox from "./Checkbox.svelte";
  import IconButton from "./IconButton.svelte";
  import ScrollBox from "./ScrollBox.svelte";
  import TextInput from "./TextInput.svelte";

  interface Props {
    /** The folder the list shows. The app sets it after each load. */
    path: string;
    /** The folder Up opens. Absent or empty disables Up. */
    parent?: string;
    /** Folders to list, in the app's order. */
    folders: readonly FolderBrowserEntry[];
    /** Asks the app to open a folder: a row, Up (`parent`), Refresh (`path`),
     * or Enter in the path field (the trimmed text). The app loads it, then
     * sets `path`, `parent`, `folders`, and `text`. */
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
    hiddenLabel?: (count: number) => string;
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
    hiddenLabel = (count: number) => `Show hidden (${count})`,
    class: className = "",
  }: Props = $props();

  const hiddenCount = $derived(folders.filter((folder) => folder.name.startsWith(".")).length);
  const visible = $derived(
    showHidden ? folders : folders.filter((folder) => !folder.name.startsWith(".")),
  );

  function handleKeydown(event: KeyboardEvent): void {
    if (event.key !== "Enter" || isComposingKey(event)) return;
    // An enclosing dialog form must not submit on Enter.
    event.preventDefault();
    const next = text.trim();
    if (next) onnavigate(next);
  }
</script>

<div class={["kit-folder-browser", className]}>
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
      bind:value={text}
      onkeydown={handleKeydown}
    />
    <IconButton size="sm" ariaLabel={refreshLabel} onclick={() => onnavigate(path)}>
      <RefreshCw size={14} />
    </IconButton>
  </div>

  <div class="kit-folder-browser__frame">
    <ScrollBox label={listLabel} class="kit-folder-browser__scroll">
      <div class="kit-folder-browser__list">
        {#if visible.length > 0}
          <ul class="kit-folder-browser__items" aria-label={listLabel}>
            {#each visible as folder (folder.path)}
              <li>
                <button
                  type="button"
                  class={[
                    "kit-folder-browser__row",
                    "kit-control-states",
                    folder.name.startsWith(".") && "kit-folder-browser__row--hidden",
                  ]}
                  onclick={() => onnavigate(folder.path)}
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
    {#if hiddenCount > 0}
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
    gap: var(--space-3);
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

  .kit-folder-browser__hidden {
    padding: var(--space-2) var(--space-4);
    border-top: var(--border-width, 1px) solid var(--border-default);
  }
</style>

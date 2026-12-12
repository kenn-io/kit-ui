<script module lang="ts">
  import type { ShortcutGroup, ShortcutItem } from "./shortcut-sheet.js";

  export type { ShortcutGroup, ShortcutItem };
</script>

<script lang="ts">
  import { filterShortcutGroups } from "./shortcut-sheet.js";
  import EmptyState from "./EmptyState.svelte";
  import KbdBadge from "./KbdBadge.svelte";
  import Modal from "./Modal.svelte";
  import SearchInput from "./SearchInput.svelte";

  interface Props {
    /** Shortcuts under plain headings. Groups fill two columns on a wide
     * screen and stack on a narrow one. */
    groups: ShortcutGroup[];
    /** Called when the user dismisses the sheet. */
    onclose?: () => void;
    title?: string;
    searchPlaceholder?: string;
    searchLabel?: string;
    /** Accessible label for the search box's clear button. */
    clearLabel?: string;
    /** Accessible label for the dialog's close button. */
    closeLabel?: string;
    /** Shown when the search matches nothing. */
    emptyTitle?: string;
  }

  let {
    groups,
    onclose = undefined,
    title = "Keyboard shortcuts",
    searchPlaceholder = "Search shortcuts",
    searchLabel = "Search shortcuts",
    clearLabel = "Clear search",
    closeLabel = "Close",
    emptyTitle = "No shortcuts match",
  }: Props = $props();

  let query = $state("");
  const shown = $derived(filterShortcutGroups(groups, query));

  // The list's height with no filter applied. Filtering holds the results at
  // that height so the dialog stays put while the list narrows.
  let listHeight = $state(0);
  let fullHeight = $state(0);
  $effect(() => {
    if (!query.trim()) fullHeight = listHeight;
  });
</script>

<!-- Extends Modal with a search box and a two-column list. KbdBadge hides on
     touch pointers, but a sheet opened with ? has a physical keyboard, so its
     keys stay visible. -->
<Modal {title} {onclose} {closeLabel} width="720px" maxWidth="min(720px, calc(100vw - 32px))">
  <div class="kit-shortcut-sheet">
    <SearchInput
      bind:value={query}
      block
      autofocus
      placeholder={searchPlaceholder}
      ariaLabel={searchLabel}
      {clearLabel}
    />
    <div
      class="kit-shortcut-sheet__results"
      style:--kit-shortcut-sheet-full-height={fullHeight ? `${fullHeight}px` : undefined}
    >
      {#if shown.length === 0}
        <EmptyState title={emptyTitle} role="status" />
      {:else}
        <div
          class="kit-shortcut-sheet__columns"
          class:kit-shortcut-sheet__columns--single={shown.length === 1}
          bind:clientHeight={listHeight}
        >
          {#each shown as group}
            <section class="kit-shortcut-sheet__group" aria-label={group.title}>
              <h3 class="kit-shortcut-sheet__heading">{group.title}</h3>
              {#each group.items as item}
                <div class="kit-shortcut-sheet__row">
                  <span class="kit-shortcut-sheet__label">{item.label}</span>
                  <span class="kit-shortcut-sheet__keys">
                    <KbdBadge keys={item.keys} />
                    {#if item.alternate}
                      <span aria-hidden="true">/</span>
                      <KbdBadge keys={item.alternate} />
                    {/if}
                  </span>
                </div>
              {/each}
            </section>
          {/each}
        </div>
      {/if}
    </div>
  </div>
</Modal>

<style>
  .kit-shortcut-sheet {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }

  .kit-shortcut-sheet :global(.kit-kbd-badge) {
    display: inline-flex;
  }

  /* Holds the dialog at its unfiltered height, up to what fits under the
     * modal's own height cap: the viewport less its margin, header, padding,
     * and search box. Past that the dialog is full height already. */
  .kit-shortcut-sheet__results {
    min-height: min(var(--kit-shortcut-sheet-full-height, 0px), calc(100svh - 180px));
  }

  .kit-shortcut-sheet__columns {
    columns: 2;
    column-gap: var(--space-8);
  }

  .kit-shortcut-sheet__group {
    break-inside: avoid;
    margin-bottom: var(--space-6);
  }

  .kit-shortcut-sheet__heading {
    margin: 0 0 var(--space-3);
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-semibold, 600);
    color: var(--text-secondary);
  }

  .kit-shortcut-sheet__row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-6);
    min-height: 30px;
    font-size: var(--font-size-sm);
    color: var(--text-primary);
  }

  .kit-shortcut-sheet__label {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .kit-shortcut-sheet__keys {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    flex-shrink: 0;
    color: var(--text-secondary);
  }

  .kit-shortcut-sheet__columns--single {
    columns: 1;
  }

  @media (max-width: 640px) {
    .kit-shortcut-sheet__columns {
      columns: 1;
    }
  }
</style>

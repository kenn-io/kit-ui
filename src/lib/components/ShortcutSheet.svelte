<script module lang="ts">
  import type { ShortcutGroup, ShortcutItem } from "./shortcut-sheet.js";

  export type { ShortcutGroup, ShortcutItem };
</script>

<script lang="ts">
  import { MediaQuery } from "svelte/reactivity";
  import { MEDIA } from "../breakpoints.js";
  import { appShortcuts } from "../utils/shortcuts.js";
  import { filterShortcutGroups } from "./shortcut-sheet.js";
  import EmptyState from "./EmptyState.svelte";
  import KbdBadge from "./KbdBadge.svelte";
  import Modal from "./Modal.svelte";
  import ScrollBox from "./ScrollBox.svelte";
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
    /** Spoken between alternative shortcuts. */
    alternateLabel?: string;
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
    alternateLabel = "or",
    emptyTitle = "No shortcuts match",
  }: Props = $props();

  const uid = $props.id();
  let query = $state("");
  let viewport = $state<HTMLDivElement>();
  const shown = $derived(filterShortcutGroups(groups, query));
  // On touch devices the on-screen keyboard would cover the shortcuts.
  const touch = new MediaQuery(MEDIA.touch);

  // Suspend page-level shortcuts while the sheet is up.
  $effect(() => appShortcuts.pushScope(`kit-shortcut-sheet-${uid}`));
</script>

<!-- Extends Modal with a search box and a two-column list. KbdBadge hides on
     touch pointers, but the keys are the sheet's content, so they stay
     visible. -->
<div class="kit-shortcut-sheet-layer">
  <Modal
    {title}
    {onclose}
    {closeLabel}
    width="720px"
    maxWidth="min(720px, calc(100vw - 32px))"
    maxHeight="calc(88svh - 32px)"
  >
    <div class="kit-shortcut-sheet">
      <SearchInput
        bind:value={
          () => query,
          (next) => {
            query = next;
            // The best matches are at the top of the narrowed list.
            if (viewport) viewport.scrollTop = 0;
          }
        }
        block
        autofocus={!touch.current}
        placeholder={searchPlaceholder}
        ariaLabel={searchLabel}
        {clearLabel}
      />
      <!-- Only the list scrolls, so the search box stays on screen. -->
      <ScrollBox bind:viewport label={title} class="kit-shortcut-sheet__list">
        {#if shown.length === 0}
          <EmptyState title={emptyTitle} role="status" />
        {:else}
          <div class="kit-shortcut-sheet__columns">
            {#each shown as group}
              <section class="kit-shortcut-sheet__group" aria-label={group.title}>
                <h3 class="kit-shortcut-sheet__heading">{group.title}</h3>
                {#each group.items as item}
                  <div class="kit-shortcut-sheet__row">
                    <span>{item.label}</span>
                    <span class="kit-shortcut-sheet__keys">
                      <KbdBadge keys={item.keys} />
                      {#if item.alternate}
                        <span aria-hidden="true">/</span>
                        <span class="kit-sr-only">{alternateLabel}</span>
                        <KbdBadge keys={item.alternate} />
                      {/if}
                    </span>
                  </div>
                {/each}
              </section>
            {/each}
          </div>
        {/if}
      </ScrollBox>
    </div>
  </Modal>
</div>

<style>
  .kit-shortcut-sheet-layer {
    display: contents;
  }

  /* Anchored to the top, so the search box stays put as the list narrows. */
  .kit-shortcut-sheet-layer :global(.kit-modal-overlay) {
    align-items: flex-start;
    padding-top: 12svh;
  }

  /* The list scrolls instead of the dialog body. */
  .kit-shortcut-sheet-layer :global(.kit-modal-body) {
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .kit-shortcut-sheet {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
    min-height: 0;
  }

  /* The search box keeps its height; the list gives up the room. */
  .kit-shortcut-sheet > :global(:first-child) {
    flex-shrink: 0;
  }

  /* Full dialog width, so the scrollbar clears the keys. */
  .kit-shortcut-sheet :global(.kit-shortcut-sheet__list) {
    display: flex;
    flex-direction: column;
    margin-inline: calc(-1 * var(--card-pad-inline));
  }

  .kit-shortcut-sheet :global(.kit-scrollbox__content) {
    padding-inline: var(--card-pad-inline);
  }

  .kit-shortcut-sheet :global(.kit-scrollbox__viewport:focus-visible) {
    outline-offset: -2px;
  }

  .kit-shortcut-sheet :global(.kit-kbd-badge) {
    display: inline-flex;
  }

  .kit-shortcut-sheet__columns {
    columns: 2;
    column-gap: var(--space-8);
  }

  .kit-shortcut-sheet__group {
    break-inside: avoid;
    margin-bottom: var(--space-6);
  }

  .kit-shortcut-sheet__group:last-child {
    margin-bottom: 0;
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

  .kit-shortcut-sheet__keys {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    flex-shrink: 0;
    color: var(--text-secondary);
  }

  @media (max-width: 640px) {
    .kit-shortcut-sheet__columns {
      columns: 1;
    }
  }
</style>

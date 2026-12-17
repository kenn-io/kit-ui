<script lang="ts" generics="T">
  import MinusIcon from "@lucide/svelte/icons/minus";
  import PlusIcon from "@lucide/svelte/icons/plus";
  import { tick, type Snippet } from "svelte";
  import Action from "./Action.svelte";

  interface Props {
    /** Items rendered as editable rows. */
    items: readonly T[];
    /** Singular noun used in accessible labels (e.g. "argument", "header"). */
    itemLabel: string;
    /** Visible label for the add button. Defaults to `Add ${itemLabel}`. */
    addLabel?: string;
    /** Accessible name for each row's remove button. */
    removeLabel?: (item: T, index: number) => string;
    /** Optional key extractor for keyed rendering. Defaults to row index. */
    key?: (item: T, index: number) => string | number;
    disabled?: boolean;
    onAdd: () => void;
    onRemove: (index: number) => void;
    /** Renders the editable controls for a single row. */
    row: Snippet<[T, number]>;
    class?: string;
  }

  let {
    items,
    itemLabel,
    addLabel = undefined,
    removeLabel = undefined,
    key = undefined,
    disabled = false,
    onAdd,
    onRemove,
    row,
    class: className = "",
  }: Props = $props();

  let rootEl = $state<HTMLDivElement>();

  const resolvedAddLabel = $derived(addLabel ?? `Add ${itemLabel}`);

  const FOCUSABLE =
    'input:not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function rowRemoveLabel(item: T, index: number): string {
    return removeLabel ? removeLabel(item, index) : `Remove ${itemLabel} ${index + 1}`;
  }

  async function handleRemove(index: number) {
    onRemove(index);
    await tick();
    if (!rootEl) return;
    const rows = rootEl.querySelectorAll<HTMLLIElement>(".kit-list-editor__row");
    if (rows.length > 0) {
      const targetIndex = Math.max(0, Math.min(index - 1, rows.length - 1));
      const targetRow = rows[targetIndex];
      const focusable =
        targetRow?.querySelector<HTMLElement>(`.kit-list-editor__content ${FOCUSABLE}`) ??
        targetRow?.querySelector<HTMLElement>(FOCUSABLE);
      focusable?.focus();
      return;
    }
    const addButton = rootEl.querySelector<HTMLButtonElement>(".kit-list-editor__add button");
    addButton?.focus();
  }

  async function handleAdd() {
    const previousCount = items.length;
    onAdd();
    await tick();
    if (!rootEl) return;
    const rows = rootEl.querySelectorAll<HTMLLIElement>(".kit-list-editor__row");
    if (rows.length > previousCount) {
      const addedRow = rows[rows.length - 1];
      const focusable = addedRow?.querySelector<HTMLElement>(
        `.kit-list-editor__content ${FOCUSABLE}`,
      );
      focusable?.focus();
    }
  }
</script>

<div class={["kit-list-editor", className]} bind:this={rootEl}>
  {#if items.length > 0}
    <ul class="kit-list-editor__rows">
      {#each items as item, index (key ? key(item, index) : index)}
        <li class="kit-list-editor__row">
          <div class="kit-list-editor__content">
            {@render row(item, index)}
          </div>
          <Action
            presentation="symbol"
            icon={MinusIcon}
            label={rowRemoveLabel(item, index)}
            surface="outline"
            size="sm"
            tone="danger"
            {disabled}
            onclick={() => void handleRemove(index)}
          />
        </li>
      {/each}
    </ul>
  {/if}
  <div class="kit-list-editor__add">
    <Action
      presentation="text"
      icon={PlusIcon}
      label={resolvedAddLabel}
      surface="outline"
      size="sm"
      {disabled}
      onclick={() => void handleAdd()}
    />
  </div>
</div>

<style>
  .kit-list-editor {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--field-gap, var(--space-2));
    width: 100%;
    min-width: 0;
  }

  .kit-list-editor__rows {
    display: flex;
    flex-direction: column;
    gap: var(--field-gap, var(--space-2));
    width: 100%;
    min-width: 0;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .kit-list-editor__row {
    display: flex;
    align-items: center;
    gap: var(--field-gap, var(--space-2));
    width: 100%;
    min-width: 0;
  }

  .kit-list-editor__content {
    display: flex;
    align-items: center;
    gap: var(--field-gap, var(--space-2));
    flex: 1 1 auto;
    min-width: 0;
  }

  .kit-list-editor__content > :global(*) {
    flex: 1 1 auto;
    min-width: 0;
  }

  .kit-list-editor__add {
    display: inline-flex;
    min-width: 0;
  }
</style>

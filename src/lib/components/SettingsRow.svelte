<script lang="ts">
  import type { Snippet } from "svelte";

  interface Props {
    /** Setting label shown in the leading column. */
    label: string;
    /** Target control id. When set, renders a semantic `<label for={forId}>`. */
    forId?: string;
    /** Optional factual constraint or format hint (omit if the label is self-evident). */
    hint?: string;
    /** Optional id placed on the hint element so a control can reference it via aria-describedby. */
    hintId?: string;
    /** Vertical alignment between the label column and the control. */
    align?: "center" | "start";
    /** Setting control (Toggle, SelectDropdown, TextInput, ListEditor, etc.). */
    control: Snippet;
    class?: string;
  }

  let {
    label,
    forId = undefined,
    hint = undefined,
    hintId = undefined,
    align = "center",
    control,
    class: className = "",
  }: Props = $props();
</script>

<div class={["kit-settings-row", align === "start" && "kit-settings-row--start", className]}>
  <div class="kit-settings-row__meta">
    {#if forId}
      <label class="kit-settings-row__label" for={forId}>{label}</label>
    {:else}
      <span class="kit-settings-row__label">{label}</span>
    {/if}
    {#if hint}
      <p class="kit-settings-row__hint" id={hintId}>{hint}</p>
    {/if}
  </div>
  <div class="kit-settings-row__control">
    {@render control()}
  </div>
</div>

<style>
  .kit-settings-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
    width: 100%;
    min-width: 0;
  }

  .kit-settings-row--start {
    align-items: flex-start;
  }

  .kit-settings-row__meta {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    flex: 1 1 auto;
    min-width: 0;
  }

  .kit-settings-row__label {
    color: var(--text-primary);
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-medium, 500);
    line-height: 1.4;
  }

  .kit-settings-row__hint {
    margin: 0;
    color: var(--text-muted);
    font-size: var(--font-size-xs);
    line-height: 1.45;
  }

  .kit-settings-row__control {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    flex: 0 1 auto;
    min-width: 0;
  }

  @media (max-width: 640px) {
    .kit-settings-row {
      flex-direction: column;
      align-items: stretch;
      gap: var(--space-2);
    }

    .kit-settings-row__control {
      justify-content: flex-start;
      width: 100%;
    }
  }
</style>

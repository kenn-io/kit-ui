<script lang="ts">
  import type { Snippet } from "svelte";

  interface Props {
    /** Heading text. Use either `title` or `children`. */
    title?: string;
    /** Semantic heading level; visual styling stays consistent across levels. */
    level?: 2 | 3;
    /** Optional tabular item count displayed beside the title. */
    count?: number;
    id?: string;
    /** Trailing controls aligned with the heading, such as an Add button. */
    actions?: Snippet;
    children?: Snippet;
    class?: string;
  }

  let {
    title = undefined,
    level = 2,
    count = undefined,
    id = undefined,
    actions = undefined,
    children = undefined,
    class: className = "",
  }: Props = $props();
</script>

<div class={["kit-section-heading", className]}>
  <div class="kit-section-heading__lead">
    <svelte:element this={`h${level}`} class="kit-section-heading__title" {id}>
      {#if children}
        {@render children()}
      {:else}
        {title}
      {/if}
    </svelte:element>
    {#if count !== undefined}
      <span class="kit-section-heading__count">{count}</span>
    {/if}
  </div>
  {#if actions}
    <div class="kit-section-heading__actions">
      {@render actions()}
    </div>
  {/if}
</div>

<style>
  .kit-section-heading {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3) var(--space-4);
    min-width: 0;
    min-height: var(--control-height, 1.75rem);
    width: 100%;
  }

  .kit-section-heading__lead {
    display: inline-flex;
    align-items: baseline;
    gap: var(--space-2);
    min-width: 0;
  }

  .kit-section-heading__title {
    min-width: 0;
    margin: 0;
    color: var(--text-primary);
    font-family: var(--font-display, inherit);
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-semibold, 600);
    line-height: 1.5;
    letter-spacing: normal;
    text-transform: none;
    overflow-wrap: anywhere;
  }

  .kit-section-heading__count {
    color: var(--text-muted);
    font-size: var(--font-size-xs);
    font-variant-numeric: tabular-nums;
  }

  .kit-section-heading__actions {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--row-gap, var(--space-2));
    min-width: 0;
  }
</style>

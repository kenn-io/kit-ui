<script module lang="ts">
  import type { ActionBarAlign } from "./action.js";

  export type { ActionBarAlign };
</script>

<script lang="ts">
  import type { Snippet } from "svelte";
  import { resolveLayoutGap, type LayoutGap } from "./layout.js";

  interface Props {
    /** Horizontal distribution of action groups. */
    align?: ActionBarAlign;
    /** Gap between actions, from kit-ui's LayoutGap tokens. */
    gap?: LayoutGap;
    /** Optional status feedback shown alongside the actions. */
    status?: Snippet;
    /** Secondary controls (Cancel, Reset, etc.). */
    secondary?: Snippet;
    /** Primary controls (Save, Create, etc.). */
    primary?: Snippet;
    class?: string;
  }

  let {
    align = "end",
    gap = "row",
    status = undefined,
    secondary = undefined,
    primary = undefined,
    class: className = "",
  }: Props = $props();

  const resolvedGap = $derived(resolveLayoutGap(gap));
</script>

<div
  class={["kit-action-bar", `kit-action-bar--${align}`, className]}
  style:--kit-action-bar-gap={resolvedGap}
>
  {#if align === "start"}
    {#if secondary || primary}
      <div class="kit-action-bar__group">
        {#if secondary}
          <div class="kit-action-bar__slot">{@render secondary()}</div>
        {/if}
        {#if primary}
          <div class="kit-action-bar__slot">{@render primary()}</div>
        {/if}
      </div>
    {/if}
    {#if status}
      <div class="kit-action-bar__status">{@render status()}</div>
    {/if}
  {:else if align === "between" && !status}
    {#if secondary}
      <div class="kit-action-bar__slot">{@render secondary()}</div>
    {/if}
    {#if primary}
      <div class="kit-action-bar__slot kit-action-bar__slot--end">{@render primary()}</div>
    {/if}
  {:else}
    {#if status}
      <div class="kit-action-bar__status">{@render status()}</div>
    {/if}
    {#if secondary || primary}
      <div class="kit-action-bar__group kit-action-bar__group--end">
        {#if secondary}
          <div class="kit-action-bar__slot">{@render secondary()}</div>
        {/if}
        {#if primary}
          <div class="kit-action-bar__slot">{@render primary()}</div>
        {/if}
      </div>
    {/if}
  {/if}
</div>

<style>
  .kit-action-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--kit-action-bar-gap, var(--row-gap));
    min-width: 0;
    width: 100%;
  }

  .kit-action-bar--end {
    justify-content: flex-end;
  }

  .kit-action-bar--start {
    justify-content: flex-start;
  }

  .kit-action-bar--between {
    justify-content: space-between;
  }

  .kit-action-bar__status {
    min-width: 0;
    color: var(--text-muted);
    font-size: var(--font-size-xs);
  }

  .kit-action-bar--end > .kit-action-bar__status {
    margin-right: auto;
  }

  .kit-action-bar--start > .kit-action-bar__status {
    margin-left: auto;
  }

  .kit-action-bar__group {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--kit-action-bar-gap, var(--row-gap));
    min-width: 0;
  }

  .kit-action-bar__slot {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--kit-action-bar-gap, var(--row-gap));
    min-width: 0;
  }

  .kit-action-bar__slot--end,
  .kit-action-bar__group--end {
    margin-left: auto;
  }

  .kit-action-bar--between > .kit-action-bar__slot--end,
  .kit-action-bar--between > .kit-action-bar__group--end {
    margin-left: 0;
  }
</style>

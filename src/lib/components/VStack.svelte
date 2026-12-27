<script module lang="ts">
  import type { LayoutGap, StackAlign, StackTag } from "./layout.js";

  export type { LayoutGap, StackAlign, StackTag };
</script>

<script lang="ts">
  import type { Snippet } from "svelte";
  import { resolveFlexAlign, resolveLayoutGap } from "./layout.js";

  interface Props {
    /** Spacing between stacked children, from kit-ui's semantic or --space-* tokens. */
    gap?: LayoutGap;
    /** Optional inner padding, from kit-ui's semantic or --space-* tokens. */
    padding?: LayoutGap;
    /** Cross-axis alignment of children. */
    align?: StackAlign;
    /** Draw 1px --border-muted dividers between adjacent children. */
    dividers?: boolean;
    /** Semantic HTML wrapper element. */
    as?: StackTag;
    ariaLabel?: string;
    role?: string;
    class?: string;
    children: Snippet;
  }

  let {
    gap = "row",
    padding = undefined,
    align = "stretch",
    dividers = false,
    as = "div",
    ariaLabel = undefined,
    role = undefined,
    class: className = "",
    children,
  }: Props = $props();

  const resolvedGap = $derived(resolveLayoutGap(gap));
  const resolvedPadding = $derived(padding === undefined ? undefined : resolveLayoutGap(padding));
  const resolvedAlign = $derived(resolveFlexAlign(align));
</script>

<svelte:element
  this={as}
  class={[
    "kit-vstack",
    dividers && "kit-vstack--dividers",
    (as === "ul" || as === "ol") && "kit-vstack--list",
    padding !== undefined && "kit-vstack--padded",
    className,
  ]}
  aria-label={ariaLabel}
  {role}
  style:--kit-stack-gap={resolvedGap}
  style:--kit-stack-padding={resolvedPadding}
  style:--kit-stack-align={resolvedAlign}
>
  {@render children()}
</svelte:element>

<style>
  .kit-vstack {
    display: flex;
    flex-direction: column;
    align-items: var(--kit-stack-align, stretch);
    gap: var(--kit-stack-gap, var(--row-gap));
    box-sizing: border-box;
    width: 100%;
    min-width: 0;
  }

  .kit-vstack--list {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .kit-vstack--padded {
    padding: var(--kit-stack-padding);
  }

  .kit-vstack > :global(*) {
    min-width: 0;
  }

  .kit-vstack--dividers > :global(*) + :global(*) {
    border-top: 1px solid var(--edge-divider, var(--border-muted));
    padding-top: var(--kit-stack-gap, var(--row-gap));
  }
</style>

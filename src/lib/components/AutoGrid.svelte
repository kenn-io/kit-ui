<script module lang="ts">
  import type { GridMinWidth, LayoutGap, StackTag } from "./layout.js";

  export type { GridMinWidth, LayoutGap, StackTag };
</script>

<script lang="ts">
  import type { Snippet } from "svelte";
  import { resolveGridMinWidth, resolveLayoutGap } from "./layout.js";

  interface Props {
    /** Minimum column track width before wrapping to fewer columns (sm=12rem, md=16rem, lg=22rem). */
    minWidth?: GridMinWidth;
    /** Spacing between grid cells, from kit-ui's semantic or --space-* tokens. */
    gap?: LayoutGap;
    /** Semantic HTML wrapper element. */
    as?: StackTag;
    ariaLabel?: string;
    role?: string;
    class?: string;
    children: Snippet;
  }

  let {
    minWidth = "md",
    gap = "section",
    as = "div",
    ariaLabel = undefined,
    role = undefined,
    class: className = "",
    children,
  }: Props = $props();

  const resolvedMin = $derived(resolveGridMinWidth(minWidth));
  const resolvedGap = $derived(resolveLayoutGap(gap));
</script>

<svelte:element
  this={as}
  class={["kit-auto-grid", (as === "ul" || as === "ol") && "kit-auto-grid--list", className]}
  aria-label={ariaLabel}
  {role}
  style:--kit-grid-min={resolvedMin}
  style:--kit-grid-gap={resolvedGap}
>
  {@render children()}
</svelte:element>

<style>
  .kit-auto-grid {
    display: grid;
    gap: var(--kit-grid-gap, var(--section-gap));
    grid-template-columns: repeat(auto-fit, minmax(min(var(--kit-grid-min, 16rem), 100%), 1fr));
    width: 100%;
    min-width: 0;
  }

  .kit-auto-grid--list {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .kit-auto-grid > :global(*) {
    min-width: 0;
  }
</style>

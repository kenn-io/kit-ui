<script module lang="ts">
  import type { InlineAlign, InlineJustify, LayoutGap, StackTag } from "./layout.js";

  export type { InlineAlign, InlineJustify, LayoutGap, StackTag };
</script>

<script lang="ts">
  import type { Snippet } from "svelte";
  import { resolveFlexAlign, resolveFlexJustify, resolveLayoutGap } from "./layout.js";

  interface Props {
    /** Spacing between inline children, from kit-ui's semantic or --space-* tokens. */
    gap?: LayoutGap;
    /** Cross-axis alignment of children. */
    align?: InlineAlign;
    /** Main-axis distribution of children. */
    justify?: InlineJustify;
    /** Wraps onto multiple lines by default so narrow containers never overflow. */
    wrap?: boolean;
    /** Semantic HTML wrapper element. */
    as?: StackTag;
    ariaLabel?: string;
    role?: string;
    class?: string;
    children: Snippet;
  }

  let {
    gap = "row",
    align = "center",
    justify = "start",
    wrap = true,
    as = "div",
    ariaLabel = undefined,
    role = undefined,
    class: className = "",
    children,
  }: Props = $props();

  const resolvedGap = $derived(resolveLayoutGap(gap));
  const resolvedAlign = $derived(resolveFlexAlign(align));
  const resolvedJustify = $derived(resolveFlexJustify(justify));
</script>

<svelte:element
  this={as}
  class={[
    "kit-hstack",
    !wrap && "kit-hstack--nowrap",
    (as === "ul" || as === "ol") && "kit-hstack--list",
    className,
  ]}
  aria-label={ariaLabel}
  {role}
  style:--kit-stack-gap={resolvedGap}
  style:--kit-stack-align={resolvedAlign}
  style:--kit-stack-justify={resolvedJustify}
>
  {@render children()}
</svelte:element>

<style>
  .kit-hstack {
    display: flex;
    flex-direction: row;
    flex-wrap: wrap;
    align-items: var(--kit-stack-align, center);
    justify-content: var(--kit-stack-justify, flex-start);
    gap: var(--kit-stack-gap, var(--row-gap));
    min-width: 0;
  }

  .kit-hstack--nowrap {
    flex-wrap: nowrap;
  }

  .kit-hstack--list {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .kit-hstack > :global(*) {
    min-width: 0;
  }
</style>

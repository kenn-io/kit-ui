<script module lang="ts">
  import type { InlineAlign, LayoutGap, StackTag } from "./layout.js";

  export type { InlineAlign, LayoutGap, StackTag };
</script>

<script lang="ts">
  import type { Snippet } from "svelte";
  import { resolveFlexAlign, resolveLayoutGap } from "./layout.js";

  interface Props {
    /** Spacing between the leading and trailing regions. */
    gap?: LayoutGap;
    /** Cross-axis alignment of the two ends. */
    align?: InlineAlign;
    /** Wraps cleanly onto a second line on narrow viewports by default. */
    wrap?: boolean;
    /** Semantic HTML wrapper element. */
    as?: StackTag;
    ariaLabel?: string;
    role?: string;
    class?: string;
    /** Leading content (shrinks cleanly on narrow widths). */
    start: Snippet;
    /** Trailing content (controls, actions, metadata). */
    end: Snippet;
  }

  let {
    gap = "row",
    align = "center",
    wrap = true,
    as = "div",
    ariaLabel = undefined,
    role = undefined,
    class: className = "",
    start,
    end,
  }: Props = $props();

  const resolvedGap = $derived(resolveLayoutGap(gap));
  const resolvedAlign = $derived(resolveFlexAlign(align));
</script>

<svelte:element
  this={as}
  class={["kit-spread", !wrap && "kit-spread--nowrap", className]}
  aria-label={ariaLabel}
  {role}
  style:--kit-spread-gap={resolvedGap}
  style:--kit-spread-align={resolvedAlign}
>
  <div class="kit-spread__start">{@render start()}</div>
  <div class="kit-spread__end">{@render end()}</div>
</svelte:element>

<style>
  .kit-spread {
    display: flex;
    flex-direction: row;
    flex-wrap: wrap;
    align-items: var(--kit-spread-align, center);
    justify-content: space-between;
    gap: var(--kit-spread-gap, var(--row-gap));
    width: 100%;
    min-width: 0;
  }

  .kit-spread--nowrap {
    flex-wrap: nowrap;
  }

  .kit-spread__start {
    flex: 0 1 auto;
    min-width: 0;
  }

  .kit-spread__end {
    flex: 0 0 auto;
    min-width: 0;
  }
</style>

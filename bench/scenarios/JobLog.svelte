<!-- The roborev log viewer in Forge: every line is a direct child of the box
     that scrolls, and the view follows the newest line. -->
<script lang="ts">
  import { overlayScrollbars } from "@kenn-io/kit-ui";
  import { words } from "../data.js";

  let { rows = 5000 }: { rows?: number } = $props();

  let lines = $state.raw<string[]>([]);
  $effect.pre(() => {
    lines = Array.from({ length: rows }, (_, i) => words(8, i));
  });
  let container: HTMLElement;

  export function append(i: number): void {
    lines = [...lines, words(8, i)];
    requestAnimationFrame(() => (container.scrollTop = container.scrollHeight));
  }
</script>

<div
  class="log"
  data-test="scroller"
  bind:this={container}
  {@attach overlayScrollbars({ axis: "y" })}
>
  {#each lines as line, i (i)}
    <div class="line"><span>{line}</span></div>
  {/each}
</div>

<style>
  .log {
    height: 100%;
    overflow-y: auto;
    font-family: var(--font-mono);
  }

  .line {
    padding: 0 var(--space-4);
  }
</style>

<script lang="ts">
  import { onMount } from "svelte";
  import { whileVisible } from "../../lib/index.js";
  import DemoSection from "../DemoSection.svelte";

  let starts = $state(0);
  let stops = $state(0);

  onMount(() =>
    whileVisible(() => {
      starts += 1;
      return () => (stops += 1);
    }),
  );
</script>

<DemoSection
  title="Work while visible"
  description="Switch to another browser tab and back to see how often work starts and stops."
  code={`$effect(() => {
  // Track URL changes here.
  const url = eventsUrl;
  return whileVisible(() => {
    const source =
      new EventSource(url);
    source.onopen = () => reload();
    source.onmessage = handle;
    return () => source.close();
  });
});`}
>
  <dl class="while-visible-demo">
    <dt>Starts</dt>
    <dd>{starts}</dd>
    <dt>Stops</dt>
    <dd>{stops}</dd>
  </dl>
</DemoSection>

<style>
  .while-visible-demo {
    display: grid;
    grid-template-columns: auto auto;
    gap: var(--space-3) var(--space-6);
    font-size: var(--font-size-sm);
  }

  .while-visible-demo dt {
    color: var(--text-secondary);
  }

  .while-visible-demo dd {
    font-variant-numeric: tabular-nums;
    font-weight: 600;
    text-align: right;
  }
</style>

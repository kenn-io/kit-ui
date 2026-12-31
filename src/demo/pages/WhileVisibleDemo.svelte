<script lang="ts">
  import { onMount } from "svelte";
  import { whileVisible } from "../../lib/index.js";
  import DemoSection from "../DemoSection.svelte";

  let opened = $state(0);
  let closed = $state(0);

  onMount(() =>
    whileVisible(() => {
      opened += 1;
      return () => (closed += 1);
    }),
  );
</script>

<DemoSection
  title="Work while visible"
  description="Keeps a live-update connection open only while the page is visible. Switch to another browser tab and back to raise both counts by one. This demo counts without connecting."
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
  <dl class="while-visible-demo" data-testid="while-visible-demo">
    <dt>Connections opened</dt>
    <dd data-testid="while-visible-opened">{opened}</dd>
    <dt>Connections closed</dt>
    <dd data-testid="while-visible-closed">{closed}</dd>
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

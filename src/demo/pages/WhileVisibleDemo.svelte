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
  <p>Starts: {starts}</p>
  <p>Stops: {stops}</p>
</DemoSection>

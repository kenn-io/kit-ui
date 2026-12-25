<script lang="ts">
  import { foldText, SearchInput } from "../../lib/index.js";
  import DemoSection from "../DemoSection.svelte";

  const people = ["Müller", "Muñoz", "Straße", "Søren", "ОТЧЁТ", "Zoë"];

  let query = $state("muller");

  const visible = $derived.by(() => {
    const q = foldText(query.trim());
    return people.filter((name) => foldText(name).includes(q));
  });
</script>

<DemoSection
  title="Text matching"
  description="foldText prepares text for a search that ignores case and accents. Fold both the query and the text it searches."
  code={`const q = foldText(query.trim());
const visible = people.filter((name) => foldText(name).includes(q));`}
>
  <div class="text-matching-demo">
    <SearchInput bind:value={query} ariaLabel="Search names" placeholder="Search names" />
    <ul data-testid="text-matching-results">
      {#each visible as name (name)}
        <li>{name}</li>
      {:else}
        <li>No matches</li>
      {/each}
    </ul>
  </div>
</DemoSection>

<style>
  .text-matching-demo {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-4);
  }
</style>

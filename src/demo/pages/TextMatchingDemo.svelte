<script lang="ts">
  import { foldText, highlightSegments, SearchInput } from "../../lib/index.js";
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
  description="foldText prepares text for a search that ignores case and accents. Fold both the query and the text it searches. highlightSegments splits the original text so you can mark the first match. findMatches gives the position of every match."
  code={`const q = foldText(query.trim());
const visible = people.filter((name) => foldText(name).includes(q));

{#each highlightSegments(name, query.trim()) as seg}
  {#if seg.match}<mark>{seg.text}</mark>{:else}{seg.text}{/if}
{/each}`}
>
  <SearchInput bind:value={query} ariaLabel="Search names" placeholder="Search names" />
  <span>
    {#each visible as name, i (name)}
      {i > 0 ? ", " : ""}{#each highlightSegments(name, query.trim()) as seg, j (j)}
        {#if seg.match}<mark>{seg.text}</mark>{:else}{seg.text}{/if}
      {/each}
    {:else}
      No matches
    {/each}
  </span>
</DemoSection>

<style>
  mark {
    font-weight: var(--font-weight-semibold, 600);
    background: none;
    color: inherit;
  }
</style>

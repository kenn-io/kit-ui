<script lang="ts">
  import { foldText, highlightSegments, matchesWords, SearchInput } from "../../lib/index.js";
  import DemoSection from "../DemoSection.svelte";

  const people = ["Müller", "Muñoz", "Straße", "Søren", "ОТЧЁТ", "Zoë"];

  let query = $state("muller");
  let words = $state("muller zurich");
  const matches = $derived(matchesWords(words));
  const contacts = [
    { name: "Jürgen Müller", city: "Zürich" },
    { name: "Eva Müller", city: "Berlin" },
    { name: "Zoë Martin", city: "Zürich" },
  ];

  const visible = $derived.by(() => {
    const q = foldText(query.trim());
    return people.filter((name) => foldText(name).includes(q));
  });
</script>

<DemoSection
  title="Text matching"
  description="foldText prepares text for a search that ignores case and accents. Fold both the query and the text it searches. highlightSegments splits the original text so you can mark the first match."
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

<DemoSection
  title="Search across fields"
  description="Each word can appear in the name or the city, in any order."
  code={`const matches = matchesWords(query);
const visible = contacts.filter(({ name, city }) => matches([name, city]));`}
>
  <SearchInput bind:value={words} ariaLabel="Search contacts" placeholder="Search contacts" />
  {#each contacts.filter(({ name, city }) => matches([name, city])) as contact (contact.name)}
    <span>{contact.name}, {contact.city}</span>
  {:else}
    No matches
  {/each}
</DemoSection>

<style>
  mark {
    font-weight: var(--font-weight-semibold, 600);
    background: none;
    color: inherit;
  }
</style>

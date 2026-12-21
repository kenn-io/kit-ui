<!-- Long pickers: a multi-select Typeahead, a single one, and a command
     palette. -->
<script lang="ts">
  import { CommandPalette, Typeahead } from "@kenn-io/kit-ui";
  import { words } from "../data.js";

  type Kind = "multi" | "single" | "palette";
  let { kind = "multi", remote = false }: { kind?: Kind; remote?: boolean } = $props();

  const label = (i: number) => `${words(4, i)} ${i}`;
  const SECTIONS = ["Sessions", "View", "Navigate", "Share", "Settings"];
  const RECENT = ["command-3", "command-141", "command-592", "command-653"];

  const options = $derived(
    Array.from({ length: kind === "multi" ? 5000 : 2000 }, (_, i) => ({
      name: `option-${i}`,
      label: label(i),
    })),
  );
  const commands = Array.from({ length: 1000 }, (_, i) => ({
    id: `command-${i}`,
    label: label(i),
    section: SECTIONS[i % SECTIONS.length]!,
  }));

  let value = $state("option-7");
  // Every fifth option, so 1,000 of the 5,000.
  let values = $state(Array.from({ length: 1000 }, (_, i) => `option-${i * 5}`));
  let query = $state("");
  // A remote source sends the picker only the options that match.
  const listed = $derived(remote ? options.filter((o) => o.label.includes(query)) : options);

  function toggle(name: string): void {
    const at = values.indexOf(name);
    if (at === -1) values.push(name);
    else values.splice(at, 1);
  }
</script>

{#if kind === "palette"}
  <CommandPalette open {commands} recentIds={RECENT} onrun={() => {}} />
{:else if kind === "multi"}
  <Typeahead
    multiple
    options={listed}
    {values}
    {remote}
    onquery={(next) => (query = next)}
    onselect={toggle}
    fallbackLabel="Labels"
    placeholder="Filter labels"
  />
{:else}
  <Typeahead
    {options}
    {value}
    onselect={(name) => {
      value = name;
    }}
    fallbackLabel="Repository"
    placeholder="Filter repositories"
  />
{/if}

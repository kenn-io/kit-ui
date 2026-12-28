<script lang="ts">
  import SearchInput from "../../../src/lib/components/SearchInput.svelte";

  let query = $state("a");
  let reported = $state("");
</script>

<form>
  <SearchInput bind:value={query} oninput={(next) => (reported = next)} />
  <button type="button" onclick={() => (query = "")}>Clear query</button>
  <output>{query}:{reported}</output>
</form>

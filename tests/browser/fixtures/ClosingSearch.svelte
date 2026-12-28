<script lang="ts">
  import SearchInput from "../../../src/lib/components/SearchInput.svelte";

  let query = $state("");
  let open = $state(true);
  let accepted = $state<string>();

  export function close() {
    query = "";
    open = false;
  }
</script>

{#if open}
  <SearchInput bind:value={query} onaccept={(text) => (accepted = text)} />
{/if}
<output>{accepted}</output>

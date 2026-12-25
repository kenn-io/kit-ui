<script lang="ts">
  import Modal from "../../../src/lib/components/Modal.svelte";
  import SearchInput from "../../../src/lib/components/SearchInput.svelte";

  // A dialog opened by a shortcut from a search field that has text.
  let query = $state("");
  let open = $state(false);
</script>

<SearchInput
  bind:value={query}
  ariaLabel="Search issues"
  onkeydown={(event) => {
    if (event.key === "F2") open = true;
  }}
/>
{#if open}
  <Modal title="Saved searches" onclose={() => (open = false)}>None yet.</Modal>
{/if}

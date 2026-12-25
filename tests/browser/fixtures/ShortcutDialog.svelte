<script lang="ts">
  import Modal from "../../../src/lib/components/Modal.svelte";

  // A dialog that F2 opens over whatever has focus.
  let open = $state(false);
</script>

<svelte:window
  onkeydowncapture={(event) => {
    if (event.key === "F2") open = true;
  }}
/>
{#if open}
  <Modal title="Shortcut dialog" onclose={() => (open = false)}>None yet.</Modal>
{/if}

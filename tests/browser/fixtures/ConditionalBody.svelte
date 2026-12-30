<script lang="ts">
  import Button from "../../../src/lib/components/Button.svelte";
  import Modal from "../../../src/lib/components/Modal.svelte";

  // A confirmation whose body has nothing but conditions.
  let error = $state("");
  let warning = $state(false);
</script>

<Modal title="Delete session">
  {#if warning}
    <p>This session is running.</p>
  {/if}
  {error}
  {#if warning}
    <p>Stop it first.</p>
  {/if}
  {#snippet footer()}
    <Button label="Warn" onclick={() => (warning = !warning)} />
    <Button label="Fail" onclick={() => (error = error ? "" : "Could not delete it.")} />
  {/snippet}
</Modal>

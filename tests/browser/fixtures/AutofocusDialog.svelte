<script lang="ts">
  import Button from "../../../src/lib/components/Button.svelte";
  import Modal from "../../../src/lib/components/Modal.svelte";
  import TextInput from "../../../src/lib/components/TextInput.svelte";

  // TextInput focuses itself while it mounts, before the dialog's focus trap
  // starts.
  let open = $state(false);
  let session = $state("");
</script>

<Button label="Go to session" onclick={() => (open = true)} />
{#if open}
  <Modal title="Go to session" onclose={() => (open = false)}>
    <TextInput bind:value={session} ariaLabel="Session" autofocus />
  </Modal>
{/if}

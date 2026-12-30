<script lang="ts">
  import DetailDrawer from "../../../src/lib/components/DetailDrawer.svelte";
  import Modal from "../../../src/lib/components/Modal.svelte";

  // A page that scrolls, with a dialog that a button or the O key opens.
  let { surface }: { surface: "modal" | "drawer" } = $props();

  const Dialog = $derived(surface === "modal" ? Modal : DetailDrawer);
  let open = $state(false);
</script>

<svelte:window onkeydown={(event) => event.key === "o" && (open = true)} />

<div style="min-height: 4000px">
  <button type="button" onclick={() => (open = true)}>Open row one</button>
</div>
{#if open}
  <Dialog title="Row" onclose={() => (open = false)}>Details</Dialog>
{/if}

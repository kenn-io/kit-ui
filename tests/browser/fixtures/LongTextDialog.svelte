<script lang="ts">
  import Button from "../../../src/lib/components/Button.svelte";
  import DetailDrawer from "../../../src/lib/components/DetailDrawer.svelte";
  import Modal from "../../../src/lib/components/Modal.svelte";

  // A dialog with a text longer than the window, which can arrive late.
  let { surface }: { surface: "modal" | "drawer" } = $props();

  const Dialog = $derived(surface === "modal" ? Modal : DetailDrawer);
  let open = $state(false);
  let loaded = $state(false);

  function show() {
    open = true;
    setTimeout(() => (loaded = true), 50);
  }
</script>

<Button label="Open terms" onclick={show} />
{#if open}
  <Dialog title="Terms" onclose={() => (open = false)}>
    {#if loaded}
      <p>Read the <a href="#modal">summary</a> first.</p>
      <p style="min-height: 3000px">The long text.</p>
    {:else}
      <p>Loading</p>
    {/if}
  </Dialog>
{/if}

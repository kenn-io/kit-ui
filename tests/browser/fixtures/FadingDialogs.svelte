<script lang="ts">
  import { fade } from "svelte/transition";
  import DetailDrawer from "../../../src/lib/components/DetailDrawer.svelte";
  import Modal from "../../../src/lib/components/Modal.svelte";
  import ScopedShortcuts from "./ScopedShortcuts.svelte";

  // A dialog that fades out after its data is gone, while the next one opens.
  let { kind }: { kind: "modal" | "drawer" } = $props();
  const Dialog = $derived(kind === "modal" ? Modal : DetailDrawer);
  let item = $state<{ options: { title: string } } | null>({ options: { title: "First" } });
</script>

{#if item}
  <div out:fade={{ duration: 60_000 }}>
    <Dialog {...item.options}><button onclick={() => (item = null)}>Next</button></Dialog>
  </div>
{:else}
  <Dialog title="Second"><ScopedShortcuts scope="item" /></Dialog>
{/if}

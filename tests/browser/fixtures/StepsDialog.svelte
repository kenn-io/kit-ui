<script lang="ts">
  import Button from "../../../src/lib/components/Button.svelte";
  import DetailDrawer from "../../../src/lib/components/DetailDrawer.svelte";
  import Modal from "../../../src/lib/components/Modal.svelte";

  // A dialog whose button is replaced by the one of the next step, and that
  // also lists rows that can be removed.
  let { surface }: { surface: "modal" | "drawer" } = $props();

  const Dialog = $derived(surface === "modal" ? Modal : DetailDrawer);
  let open = $state(false);
  let step = $state(1);
  let rows = $state(["one", "two", "three"]);
</script>

<Button label="Open steps" onclick={() => (open = true)} />
{#if open}
  <Dialog title="Steps" onclose={() => (open = false)}>
    <ul>
      {#each rows as row (row)}
        <li>
          <button type="button" onclick={() => (rows = rows.filter((other) => other !== row))}>
            Remove {row}
          </button>
        </li>
      {/each}
    </ul>
    {#snippet footer()}
      {#if step === 1}
        <Button label="Next" onclick={() => (step = 2)} />
      {:else}
        <Button label="Finish" onclick={() => (open = false)} />
      {/if}
    {/snippet}
  </Dialog>
{/if}

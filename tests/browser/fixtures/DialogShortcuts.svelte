<script lang="ts">
  import ConfirmDialog from "../../../src/lib/components/ConfirmDialog.svelte";
  import DetailDrawer from "../../../src/lib/components/DetailDrawer.svelte";
  import DiffViewer from "../../../src/lib/components/DiffViewer.svelte";
  import Modal from "../../../src/lib/components/Modal.svelte";
  import ScopedShortcuts from "./ScopedShortcuts.svelte";

  interface Props {
    kind: "modal" | "drawer" | "confirm";
    pauseShortcuts?: boolean;
    /** Where the app adds the shortcuts of its dialog. */
    scoped?: "around" | "inside";
    diff?: boolean;
    nested?: boolean;
    title?: string;
  }

  let {
    kind,
    pauseShortcuts,
    scoped,
    diff = false,
    nested = false,
    title = "Item",
  }: Props = $props();
  let open = $state(false);
  let nestedOpen = $state(false);
  const close = () => (open = false);
  // Forwarded as a whole, so the dialog's props all change with the title.
  const forwarded = $derived({ title, pauseShortcuts });
</script>

<button onclick={() => (open = true)}>Open dialog</button>

{#snippet content()}
  <p>Item 1</p>
  {#if scoped === "inside"}<ScopedShortcuts scope="item" />{/if}
  {#if diff}
    <div style="height: 300px; display: flex">
      <DiffViewer
        files={[
          { path: "a.ts", status: "modified", patch: "@@ -1,1 +1,1 @@\n-a\n+b\n" },
          { path: "b.ts", status: "modified", patch: "@@ -1,1 +1,1 @@\n-a\n+b\n" },
        ]}
      />
    </div>
  {/if}
  {#if nested}<button onclick={() => (nestedOpen = true)}>Open nested</button>{/if}
  {#if nestedOpen}
    <Modal title="Nested" {pauseShortcuts} onclose={() => (nestedOpen = false)}>Nested.</Modal>
  {/if}
{/snippet}

{#if open}
  {#if scoped === "around"}<ScopedShortcuts scope="item" />{/if}
  {#if kind === "modal"}
    <Modal {...forwarded} maxWidth="900px" width="900px" onclose={close}>
      {@render content()}
    </Modal>
  {:else if kind === "drawer"}
    <DetailDrawer {...forwarded} width="900px" onclose={close}>
      {@render content()}
    </DetailDrawer>
  {:else}
    <ConfirmDialog open title="Item" confirmLabel="Delete" onconfirm={close} oncancel={close} />
  {/if}
{/if}

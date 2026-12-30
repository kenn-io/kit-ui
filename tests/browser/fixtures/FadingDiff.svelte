<script lang="ts">
  import { fade } from "svelte/transition";
  import DiffViewer from "../../../src/lib/components/DiffViewer.svelte";
  import Modal from "../../../src/lib/components/Modal.svelte";
  import ScopedShortcuts from "./ScopedShortcuts.svelte";

  // A diff in a dialog that fades out, on a page with shortcuts of its own.
  let open = $state(false);
  let viewedPaths = $state<Record<string, boolean>>({});
</script>

<ScopedShortcuts scope="review" />
<button style="position: fixed; left: 4px; top: 4px; z-index: 5" onclick={() => (open = true)}>
  Open diff
</button>
<!-- Outside the dialog, which shows no changes while it fades out. -->
<output>{Object.values(viewedPaths).filter(Boolean).length} viewed</output>
{#if open}
  <div out:fade={{ duration: 60_000 }} data-testid="fading">
    <Modal title="Diff" width="900px" maxWidth="900px" onclose={() => (open = false)}>
      <div style="height: 300px; display: flex">
        <DiffViewer
          bind:viewedPaths
          files={[
            { path: "a.ts", status: "modified", patch: "@@ -1,1 +1,1 @@\n-a\n+b\n" },
            { path: "b.ts", status: "modified", patch: "@@ -1,1 +1,1 @@\n-a\n+b\n" },
          ]}
        />
      </div>
    </Modal>
  </div>
{/if}

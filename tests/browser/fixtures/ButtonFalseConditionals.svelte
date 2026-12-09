<script lang="ts">
  import Button from "../../../src/lib/components/Button.svelte";
  import GitMergeIcon from "@lucide/svelte/icons/git-merge";

  // Icons behind conditions that are both false leave only whitespace.
  let showA = $state(false);
  let showB = $state(false);
</script>

<Button label="Save" />
<Button label="Save">
  {#if showA}
    <GitMergeIcon size="14" aria-hidden="true" />
  {/if}
  {#if showB}
    <GitMergeIcon size="14" aria-hidden="true" />
  {/if}
</Button>

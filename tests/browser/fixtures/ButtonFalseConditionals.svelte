<script lang="ts">
  import Button from "../../../src/lib/components/Button.svelte";
  import GitMergeIcon from "@lucide/svelte/icons/git-merge";

  // A false condition leaves only whitespace.
  let showA = $state(false);
</script>

<div data-beside-trailing>
  <Button>
    {#snippet trailing()}<GitMergeIcon size="14" aria-hidden="true" />{/snippet}
  </Button>
  <Button>
    {#if showA}
      Save
    {/if}
    {#snippet trailing()}<GitMergeIcon size="14" aria-hidden="true" />{/snippet}
  </Button>
</div>

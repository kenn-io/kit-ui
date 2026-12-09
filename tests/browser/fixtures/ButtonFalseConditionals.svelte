<script lang="ts">
  import Button from "../../../src/lib/components/Button.svelte";
  import GitMergeIcon from "@lucide/svelte/icons/git-merge";

  // Icons behind conditions that are both false leave only whitespace.
  let showA = $state(false);
  let showB = $state(false);
</script>

<div data-beside-label>
  <Button label="Save" />
  <Button label="Save">
    {#if showA}
      <GitMergeIcon size="14" aria-hidden="true" />
    {/if}
    {#if showB}
      <GitMergeIcon size="14" aria-hidden="true" />
    {/if}
  </Button>
</div>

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
  <Button>
    {#snippet trailing()}Next{/snippet}
  </Button>
  <Button>
    {#if showA}
      Save
    {/if}
    {#snippet trailing()}Next{/snippet}
  </Button>
</div>

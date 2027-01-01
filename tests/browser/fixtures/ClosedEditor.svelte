<script lang="ts">
  // An app that closes the editor when a number is changed.
  import NumberInput from "../../../src/lib/components/NumberInput.svelte";

  const { report }: { report: (event: string) => void } = $props();

  let entry = $state<{ quantity: number | null } | null>({ quantity: 25 });
</script>

{#if entry}
  <NumberInput
    ariaLabel="Quantity"
    bind:value={entry.quantity}
    onchange={(value) => {
      report(`change ${value}`);
      entry = null;
    }}
    onblur={() => report("blur")}
  />
{/if}

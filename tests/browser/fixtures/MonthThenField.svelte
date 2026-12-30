<script lang="ts">
  import Calendar from "../../../src/lib/components/Calendar.svelte";

  // Apps that act on a new month: one goes on to the next field, the other
  // builds the calendar again.
  let month = $state("2026-07-01");
  let other = $state("2026-07-01");
  let note = $state<HTMLInputElement>();

  $effect(() => {
    if (month.startsWith("2026-04")) note?.focus();
  });
</script>

<div data-testid="moves-focus"><Calendar bind:month locale="en-US" /></div>
<input aria-label="Note" bind:this={note} />
<div data-testid="starts-over">
  {#key other}<Calendar bind:month={other} locale="en-US" />{/key}
</div>

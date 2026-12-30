<script lang="ts">
  import ConfirmDialog from "../../../src/lib/components/ConfirmDialog.svelte";
  import Popover from "../../../src/lib/components/Popover.svelte";

  // Mounts with the popover open, and with a question open in it if asked.
  let {
    asking = false,
    busy = false,
    class: className = "",
  }: { asking?: boolean; busy?: boolean; class?: string } = $props();
  let question = $derived(asking);
</script>

<Popover open portal ariaLabel="Sort" class={className}>
  {#snippet trigger({ toggle })}
    <button type="button" onclick={toggle}>Sort by</button>
  {/snippet}
  {#snippet children()}
    <label><input type="radio" name="first" checked />Name</label>
    <label><input type="radio" name="first" />Size</label>
    <label><input type="radio" name="last" checked />Up</label>
    <label><input type="radio" name="last" />Down</label>
    <ConfirmDialog
      open={question}
      title="Reset the order?"
      confirmLabel="Reset"
      {busy}
      onconfirm={() => {}}
      oncancel={() => (question = false)}
    />
  {/snippet}
</Popover>

<script lang="ts">
  import Menu from "../../../src/lib/components/Menu.svelte";
  import MenuContent from "../../../src/lib/components/MenuContent.svelte";
  import MenuItem from "../../../src/lib/components/MenuItem.svelte";
  import MenuTrigger from "../../../src/lib/components/MenuTrigger.svelte";
  import Popover from "../../../src/lib/components/Popover.svelte";

  let { kind, open = false }: { kind: "menu" | "popover"; open?: boolean } = $props();
</script>

{#if kind === "popover"}
  <Popover {open} ariaLabel="Details">
    {#snippet trigger({ toggle })}
      <button type="button" onclick={toggle}>Details</button>
    {/snippet}
    {#snippet children()}Text{/snippet}
  </Popover>
{:else}
  <Menu {open}>
    <MenuTrigger>Actions</MenuTrigger>
    <MenuContent ariaLabel="Actions"><MenuItem>Copy</MenuItem></MenuContent>
  </Menu>
{/if}

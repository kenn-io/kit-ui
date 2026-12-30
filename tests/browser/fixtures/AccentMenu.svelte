<script lang="ts">
  import Menu from "../../../src/lib/components/Menu.svelte";
  import MenuContent from "../../../src/lib/components/MenuContent.svelte";
  import MenuItem from "../../../src/lib/components/MenuItem.svelte";
  import MenuTrigger from "../../../src/lib/components/MenuTrigger.svelte";

  const names = ["Adams", "Istanbul", "Murray", "Müller", "SS Bremen", "SS Hamburg", "Łódź"];
</script>

<Menu>
  <MenuTrigger ariaLabel="People">People</MenuTrigger>
  <MenuContent ariaLabel="People">
    {#each names as name (name)}
      <MenuItem textValue={name} onselect={() => {}}>{name}</MenuItem>
    {/each}
  </MenuContent>
</Menu>

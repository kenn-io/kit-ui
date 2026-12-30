<script lang="ts">
  import {
    DatePicker,
    Menu,
    MenuContent,
    MenuItem,
    MenuRadioGroup,
    MenuRadioItem,
    MenuTrigger,
    SelectDropdown,
  } from "../../../src/lib/index.js";

  // Pickers that lead on to the next field, and menus that change while open.
  let note = $state<HTMLInputElement>();
  const next = () => note?.focus();

  let items = $state(["Open", "Assign", "Label", "Move", "Archive"]);
  export function setItems(next: string[]): void {
    items = next;
  }

  let ran = $state("nothing");
  let delivery = $state("post");
  let saved = $state("");

  let draft = $state<{ menuOpen: boolean } | undefined>({ menuOpen: false });
  export function removeDraft(): void {
    draft = undefined;
  }

  let rowMenuOpen = $state(false);
  let row = $state<HTMLButtonElement>();
</script>

<input aria-label="Note" bind:this={note} />
<Menu
  onopenchange={(open) => {
    if (!open) saved = delivery;
  }}
>
  <MenuTrigger>Delivery</MenuTrigger>
  <MenuContent ariaLabel="Delivery">
    <MenuRadioGroup
      value={delivery}
      onchange={(value) => {
        delivery = value;
        next();
      }}
    >
      <MenuRadioItem value="post" closeOnSelect>Post</MenuRadioItem>
      <MenuRadioItem value="email" closeOnSelect>Email</MenuRadioItem>
    </MenuRadioGroup>
  </MenuContent>
</Menu>
<DatePicker ariaLabel="Due date" value="2026-07-14" onchange={next} />
<SelectDropdown
  title="Priority"
  options={[
    { value: "low", label: "Low" },
    { value: "high", label: "High" },
  ]}
  value="low"
  onchange={next}
/>

<Menu>
  <MenuTrigger>Actions</MenuTrigger>
  <MenuContent ariaLabel="Actions">
    {#each items as item (item)}
      <MenuItem onselect={() => (ran = item)}>{item}</MenuItem>
    {/each}
  </MenuContent>
</Menu>
<fieldset disabled><button>Not available</button></fieldset>
<button>After the menu</button>

<div data-testid="scroller" style="height: 80px; overflow: auto">
  <button
    bind:this={row}
    oncontextmenu={(event) => {
      event.preventDefault();
      rowMenuOpen = true;
    }}
  >
    Row
  </button>
  <div style="height: 400px"></div>
</div>
<Menu bind:open={rowMenuOpen} anchor={{ x: 200, y: 200 }} returnFocus={row}>
  <MenuContent ariaLabel="Row actions">
    <MenuItem onselect={() => {}}>Open</MenuItem>
  </MenuContent>
</Menu>

{#if draft}
  <Menu bind:open={draft.menuOpen}>
    <MenuTrigger>Draft</MenuTrigger>
    <MenuContent ariaLabel="Draft">
      <MenuItem onselect={() => {}}>Send</MenuItem>
    </MenuContent>
  </Menu>
{/if}

<output data-testid="ran">{ran}</output>
<output data-testid="saved">{saved}</output>

<script lang="ts">
  import {
    CommandPalette,
    DatePicker,
    DateRangePicker,
    FilterDropdown,
    Menu,
    MenuContent,
    MenuItem,
    MenuTrigger,
    SelectDropdown,
    Typeahead,
  } from "../../../src/lib/index.js";

  // Every control whose list or panel opens on Enter. `picked` logs each choice.
  let picked = $state<string[]>([]);
  let sent = $state(0);
  let paletteOpen = $state(false);
  let muted = $state(false);
  let reply = $state<HTMLInputElement>();
  const pick = (what: string) => void picked.push(what);
</script>

<svelte:window
  onkeydown={(event) => {
    if (event.key === "Enter" && event.ctrlKey && !event.defaultPrevented) {
      event.preventDefault();
      sent += 1;
    }
  }}
/>
{#snippet words()}<textarea aria-label="One word per line"></textarea>{/snippet}
<div data-testid="lists">
  <Menu>
    <MenuTrigger>Actions</MenuTrigger>
    <MenuContent ariaLabel="Actions">
      <MenuItem onselect={() => pick("archive")}>Archive</MenuItem>
      <MenuItem closeOnSelect={false} checked={muted} onselect={() => (muted = !muted)}>
        Mute
      </MenuItem>
      <MenuItem onselect={() => reply?.focus()}>Reply</MenuItem>
    </MenuContent>
  </Menu>
  <SelectDropdown
    title="Priority"
    options={[
      { value: "low", label: "Low" },
      { value: "high", label: "High" },
    ]}
    value="low"
    onchange={pick}
  />
  <Typeahead
    placeholder="Assignee"
    fallbackLabel="Nobody"
    options={[{ name: "ada", label: "Ada" }]}
    value=""
    onselect={pick}
  />
  <DatePicker
    ariaLabel="Due date"
    locale="en-US"
    value="2026-07-14"
    onchange={pick}
    textEntry={false}
  />
  <DateRangePicker selection={{ mode: "relative", days: 7 }} onSelect={() => pick("range")} />
  <FilterDropdown
    label="Filters"
    sections={[
      {
        items: [
          { id: "open", label: "Open", active: false, onSelect: () => pick("open") },
          { id: "words", label: "Words", active: false, submenu: words, onSelect: () => {} },
        ],
      },
    ]}
  />
  <button onclick={() => (paletteOpen = true)}>Commands</button>
  <form
    onsubmit={(event) => {
      event.preventDefault();
      pick("reply");
    }}
  >
    <input aria-label="Reply" bind:this={reply} />
  </form>
</div>
<CommandPalette
  bind:open={paletteOpen}
  commands={[{ id: "reload", label: "Reload" }]}
  onrun={(command) => pick(command.id)}
/>
<output data-testid="picked">{picked.join(", ")}</output>
<output data-testid="sent">{sent}</output>

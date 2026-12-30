<script lang="ts">
  import CheckIcon from "@lucide/svelte/icons/check";
  import MoreHorizontalIcon from "@lucide/svelte/icons/ellipsis";
  import PencilIcon from "@lucide/svelte/icons/pencil";
  import XIcon from "@lucide/svelte/icons/x";
  import {
    Button,
    IconButton,
    InlineRename,
    Menu,
    MenuContent,
    MenuItem,
    MenuTrigger,
    Modal,
  } from "../../lib/index.js";
  import DemoSection from "../DemoSection.svelte";

  let view = $state("Unread this week");
  let renamingView = $state(false);
  let viewRow = $state<HTMLElement>();
  let saves = $state(0);

  let tag = $state("invoices");
  let renamingTag = $state(false);
  let tagsOpen = $state(false);
  let tagButton = $state<HTMLElement>();

  async function saveView(name: string): Promise<string | void> {
    saves += 1;
    await new Promise((resolve) => setTimeout(resolve, 300));
    if (!name) return "Enter a name.";
    if (name.toLowerCase() === "archive") return "Another view has this name.";
    if (name.toLowerCase() === "offline") throw new Error("The server did not answer.");
    view = name;
  }

  function saveTag(name: string): false | void {
    if (!name) return false;
    tag = name;
  }
</script>

<DemoSection
  title="Saves when focus leaves"
  description="Enter or a click elsewhere saves, Escape restores the old name. Saving takes a moment here, and the name “Archive” is refused, and “Offline” makes the save throw."
  code={`{#if renaming}
  <InlineRename
    name={view.name}
    ariaLabel={\`Rename \${view.name}\`}
    saveOnBlur
    onsave={(name) => renameView(view, name)}
    onclose={() => (renaming = false)}
    returnFocus={() => openButton}
  />
{:else}
  <button bind:this={openButton}>{view.name}</button>
{/if}`}
>
  <div class="row" bind:this={viewRow} data-demo="view">
    {#if renamingView}
      <InlineRename
        name={view}
        ariaLabel={`Rename ${view}`}
        saveOnBlur
        onsave={saveView}
        onclose={() => (renamingView = false)}
        returnFocus={() => viewRow?.querySelector("button")}
      />
    {:else}
      <span class="name">{view}</span>
      <Menu align="end">
        <MenuTrigger ariaLabel="View actions"><MoreHorizontalIcon size={14} /></MenuTrigger>
        <MenuContent ariaLabel="View actions">
          <MenuItem onselect={() => (renamingView = true)}>Rename</MenuItem>
        </MenuContent>
      </Menu>
    {/if}
  </div>
  <p class="count">Saves sent: <output data-demo="saves">{saves}</output></p>
</DemoSection>

<DemoSection
  title="With Save and Cancel, in a dialog"
  description="Without saveOnBlur the field stays open until the user decides. The first Escape ends the rename and the next one closes the dialog."
  code={`<InlineRename name={tag.name} ariaLabel="Rename tag" {onsave} {onclose}>
  {#snippet actions({ name, saving, save, cancel })}
    <Button size="sm" disabled={saving || !name.trim()} onclick={save}>Save</Button>
    <Button size="sm" disabled={saving} onclick={cancel}>Cancel</Button>
  {/snippet}
</InlineRename>`}
>
  <Button onclick={() => (tagsOpen = true)}>Edit tags</Button>
</DemoSection>

{#if tagsOpen}
  <Modal
    title="Tags"
    onclose={() => {
      tagsOpen = false;
      renamingTag = false;
    }}
  >
    <div class="row">
      {#if renamingTag}
        <InlineRename
          name={tag}
          ariaLabel="Rename tag"
          onsave={saveTag}
          onclose={() => (renamingTag = false)}
          returnFocus={() => tagButton}
        >
          {#snippet actions({ name, saving, save, cancel })}
            <IconButton
              size="sm"
              ariaLabel="Save name"
              disabled={saving || !name.trim()}
              onclick={save}
            >
              <CheckIcon size={14} />
            </IconButton>
            <IconButton size="sm" ariaLabel="Cancel rename" disabled={saving} onclick={cancel}>
              <XIcon size={14} />
            </IconButton>
          {/snippet}
        </InlineRename>
      {:else}
        <span class="name">{tag}</span>
        <IconButton
          size="sm"
          ariaLabel="Rename tag"
          onclick={() => (renamingTag = true)}
          {@attach (button: HTMLElement) => {
            tagButton = button;
          }}
        >
          <PencilIcon size={14} />
        </IconButton>
      {/if}
    </div>
  </Modal>
{/if}

<style>
  .row {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    max-width: 320px;
    min-height: 32px;
  }

  .name {
    flex: 1;
    min-width: 0;
    font-size: var(--font-size-sm);
  }

  .count {
    margin: var(--space-3) 0 0;
    color: var(--text-muted);
    font-size: var(--font-size-xs);
  }
</style>

<script lang="ts">
  import SlidersHorizontalIcon from "@lucide/svelte/icons/sliders-horizontal";
  import {
    Button,
    ConfirmDialog,
    IconButton,
    Popover,
    TextInput,
    Toggle,
  } from "../../lib/index.js";
  import DemoSection from "../DemoSection.svelte";

  let compact = $state(true);
  let archived = $state(false);

  let noteOpen = $state(false);
  let note = $state("");
  let saving = $state(false);
  let discardOpen = $state(false);
  let layered = $state(true);
</script>

<DemoSection
  title="Popover"
  description="A small panel beside the control that opens it. Escape and a press outside close it."
  code={`<Popover ariaLabel="Display options">
  {#snippet trigger({ toggle })}
    <Button label="Display" onclick={toggle} />
  {/snippet}
  <Toggle bind:checked={compact} label="Compact rows" />
</Popover>`}
>
  <Popover ariaLabel="Display options">
    {#snippet trigger({ toggle })}
      <Button label="Display" onclick={toggle} />
    {/snippet}
    {#snippet children({ close })}
      <div class="popover-demo__stack">
        <Toggle bind:checked={compact} label="Compact rows" />
        <Toggle bind:checked={archived} label="Show archived" />
        <Button size="sm" label="Done" onclick={close} />
      </div>
    {/snippet}
  </Popover>
</DemoSection>

<DemoSection
  title="With typed text"
  description="Keep the text outside the panel, and it is still there when the popover opens again. While busy, the popover stays open."
  code={`<Popover bind:open ariaLabel="Note" busy={saving}>
  {#snippet trigger({ toggle })}
    <Button label="Add note" onclick={toggle} />
  {/snippet}
  <TextInput bind:value={note} disabled={saving} />
  <Button label="Save" busy={saving} onclick={save} />
</Popover>`}
>
  <Popover bind:open={noteOpen} ariaLabel="Note" busy={saving}>
    {#snippet trigger({ toggle })}
      <Button label="Add note" onclick={toggle} />
    {/snippet}
    {#snippet children()}
      <div class="popover-demo__stack">
        <TextInput bind:value={note} ariaLabel="Note text" autofocus />
        <div class="popover-demo__row">
          <Button size="sm" label="Discard" onclick={() => (discardOpen = true)} />
          <Button
            size="sm"
            tone="info"
            label="Save"
            busy={saving}
            onclick={() => (saving = true)}
          />
          {#if saving}
            <Button
              size="sm"
              label="Finish saving"
              onclick={() => {
                saving = false;
                noteOpen = false;
              }}
            />
          {/if}
        </div>
      </div>
      <ConfirmDialog
        open={discardOpen}
        title="Discard your note?"
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        onconfirm={() => {
          discardOpen = false;
          note = "";
          noteOpen = false;
        }}
        oncancel={() => (discardOpen = false)}
      />
    {/snippet}
  </Popover>
</DemoSection>

<DemoSection
  title="Over a layered pane"
  description="With portal, the panel also clears a pane that covers everything inside its neighbor, such as a terminal."
  code={`<Popover portal align="end" ariaLabel="Pane controls">…</Popover>`}
>
  <Toggle bind:checked={layered} label="Portal" />
  <div class="popover-demo__pane">
    <div class="popover-demo__bar">
      <Popover portal={layered} align="end" ariaLabel="Pane controls">
        {#snippet trigger({ toggle })}
          <IconButton ariaLabel="Pane controls" onclick={toggle}>
            <SlidersHorizontalIcon size="14" aria-hidden="true" />
          </IconButton>
        {/snippet}
        {#snippet children()}
          <div class="popover-demo__stack">
            <Button size="sm" label="Split pane" />
            <Popover portal ariaLabel="Font size">
              {#snippet trigger({ toggle })}
                <Button size="sm" label="Font" onclick={toggle} />
              {/snippet}
              {#snippet children()}
                <Button size="sm" label="Larger" />
              {/snippet}
            </Popover>
          </div>
        {/snippet}
      </Popover>
    </div>
    <div class="popover-demo__terminal">$ bun test</div>
  </div>
  <Button label="After the pane" />
</DemoSection>

<style>
  .popover-demo__stack {
    display: grid;
    gap: var(--space-4);
    justify-items: start;
  }

  .popover-demo__row {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3);
  }

  .popover-demo__pane {
    width: 100%;
    margin-block: var(--space-4);
    border: var(--border-width) solid var(--border-default);
  }

  .popover-demo__bar {
    position: relative;
    z-index: 0;
    display: flex;
    justify-content: flex-end;
    padding: var(--space-2);
    background: var(--bg-inset);
  }

  .popover-demo__terminal {
    position: relative;
    z-index: 1;
    height: 160px;
    padding: var(--space-4);
    background: var(--bg-surface);
    font-family: var(--font-mono);
  }
</style>

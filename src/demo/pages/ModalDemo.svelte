<script lang="ts">
  import { Button, Modal, showFlash, type ModalTone } from "../../lib/index.js";
  import DemoSection from "../DemoSection.svelte";

  let basicOpen = $state(false);
  let confirmOpen = $state(false);
  let discardOpen = $state(false);
  let discardFailed = $state(false);
  let toneOpen = $state<ModalTone | null>(null);
  let tallOpen = $state(false);
  let statusOpen = $state(false);

  const allRows = ["alpha", "beta", "gamma", "delta", "epsilon"];
  let rows = $state([...allRows]);
  let pendingDelete = $state<string | null>(null);

  const tones: { tone: ModalTone; title: string; body: string }[] = [
    {
      tone: "info",
      title: "Session details",
      body: "Informational header — the default choice for detail dialogs.",
    },
    { tone: "success", title: "Merge complete", body: "Confirmation of a completed action." },
    {
      tone: "warning",
      title: "Unsaved changes",
      body: "You have unsaved changes that will be lost.",
    },
    {
      tone: "danger",
      title: "Delete repository",
      body: "Destructive confirmation — pair with a solid danger button.",
    },
  ];

  // Enough copy that the body still overflows when `font-display: optional`
  // skips the webfont and the fallback face is more compact.
  const paragraphs = Array.from(
    { length: 24 },
    (_, i) =>
      `Paragraph ${i + 1}. A dialog taller than the window scrolls its body, ` +
      `and its footer stays where it can be reached.`,
  );
</script>

<DemoSection
  title="Basic modal"
  description="Render conditionally with an {'{#if}'} block; the component handles overlay, Escape, and the close button via onclose."
  code={`{#if open}
  <Modal title="About" closeLabel="Dismiss example dialog" onclose={() => (open = false)}>
    <p>Any content.</p>
  </Modal>
{/if}`}
>
  <Button label="Open modal" onclick={() => (basicOpen = true)} />
  {#if basicOpen}
    <Modal
      title="About kit-ui"
      closeLabel="Dismiss example dialog"
      onclose={() => (basicOpen = false)}
    >
      <p>Shared Svelte 5 components consolidated from Forge and agentsview.</p>
    </Modal>
  {/if}
</DemoSection>

<DemoSection
  title="Footer with status"
  description="The status and a group of actions share the row when they fit. When they don't, the actions drop to their own line, right-aligned, and the buttons wrap within it."
  code={`<Modal title="Add repositories" width="480px" onclose={close}>
  <p>Choose repositories to add.</p>
  {#snippet footer()}
    <span class="status">Selected 0 of 1</span>
    <div class="actions">
      <Button label="Cancel" onclick={close} />
      <Button label="Add selected repositories" surface="solid" onclick={close} />
    </div>
  {/snippet}
</Modal>

<style>
  .status {
    margin-right: auto;
    color: var(--text-secondary);
    white-space: nowrap;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--space-4);
  }
</style>`}
>
  <Button label="Open status footer" onclick={() => (statusOpen = true)} />
  {#if statusOpen}
    <Modal title="Add repositories" width="480px" onclose={() => (statusOpen = false)}>
      <p>Choose repositories to add.</p>
      {#snippet footer()}
        <span class="footer-status">Selected 0 of 1</span>
        <div class="footer-actions">
          <Button label="Cancel" onclick={() => (statusOpen = false)} />
          <Button
            label="Add selected repositories"
            surface="solid"
            onclick={() => (statusOpen = false)}
          />
        </div>
      {/snippet}
    </Modal>
  {/if}
</DemoSection>

<DemoSection
  title="Header tones"
  description="tone tints the header band with a semantic accent; neutral (the default) uses a plain inset header."
  code={`<Modal title="Unsaved changes" tone="warning" onclose={close}>…</Modal>`}
>
  {#each tones as t (t.tone)}
    <Button label={t.tone} onclick={() => (toneOpen = t.tone)} />
  {/each}
  {#if toneOpen}
    {@const active = tones.find((t) => t.tone === toneOpen)!}
    <Modal title={active.title} tone={active.tone} onclose={() => (toneOpen = null)}>
      <p>{active.body}</p>
    </Modal>
  {/if}
</DemoSection>

<DemoSection
  title="Confirm dialog with footer"
  description="Use the footer snippet for action rows. A footer carries its own way out, so the header drops its X; Escape and the backdrop still dismiss."
  code={`{#if open}
  <Modal title="Delete session" onclose={close}>
    <p>This cannot be undone.</p>
    {#snippet footer()}
      <Button label="Cancel" onclick={close} />
      <Button label="Delete" tone="danger" surface="solid" onclick={confirm} />
    {/snippet}
  </Modal>
{/if}`}
>
  <Button label="Delete…" tone="danger" onclick={() => (confirmOpen = true)} />
  {#if confirmOpen}
    <Modal title="Delete session" tone="danger" onclose={() => (confirmOpen = false)}>
      <p>This permanently deletes the session. This cannot be undone.</p>
      {#snippet footer()}
        <Button label="Cancel" onclick={() => (confirmOpen = false)} />
        <Button
          label="Delete"
          tone="danger"
          surface="solid"
          onclick={() => {
            confirmOpen = false;
            showFlash("Deleted (not really)");
          }}
        />
      {/snippet}
    </Modal>
  {/if}
</DemoSection>

<DemoSection
  title="Confirm removes the trigger"
  description="Deleting a row also removes the button that opened the dialog. Focus then goes to the next remaining row's button, or the previous one's when no row follows, instead of dropping to the page."
  code={`{#if pending}
  <Modal title="Delete {pending}?" tone="danger" onclose={() => (pending = null)}>
    {#snippet footer()}
      <Button label="Cancel" onclick={() => (pending = null)} />
      <Button label="Delete" tone="danger" surface="solid" onclick={remove} />
    {/snippet}
  </Modal>
{/if}
{#each rows as row (row)}
  <Button label="Delete {row}" onclick={() => (pending = row)} />
{/each}`}
>
  <!-- The dialog comes before the rows, so Svelte tears it down before it
       removes the row: the restore has to wait for the whole update. -->
  {#if pendingDelete}
    {@const name = pendingDelete}
    <Modal title={`Delete ${name}?`} tone="danger" onclose={() => (pendingDelete = null)}>
      {#snippet footer()}
        <Button label="Cancel" onclick={() => (pendingDelete = null)} />
        <Button
          label="Delete"
          tone="danger"
          surface="solid"
          onclick={() => {
            rows = rows.filter((row) => row !== name);
            pendingDelete = null;
          }}
        />
        <Button
          label="Delete with neighbors"
          tone="danger"
          onclick={() => {
            const at = rows.indexOf(name);
            rows = rows.filter((_, index) => Math.abs(index - at) > 1);
            pendingDelete = null;
          }}
        />
      {/snippet}
    </Modal>
  {/if}
  <ul class="demo-rows">
    {#each rows as row (row)}
      <li><Button label={`Delete ${row}`} onclick={() => (pendingDelete = row)} /></li>
    {/each}
  </ul>
  <Button label="Restore rows" onclick={() => (rows = [...allRows])} />
</DemoSection>

<DemoSection
  title="Title-only confirmation"
  description="When the title says it all, leave the body out. A body whose content is all conditional, such as an error that has not happened, renders no empty band either."
  code={`{#if open}
  <Modal title="Discard this draft?" tone="danger" onclose={close}>
    {#if error}<p>{error}</p>{/if}
    {#snippet footer()}
      <Button label="Cancel" onclick={close} />
      <Button label="Discard" tone="danger" surface="solid" onclick={discard} />
    {/snippet}
  </Modal>
{/if}`}
>
  <Button label="Discard draft…" tone="danger" onclick={() => (discardOpen = true)} />
  {#if discardOpen}
    <Modal title="Discard this draft?" tone="danger" onclose={() => (discardOpen = false)}>
      {#if discardFailed}<p>Could not discard the draft.</p>{/if}
      {#snippet footer()}
        <Button label="Cancel" onclick={() => (discardOpen = false)} />
        <Button
          label="Discard"
          tone="danger"
          surface="solid"
          onclick={() => (discardFailed = true)}
        />
      {/snippet}
    </Modal>
  {/if}
</DemoSection>

<DemoSection
  title="Taller than the window"
  description="The body scrolls and the footer stays on screen. maxHeight caps the panel, and its default is the small viewport height: on a phone 100vh is the height the page gets when the URL bar is hidden, so a panel capped with that can be taller than the screen."
  code={`<Modal title="Release notes" maxHeight="calc(100svh - 64px)" onclose={close}>
  …long content…
{#snippet footer()}<Button label="Done" onclick={close} />{/snippet}
</Modal>`}
>
  <Button label="Open tall modal" onclick={() => (tallOpen = true)} />
  {#if tallOpen}
    <Modal title="Release notes" onclose={() => (tallOpen = false)}>
      {#each paragraphs as text (text)}
        <p>{text}</p>
      {/each}
      {#snippet footer()}
        <Button label="Done" onclick={() => (tallOpen = false)} />
      {/snippet}
    </Modal>
  {/if}
</DemoSection>

<style>
  .footer-status {
    margin-right: auto;
    color: var(--text-secondary);
    white-space: nowrap;
  }

  .footer-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--space-4);
  }

  .demo-rows {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }
</style>

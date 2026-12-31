<script module lang="ts">
  import { Drafts } from "../../lib/index.js";
  const drafts = new Drafts("demo");
</script>

<script lang="ts">
  import { Button, FormField, Notice, SegmentedControl, Toggle } from "../../lib/index.js";
  import DemoSection from "../DemoSection.svelte";

  const options = [
    { value: "a", label: "Item A" },
    { value: "b", label: "Item B" },
    { value: "c", label: "Item C" },
  ];

  let item = $state("a");
  let fail = $state(false);
  let result = $state<{ item: string; ok: boolean } | null>(null);

  const text = $derived(drafts.get(item) ?? "");
  const sending = $derived(drafts.sending(item));
  const shown = $derived(result?.item === item ? result.ok : null);

  function fakeSave() {
    const reject = fail;
    return new Promise<void>((resolve, reject_) =>
      setTimeout(() => (reject ? reject_(new Error("Save failed")) : resolve()), 300),
    );
  }

  async function send() {
    const sent = item;
    result = null;
    try {
      if (await drafts.send(sent, fakeSave, text)) result = { item: sent, ok: true };
    } catch {
      result = { item: sent, ok: false };
    }
  }
</script>

<DemoSection
  title="Drafts"
  description="Unsent text kept per item. It survives switching items and reloading, goes away on send, and comes back ahead of newer typing if the send fails."
  code={`const drafts = new Drafts("comments");
const text = $derived(drafts.get(item) ?? "");

<textarea
  bind:value={() => text, (next) => drafts.set(item, next)}
></textarea>
<Button
  label="Send"
  disabled={drafts.sending(item) || !text.trim()}
  onclick={() => drafts.send(item, post, text)}
/>`}
>
  <div class="drafts-demo" data-testid="drafts-demo">
    <SegmentedControl
      {options}
      value={item}
      onchange={(value) => (item = value)}
      ariaLabel="Item"
    />
    <FormField field={{ id: "drafts-demo-message", label: "Message", value: text }}>
      <textarea
        id="drafts-demo-message"
        class="drafts-demo__box"
        rows="4"
        bind:value={
          () => text,
          (next) => {
            result = null;
            drafts.set(item, next);
          }
        }
      ></textarea>
    </FormField>
    <div class="drafts-demo__row">
      <Button
        tone="info"
        surface="solid"
        label="Send"
        disabled={sending || !text.trim()}
        onclick={send}
      />
      <span class="drafts-demo__status" data-testid="drafts-status" aria-live="polite">
        {sending ? "Sending…" : shown === true ? "Sent" : ""}
      </span>
      <Toggle bind:checked={fail} label="Fail next send" />
    </div>
    <div class="drafts-demo__notice">
      {#if shown === false}
        <Notice tone="error" title="Couldn't send" message="Your text is back in the box." />
      {/if}
    </div>
  </div>
</DemoSection>

<style>
  .drafts-demo {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    width: min(100%, 28rem);
  }

  .drafts-demo__box {
    width: 100%;
    padding: var(--space-3) var(--space-5);
    background: var(--bg-surface);
    border: var(--border-width) solid var(--edge-field, var(--border-control));
    border-radius: var(--radius-md);
    color: var(--text-primary);
    font: inherit;
    font-size: var(--font-size-md);
    resize: vertical;
  }

  .drafts-demo__box:focus {
    outline: none;
    border-color: var(--accent-blue);
  }

  .drafts-demo__row {
    display: flex;
    align-items: center;
    gap: var(--space-4);
  }

  .drafts-demo__status {
    flex: 1;
    min-width: 0;
    color: var(--text-secondary);
    font-size: var(--font-size-sm);
  }

  .drafts-demo__notice {
    min-height: 5rem;
  }
</style>

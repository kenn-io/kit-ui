# Escape

Every Kenn app follows this rule.

1. Escape closes one layer and never loses typed text. On the web, the text
   stays as a draft and is there when the editor opens again.
2. Only an explicit Discard throws text away. Cancel does the same as Escape.
3. If a draft can't be kept, ask before discarding.
4. During a save, Escape does whatever Cancel does. If Cancel is disabled,
   Escape does nothing.
5. Selected rows count as a layer. Escape clears them before it closes the
   view.

The exception is a short rename field, where Escape restores the old name.

Text that only searches or filters is not a draft. A `SearchInput` with text
clears first, and the next Escape goes to the layer around it. `FindBar`
closes at once, because it finds text and filters nothing.

## Which helper to use

| Part                       | Use                                                                                                                             |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Dialog or drawer           | `Modal` or `DetailDrawer`. Give `onclose` and the Cancel button the same function.                                              |
| Custom overlay             | [`escapeLayer`](utilities.md#overlay-wiring)                                                                                    |
| Custom popover             | [`dismissable`](utilities.md#popover-wiring)                                                                                    |
| Typed text                 | [`Drafts`](utilities.md#drafts), with a Discard button that calls `discard`                                                     |
| Text that can't be a draft | A second `Modal` that asks. Escape there keeps editing. Passwords and tokens belong here, since `Drafts` must never store them. |
| Selected rows              | `escapeLayer`, while any row is selected                                                                                        |
| Rename field               | [`InlineRename`](components/inline-rename.md)                                                                                   |

`escapeLayer` and `dismissable` send each press to the layer opened last,
claim the key, and ignore keys that an input method uses. Prefer them to your
own `keydown` listener on `document` or `window`.

A handler on a field, such as one that closes a list of suggestions, has to do
that itself. Skip the key when
[`isComposingKey`](utilities.md#input-method-composition) is true, and call
`preventDefault` when you use it:

```ts
function onkeydown(event: KeyboardEvent): void {
  if (event.key !== "Escape" || !suggesting || isComposingKey(event)) return;
  event.preventDefault();
  suggesting = false;
}
```

## An editor that keeps its draft

Escape, a click on the backdrop, and Cancel all call `cancel`, which leaves
the draft alone. During a save, `cancel` does nothing and the button is
disabled.

```svelte
<script module lang="ts">
  import { Drafts } from "@kenn-io/kit-ui";

  const drafts = new Drafts("comments");
</script>

<script lang="ts">
  import { Button, Modal, Notice } from "@kenn-io/kit-ui";

  interface Props {
    itemId: string;
    save: (text: string) => Promise<void>;
    onclose: () => void;
  }

  let { itemId, save, onclose }: Props = $props();

  const text = $derived(drafts.get(itemId) ?? "");
  let saving = $state(false);
  let failed = $state(false);

  function cancel(): void {
    if (!saving) onclose();
  }

  function discard(): void {
    drafts.discard(itemId);
    onclose();
  }

  async function submit(): Promise<void> {
    const key = itemId;
    const sent = text;
    saving = true;
    failed = false;
    try {
      await save(sent);
      // Another tab may have changed the draft during the save.
      if (drafts.get(key) === sent) drafts.discard(key);
      onclose();
    } catch {
      failed = true;
    } finally {
      saving = false;
    }
  }
</script>

<Modal title="Add comment" onclose={cancel}>
  <textarea
    aria-label="Comment"
    rows="4"
    readonly={saving}
    bind:value={() => text, (value) => drafts.set(itemId, value)}
  ></textarea>
  {#if failed}
    <Notice tone="error" message="Comment not saved" />
  {/if}
  {#snippet footer()}
    <Button label="Discard" tone="danger" disabled={saving || !text} onclick={discard} />
    <Button label="Cancel" disabled={saving} onclick={cancel} />
    <Button
      label="Save"
      tone="info"
      surface="solid"
      disabled={saving || !text.trim()}
      onclick={submit}
    />
  {/snippet}
</Modal>
```

This editor keeps the text on screen while it saves. In a chat box, which
empties as soon as the user sends, use `drafts.send` instead.

`Drafts` treats empty text as no draft. An editor that opens with saved text
needs a codec whose `isEmpty` returns `false`, or clearing the field brings the
saved text back.

## Selected rows

```ts
const hasSelection = $derived(selected.size > 0);

$effect(() => {
  if (!hasSelection) return;
  return escapeLayer(() => selected.clear(), listEl);
});
```

Here `selected` is a `SvelteSet` and `listEl` is the list's element. Depend on
`hasSelection`, not `selected.size`. Otherwise each change to the selection
adds the layer again, above a dialog that opened after it.

## Terminal apps

In a TUI, Escape means back or cancel and never quits. A TUI that can't
keep a draft asks before it discards typed text.

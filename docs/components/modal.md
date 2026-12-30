# Modal

Dialog primitive: overlay + panel + header + scrollable body + optional footer.
Consolidates the `.modal-overlay`/`.modal-panel` pattern shared by both apps.

Render it conditionally — the parent owns the open state:

```svelte
<script lang="ts">
  import { Button, Modal } from "@kenn-io/kit-ui";

  let open = $state(false);
</script>

{#if open}
  <Modal title="Delete session" onclose={() => (open = false)}>
    <p>This cannot be undone.</p>
    {#snippet footer()}
      <Button label="Cancel" onclick={() => (open = false)} />
      <Button label="Delete" tone="danger" surface="solid" onclick={confirm} />
    {/snippet}
  </Modal>
{/if}
```

`onclose` fires on Escape, overlay click (unless disabled), and the X button.
Escape reaches only the layer that opened last, so a modal opened over a
drawer or an open menu closes first, even when it is rendered inside the
drawer. An Escape that cancels an input method's candidate list closes
nothing. An overlay click works the same way: when a dropdown, menu or
suggestion list is open in the dialog, the first click closes only that, and
what was typed stays. The second click of a double-click does not close the
dialog, so a double-click on the button that opens it leaves it open.
For a dialog with typed text or a save in progress, follow
[the Escape rule](../escape.md).
While the dialog is open, the shortcuts that the app registered with
[`appShortcuts`](command-palette.md#shortcut-system-utilsshortcuts) are
paused, so a key cannot act on the page behind it. For shortcuts of the dialog
itself, register them with a `scope` and push that scope in the `onMount` of a
component inside or around the dialog. Set `pauseShortcuts={false}` to keep the
app's shortcuts on. An app with its own `keydown` listener or its own shortcut
manager has to pause those itself.
The X shows only when there is no `footer`: a footer carries its own way out,
such as Cancel, and a dialog should not offer two controls that do the same
thing. Pass `closable` to override.

When the title says everything, leave the body out; the dialog is then the
header and the footer. A body whose content is all conditional, such as an
error message that has not happened, renders no empty band either, also with
several conditions one after the other.
Set `closeLabel` when the default English close-button label is not appropriate,
including localized interfaces.

## Accessibility

The panel is `role="dialog"` + `aria-modal="true"`, named by `ariaLabel`
(falling back to `title`). While open, the shared `trapFocus` behavior
(exported from the package root for custom overlays) provides:

- **Initial focus**: the first `[autofocus]` descendant, else the panel
  itself — add `autofocus` to the primary control when it helps.
- **Focus trap**: Tab / Shift+Tab cycle inside the panel. When the focused
  control is removed, such as a "Next" button that the next step replaces, the
  panel takes the focus, and Tab goes on from where the control was. If the app
  focuses something itself, that stays focused.
- **Scroll keys**: while the panel itself has the focus, the arrow keys, Page
  Up, Page Down, Home, End and Space scroll the body, so a long text can be
  read without pressing Tab first.
- **Focus restoration**: the previously focused element regains focus on
  close. If that element is gone or can no longer take focus, focus goes to
  the nearest control left where it was: when confirming a delete removes
  the row whose button opened the dialog, focus lands on the next remaining
  row's button, or the previous one's when no row follows. This holds when
  the delete also removes the rows beside it. If the app moved
  focus somewhere else while closing, the dialog leaves it there, unless the
  same update removes that element too. The page does not scroll
  back to the element that had the focus, but it does scroll to one that
  takes its place.
- **Scroll lock**: body scrolling is locked while any modal surface is open
  (re-entrant across stacked surfaces). Where scrollbars take up space, the
  page keeps the width of its scrollbar free, so it does not move sideways.
  Elements with `position: fixed` that are placed from the right edge still
  move.

The overlay does not use `inert` on the rest of the page; screen-reader
virtual cursors rely on `aria-modal` support (all evergreen browsers).

## Surface

The panel is a transient floating surface, like a popover: `--bg-modal`
fill, `--border-popover` edge, `--shadow-lg`. In light these equal the plain
surface and default border. In dark the panel keeps the plain surface,
since the scrim already sets it apart, and takes the lighter popover edge.
Popovers keep their lighter fill. `--bg-surface-hover` inside the panel
steps up from it so hover still lightens. A toned header band mixes its tint
over the panel's fill. An app that sets `--border-modal`
gives the frame, the header band's edge, and the footer rule their own
edge; otherwise they follow `--border-popover`.

## Props

| Prop                  | Type                                                        | Default                            | Notes                                                                                                                                                                                                                                                                                                                     |
| --------------------- | ----------------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `title`               | `string`                                                    | —                                  | Header text; header renders if `title` or `closable`                                                                                                                                                                                                                                                                      |
| `tone`                | `"neutral" \| "info" \| "success" \| "warning" \| "danger"` | `"neutral"`                        | Header accent: neutral is a plain inset band; the others tint the band, the title, and the band's entire border area — top, side edges, and the divider below — with the semantic accent, so the band never sits against a grey line (pick the tone matching the primary action — e.g. `danger` for destructive confirms) |
| `onclose`             | `() => void`                                                | —                                  | Dismiss callback                                                                                                                                                                                                                                                                                                          |
| `closable`            | `boolean`                                                   | `!footer`                          | Show the X button                                                                                                                                                                                                                                                                                                         |
| `closeLabel`          | `string`                                                    | `"Close"`                          | Accessible label for the X button; localize this in non-English interfaces                                                                                                                                                                                                                                                |
| `closeOnOverlayClick` | `boolean`                                                   | `true`                             |                                                                                                                                                                                                                                                                                                                           |
| `pauseShortcuts`      | `boolean`                                                   | `true`                             | Suspend the app's `appShortcuts` while the dialog is open                                                                                                                                                                                                                                                                 |
| `width`               | `string`                                                    | `"auto"`                           |                                                                                                                                                                                                                                                                                                                           |
| `maxWidth`            | `string`                                                    | `"min(480px, calc(100vw - 32px))"` |                                                                                                                                                                                                                                                                                                                           |
| `maxHeight`           | `string`                                                    | `"calc(100svh - 64px)"`            | Cap on the panel's height. svh, not vh: on a phone `100vh` is the height the page gets when the URL bar is hidden, so a panel capped with it can be taller than the screen and the footer is what goes. dvh would resize the dialog as the bar hides and reappears                                                        |
| `ariaLabel`           | `string`                                                    | `title`                            | For dialogs without a title                                                                                                                                                                                                                                                                                               |
| `children`            | `Snippet`                                                   | —                                  | Body content                                                                                                                                                                                                                                                                                                              |
| `footer`              | `Snippet`                                                   | —                                  | Right-aligned action row; wraps when narrower than its contents                                                                                                                                                                                                                                                           |

A leading status with `margin-right: auto` stays left-aligned when it wraps onto its own line.
The footer wraps only its direct children: when you group actions in one
wrapper, give that wrapper `flex-wrap: wrap`, as the demo does, so its buttons
wrap too.

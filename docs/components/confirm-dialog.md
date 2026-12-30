# ConfirmDialog

Asks one yes-or-no question before an action: delete, discard, stop, merge. It
is a [Modal](modal.md) with a cancel button and a confirm button. For a form,
or for more than two answers, use Modal.

```svelte
<ConfirmDialog
  open={deleting !== undefined}
  title="Delete preset?"
  message={`Delete the preset ‘${deleting?.name}’?`}
  hint="The repositories stay selected."
  confirmLabel="Delete preset"
  busyLabel="Deleting preset"
  busy={pending}
  error={failure}
  onconfirm={deletePreset}
  oncancel={() => (deleting = undefined)}
/>
```

The parent owns `open`. Neither answer closes the dialog by itself, so it can
stay open while a request runs and show why it failed.

## Escape and cancel

The dialog follows [the Escape rule](../escape.md):

- Escape, a click on the backdrop and the cancel button all call `oncancel`.
  Escape never confirms.
- While `busy`, all three do nothing, and so does the confirm button. Escape
  does not reach the layer below either.
- To protect typed text, ask before discarding it and name both answers:
  `confirmLabel="Discard"` and `cancelLabel="Keep editing"`. `oncancel` must
  keep the text.

## Keyboard

Focus starts on the cancel button, so Enter gives the safe answer. A field with
`autofocus` in `children` takes focus instead. While `busy`, the buttons keep
focus. On close, focus returns as [Modal](modal.md#accessibility) describes.

The app's `appShortcuts` are [paused](modal.md) while the dialog is open.

A key held down counts once. Holding Enter on the button that opens the dialog
does not answer it, and holding Enter on the confirm button does not answer a
second question shown in the same dialog. The click event is passed to
`onconfirm`; check `event.detail > 1` to ignore a double-click there.

## Props

| Prop              | Type                              | Default        | Notes                                                                                              |
| ----------------- | --------------------------------- | -------------- | -------------------------------------------------------------------------------------------------- |
| `open`            | `boolean`                         | required       |                                                                                                    |
| `title`           | `string`                          | required       | The question; also the accessible name                                                             |
| `message`         | `string`                          | —              | What will happen. Leave it out when the title says it all                                          |
| `hint`            | `string`                          | —              | Quieter line below, such as what stays unchanged                                                   |
| `error`           | `string`                          | —              | Why the last attempt failed; announced as an alert                                                 |
| `confirmLabel`    | `string`                          | required       | Names the action, such as "Delete token"                                                           |
| `cancelLabel`     | `string`                          | `"Cancel"`     |                                                                                                    |
| `tone`            | `"danger" \| "warning" \| "info"` | `"danger"`     | Header accent and confirm button. `warning` tints the header; its confirm button is the danger one |
| `busy`            | `boolean`                         | `false`        | The action is running                                                                              |
| `busyLabel`       | `string`                          | `confirmLabel` | Accessible name of the confirm button while busy                                                   |
| `confirmDisabled` | `boolean`                         | `false`        | Holds the confirm button until the choices in `children` are complete                              |
| `maxWidth`        | `string`                          | Modal's        |                                                                                                    |
| `onconfirm`       | `(event: MouseEvent) => void`     | required       |                                                                                                    |
| `oncancel`        | `() => void`                      | required       |                                                                                                    |
| `children`        | `Snippet`                         | —              | Details or choices, between the message and the hint                                               |

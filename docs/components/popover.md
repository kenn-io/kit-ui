# Popover

A small panel anchored to the control that opens it: display options, details,
a short form. For a list of actions use [Menu](menu.md); to pick a value use
SelectDropdown, [Typeahead](typeahead.md) or
[FilterDropdown](filter-dropdown.md).

```svelte
<Popover ariaLabel="Display options" align="end">
  {#snippet trigger({ toggle })}
    <Button label="Display" onclick={toggle} />
  {/snippet}
  {#snippet children({ close })}
    <Toggle bind:checked={compact} label="Compact rows" />
    <Button label="Done" onclick={close} />
  {/snippet}
</Popover>
```

Bind `open` to open or close it from outside, for example when the page it
belongs to is hidden.

## Closing

- Escape closes the popover when it is the newest open layer, and focus returns
  to the trigger. A dialog or a dropdown opened from the panel closes first.
- A press outside closes it, and focus goes where the press puts it.
- `close`, or setting `open`, returns focus to the trigger if it was in the
  panel.

**Closing removes the panel, so keep typed text outside it.** Hold the value in
the component that renders the Popover, or in a draft store, and the text is
there when the popover opens again. Throw it away only from an explicit
Discard, as [the Escape rule](../escape.md) says.

Set `busy` while a save started in the panel is running. Escape, a press
outside and the trigger then leave the popover open. Your code still closes it
when the save is done.

Render a dialog that the panel opens inside `children`. A press in a dialog
rendered elsewhere counts as a press outside, and closes the popover.

## Focus

Opening moves focus to the first field with `autofocus` in the panel, or else
to the panel itself. The first button or link in `trigger` gets
`aria-haspopup`, `aria-expanded` and `aria-controls`, so do not set those
yourself.

## `portal`

The panel is `position: fixed` and normally renders next to its trigger. That
is wrong when a parent of the trigger has a `transform`, or sits in a stacking
context that something else covers, such as a toolbar beside a terminal. With
`portal` the panel renders at the end of the page, or at the end of the dialog
or popover around it. It is a fixed choice for the layout: a change while the
popover is open is not supported. Tab past either end of the panel then returns to the
trigger.

## Height

The panel scrolls when it is taller than 80% of the window. A `max-height` in
the `class` you pass replaces that limit. A fixed one can reach past the edge
of a short window, so combine it with `--kit-popover-max-height`, which holds
the default limit:

```css
:global(.repo-picker-panel) {
  max-height: min(320px, var(--kit-popover-max-height));
}
```

## Props

| Prop           | Type                                 | Default                            | Notes                                                      |
| -------------- | ------------------------------------ | ---------------------------------- | ---------------------------------------------------------- |
| `open`         | `boolean`                            | `false`                            | Bindable                                                   |
| `ariaLabel`    | `string`                             | required                           | Names the panel, a `role="dialog"`                         |
| `align`        | `"start" \| "center" \| "end"`       | `"start"`                          | Which edge of the trigger the panel lines up with          |
| `placement`    | `"auto" \| "below" \| "above"`       | `"auto"`                           | `auto` opens below and flips above when there is no room   |
| `busy`         | `boolean`                            | `false`                            | Keep the popover open while a save runs                    |
| `portal`       | `boolean`                            | `false`                            | See above                                                  |
| `padding`      | `"none" \| "md"`                     | `"md"`                             | `none` for lists that reach the edge                       |
| `width`        | `string`                             | `"max-content"`                    |                                                            |
| `maxWidth`     | `string`                             | `"min(320px, calc(100vw - 16px))"` |                                                            |
| `class`        | `string`                             | —                                  | On the panel. See [Height](#height)                        |
| `onopenchange` | `(open: boolean) => void`            | —                                  | Called when the popover itself opens or closes             |
| `trigger`      | `Snippet<[{ open, toggle, close }]>` | required                           |                                                            |
| `children`     | `Snippet<[{ close }]>`               | required                           | The panel scrolls when it is taller than the window allows |

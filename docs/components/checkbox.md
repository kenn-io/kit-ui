# Checkbox

Forge's `TreeCheckbox` recipe, consolidated: a 16px drawn box layered
over a real focusable `<input type="checkbox">`, accent-blue fill, and a
surface-colored SVG check (the solid-button ink discipline, so it clears
contrast in both modes). Unlike the original, the input is keyboard
focusable and carries the shared focus ring on the drawn box.

```svelte
<script lang="ts">
  import { Checkbox } from "@kenn-io/kit-ui";

  let subscribed = $state(false);
</script>

<Checkbox bind:checked={subscribed} label="Subscribe to run alerts" />
```

## Props

- `checked` — bindable boolean.
- `indeterminate` — draws the tri-state dash for "some children selected"
  parents. Purely visual on top of `checked`; the consumer owns the state
  (toggling the parent resolves it), mirroring TreeCheckbox's controlled
  tri-state.
- `label` — plain-text label after the box; `children` renders rich label
  content instead (both live in the wrapping `<label>`, so the whole row
  toggles). Don't put links or buttons in the label — nested interactive
  content inside a `<label>` is invalid.
- Form contract: `name`, `value` (submitted when checked, native default
  "on"), `required` (native constraint validation), `id` — the underlying
  element is a real `<input type="checkbox">`, so submission, validation,
  and form association via the surrounding `<form>` behave natively.
- `disabled`, `busy` (see [While a change is saved](#while-a-change-is-saved)), `ariaLabel` (for boxes with no visible label),
  `ariaDescribedby` (hint/error text), `onchange(checked)`, `class`.

## Changes that can fail

A checkbox moves as soon as it is pressed. To show only what the app has saved,
bind it to the saved value with a [function binding](https://svelte.dev/docs/svelte/bind#Function-bindings):

```svelte
<Checkbox bind:checked={() => digest, save} label="Weekly digest" />
```

`save` stores the new value in `digest` when the save succeeds. Until then, and
after a failed save, the checkbox shows the old value, so one press tries again.

To show the new value while it is being saved, bind the state and go back to
the last saved value when the save fails:

```svelte
<script lang="ts">
  let digest = $state(false);
  let saved = false;
</script>

<Checkbox
  bind:checked={digest}
  label="Weekly digest"
  onchange={async (next) => {
    if (await save(next)) saved = next;
    else digest = saved;
  }}
/>
```

A checkbox that is not bound keeps the change until the app passes a different
value.

## While a change is saved

Set `busy` while the app saves a change. The checkbox keeps its look and the
keyboard focus, and ignores presses. `disabled` would drop the focus, so the next
key would do nothing or scroll the page. `busy` wins over `disabled`.

```svelte
<Checkbox bind:checked={() => digest, save} busy={saving} label="Weekly digest" />
```

## Form reset

Resetting the surrounding form also updates the bound value, except inside a
shadow root: there the checkbox goes back but the value does not. Read the form
data there.

## Focus

The input is invisible, so keyboard focus is delegated: the drawn box
carries `outline: var(--focus-ring)`, and under high contrast the ring
widens to 3px/2px offset to mirror the global `:focus-visible` rule.

## Theming

The box follows the identity tokens: radius is `min(var(--radius-sm), 5px)`
(capped so pebble's 10px corners can't blob a 16px box; zero in
terminal/zine), edge is `max(1.5px, var(--border-width))`, the check stroke
follows `--icon-stroke`, and the fill/press/motion use the shared accent,
`--press-transform`, and easing tokens.

## Related

`Toggle` (on/off switch) for boolean settings; `FilterDropdown` for
multi-select option lists (it draws its own row checks).

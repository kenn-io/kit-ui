# Toggle

The on/off switch from Forge's diff toolbar, consolidated: a 36×20
track with a 16px knob on a 2px inset and 16px of travel, accent-blue when
on. Built on a real `<input type="checkbox" role="switch">` so it carries
form semantics, `bind:checked`, and the shared focus ring (drawn on the
track).

```svelte
<script lang="ts">
  import { Toggle } from "@kenn-io/kit-ui";

  let notifications = $state(true);
</script>

<Toggle bind:checked={notifications} label="Desktop notifications" />
```

## Props

- `checked` — bindable boolean.
- `label` — plain-text label after the switch; `children` for rich content.
  For label-left settings rows (SettingsLayout), keep the row layout in the
  app and pass a bare `<Toggle ariaLabel="…">` on the right.
- Form contract: `name` + `value` submit natively when on, `required`
  blocks submission while off (the element is a real checkbox input with
  `role="switch"`, so constraint validation and form association via the
  surrounding `<form>` behave natively).
- `disabled`, `busy` (see [While a change is saved](#while-a-change-is-saved)), `id`, `ariaLabel`, `ariaDescribedby`, `onchange(checked)`,
  `class`.

## Changes that can fail

A switch moves as soon as it is pressed. To show only what the app has saved,
bind it to the saved value with a [function binding](https://svelte.dev/docs/svelte/bind#Function-bindings):

```svelte
<Toggle bind:checked={() => paused, save} label="Pause reviews" />
```

`save` stores the new value in `paused` when the save succeeds. Until then, and
after a failed save, the switch shows the old value, so one press tries again.

To show the new value while it is being saved, bind the state and go back to
the last saved value when the save fails:

```svelte
<script lang="ts">
  let paused = $state(false);
  let saved = false;
</script>

<Toggle
  bind:checked={paused}
  label="Pause reviews"
  onchange={async (next) => {
    if (await save(next)) saved = next;
    else paused = saved;
  }}
/>
```

A switch that is not bound keeps the change until the app passes a different value.

## While a change is saved

Set `busy` while the app saves a change. The switch keeps its look and the
keyboard focus, and ignores presses. `disabled` would drop the focus, so the next
key would do nothing or scroll the page. `busy` wins over `disabled`.

```svelte
<Toggle bind:checked={() => paused, save} busy={saving} label="Pause reviews" />
```

## Form reset

Resetting the surrounding form also updates the bound value, except inside a
shadow root: there the toggle goes back but the value does not. Read the form
data there.

## States

Hover deepens the track (ink-mixed off, shaded accent on); pressing
stretches the knob along its travel (iOS-style); keyboard focus is
delegated to the drawn track (`--focus-ring`, widened under high
contrast); disabled dims via `--opacity-disabled`.

## Checkbox or Toggle?

Toggle for settings that take effect immediately (notifications on/off);
Checkbox for selections that are submitted or aggregated (include this
file, accept terms, tri-state parents).

## Theming

Track corners follow `--radius-toggle` (999px pill by default; square in
terminal/zine, 2px in graphite) and the knob follows `--radius-dot`, so
the switch squares up with the rest of a print/teletype identity. Motion
uses `--transition-fast` + `--transition-ease` — terminal's `steps(1)`
makes the knob jump, pebble's ease-out-expo makes it settle. The knob
stays white in both modes on purpose (it must read against the off-track
and every theme's accent); `--kit-toggle-knob` is the override hook.

## Related

`Checkbox` for submitted selections; `SegmentedControl` when the choice
has more than two values; `ThemeToggle` is the app-chrome theme switcher,
not a general control.

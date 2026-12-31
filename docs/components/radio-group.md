# RadioGroup

A short list of mutually exclusive choices for forms and dialogs: a
`<fieldset>` whose `<legend>` names the group, then one option per line.
Each option is a real `<input type="radio">` under a drawn mark that
follows [Checkbox](checkbox.md)'s recipe (16px, same edge, fill, hover,
press, focus ring, and disabled dimming), drawn round with a
surface-colored centre dot when chosen.

```svelte
<script lang="ts">
  import { RadioGroup } from "@kenn-io/kit-ui";

  let channel = $state("stable");
</script>

<RadioGroup
  legend="Update channel"
  options={[
    { value: "stable", label: "Stable" },
    { value: "beta", label: "Beta" },
    { value: "nightly", label: "Nightly" },
  ]}
  bind:value={channel}
/>
```

## Props

| Prop              | Type                                   | Default     | Notes                                                                                                                                                                        |
| ----------------- | -------------------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `options`         | `RadioGroupOption[]`                   | required    | `{ value, label, disabled? }`                                                                                                                                                |
| `legend`          | `string`                               | required    | The group's visible name, rendered as the legend                                                                                                                             |
| `value`           | `string \| undefined`                  | `undefined` | Bindable. `undefined` leaves every option unchosen                                                                                                                           |
| `onchange`        | `(value: string \| undefined) => void` | —           | Called with the newly chosen value; choosing the current option again does not call it. A form reset calls it too (see below)                                                |
| `name`            | `string`                               | unique id   | Shared input name. Set it when the group submits with a `<form>`. An empty name counts as not set                                                                            |
| `required`        | `boolean`                              | `false`     | Native constraint validation: the form won't submit with no choice. The group shows no marker, so say "required" in the legend or in hint text linked with `ariaDescribedby` |
| `disabled`        | `boolean`                              | `false`     | Disables every option and dims the group, legend included                                                                                                                    |
| `busy`            | `boolean`                              | `false`     | A change is being saved; see [While a change is saved](#while-a-change-is-saved)                                                                                             |
| `id`              | `string`                               | —           | Id of the fieldset                                                                                                                                                           |
| `ariaDescribedby` | `string`                               | —           | Points the fieldset at hint or error text                                                                                                                                    |
| `class`           | `string`                               | `""`        |                                                                                                                                                                              |

`option.disabled` disables one option and dims it.

## While a change is saved

Set `busy` while the app saves a change. The group keeps its look and the
keyboard focus, and ignores presses. `disabled` would drop the focus, so the next
key would do nothing or scroll the page. `busy` wins over `disabled`.

```svelte
<RadioGroup legend="Update channel" {options} bind:value={() => channel, save} busy={saving} />
```

## Form reset

The value at mount is the group's default. Resetting the surrounding form
returns the radios to it, as the `checked` attribute does for native
radios, then updates the bound `value` and calls `onchange`. A group that
started with no choice resets to `undefined`. The value follows a moment
after the reset, so code that submits in the same step should read the form
data instead. A group that is moved into another form after it appeared still
follows the first one.

## Keyboard

The inputs are native radios sharing one `name`, so the browser supplies
the keyboard model: Tab enters the group at the chosen option (or the
first one when nothing is chosen), the arrow keys move the choice and
skip disabled options, and Space chooses the focused option.

The invisible input is stretched over the whole label as the hit target,
so the label text, the mark, and test drivers' clicks all land on it.

## Focus

As in Checkbox, the drawn mark carries `outline: var(--focus-ring)`, and
under high contrast the ring widens to 3px with a 2px offset to mirror the
global `:focus-visible` rule.

## When to use

Use RadioGroup for 2–4 exclusive choices inside a form or dialog, where
each option deserves its own line. For a compact inline view switcher use
[SegmentedControl](segmented-control.md); for longer lists use
[SelectDropdown](select-dropdown.md); for a single on/off choice use
[Checkbox](checkbox.md) or [Toggle](toggle.md).

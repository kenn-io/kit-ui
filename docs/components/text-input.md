# TextInput / SearchInput

The bordered text-field primitives. `TextInput` is the base: a wrapper that
carries all chrome (border, focus, invalid state) around a chromeless input,
sized to the shared toolbar control heights. `SearchInput` is TextInput
preconfigured for filtering: search-icon prefix, a clear button that appears
with content, and an optional shortcut hint while empty. For numbers, use
[`NumberInput`](number-input.md), another TextInput preset.

```svelte
<script lang="ts">
  import { SearchInput, TextInput } from "@kenn-io/kit-ui";

  let name = $state("");
  let query = $state("");
</script>

<TextInput bind:value={name} placeholder="Display name" />
<SearchInput bind:value={query} keys={["⌘", "K"]} block />
```

## TextInput props

| Prop                                                                                   | Type                                                            | Default  | Notes                                                                                                                                        |
| -------------------------------------------------------------------------------------- | --------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `value`                                                                                | `string` (bindable)                                             | `""`     |                                                                                                                                              |
| `type`                                                                                 | `"text" \| "search" \| "email" \| "url" \| "password" \| "tel"` | `"text"` | Text-like types only; date/checkbox/etc. keep native chrome elsewhere                                                                        |
| `placeholder`                                                                          | `string`                                                        | —        |                                                                                                                                              |
| `size`                                                                                 | `"sm" \| "md" \| "lg"`                                          | `"md"`   | 24px / 28px toolbar controls; 36px-minimum `lg` form control                                                                                 |
| `invalid`                                                                              | `boolean`                                                       | `false`  | Red border + `aria-invalid`                                                                                                                  |
| `disabled` / `readonly` / `required`                                                   | `boolean`                                                       | `false`  | Forwarded to the native input                                                                                                                |
| `block`                                                                                | `boolean`                                                       | `false`  | Stretch to container width (default is a 180px inline field)                                                                                 |
| `id` / `name`                                                                          | `string`                                                        | —        | For `<label for>` / forms                                                                                                                    |
| `ariaLabel`                                                                            | `string`                                                        | —        | Required in spirit when no `<label>` is associated                                                                                           |
| `autofocus`                                                                            | `boolean`                                                       | `false`  | Focus on mount                                                                                                                               |
| `autocomplete`                                                                         | `string`                                                        | —        |                                                                                                                                              |
| `role` / `ariaExpanded` / `ariaControls` / `ariaActivedescendant` / `ariaAutocomplete` | combobox wiring                                                 | —        | For fields that drive a listbox (CommandPalette): `role="combobox"` plus pointers at the list and highlighted option                         |
| `role="spinbutton"` / `ariaValuenow` / `ariaValuemin` / `ariaValuemax`                 | numeric wiring                                                  | —        | What `NumberInput` uses; prefer that component over wiring a spinbutton by hand                                                              |
| `inputmode`                                                                            | `string`                                                        | —        | Touch keyboard hint, e.g. `"decimal"`                                                                                                        |
| `oninput` / `onchange`                                                                 | `(value: string) => void`                                       | —        | Called with the new value                                                                                                                    |
| `onaccept`                                                                             | `(value: string) => void`                                       | —        | Like `oninput`, but waits while an input method composes a word                                                                              |
| `onkeydown`                                                                            | `(event: KeyboardEvent) => void`                                | —        |                                                                                                                                              |
| `onfocus`                                                                              | `() => void`                                                    | —        | Called when the control gains focus                                                                                                          |
| `onblur`                                                                               | `() => void`                                                    | —        | Called when the control loses focus                                                                                                          |
| `onbeforeinput`                                                                        | `(event: InputEvent) => void`                                   | —        | Runs before an edit lands; `preventDefault()` rejects it                                                                                     |
| `ariaDescribedby`                                                                      | `string`                                                        | —        | Connects supporting or error text to the native input                                                                                        |
| `prefix` / `suffix`                                                                    | `Snippet`                                                       | —        | Adornments inside the border (icon, unit, kbd, button). Interactive suffix actions must handle `disabled` themselves — the wrapper only dims |
| `inputEl`                                                                              | `HTMLInputElement` (bindable)                                   | —        | The underlying input, for focus management                                                                                                   |
| `class`                                                                                | `string`                                                        | `""`     |                                                                                                                                              |

Focus renders as an `--accent-blue` border, while invalid renders as
`--accent-red`; both follow the FindBar card convention. Keyboard focus draws
`--focus-ring` over the wrapper's border, so the field shows one ring rather
than a border plus a second ring outside it; an invalid field's ring stays
`--accent-red`. Browsers without `:has()` keep an input-level or native
outline fallback. The native webkit search-cancel button
is suppressed — the wrapper owns the clear affordance.

`FormField` composes the `lg` size with a persistent label and accessible
error message. Large inputs and buttons share a 36px minimum height and grow
with the user's type size. Use `TextInput` directly when the surrounding form
owns those elements.

## Form reset and server rendering

The value at mount is the field's default, as the `value` attribute is for a
native input. Resetting the surrounding form returns the field to it, updates
the bound `value` and calls `oninput`. This also holds for `SearchInput`,
[`NumberInput`](number-input.md) and [`ColorInput`](color-input.md), which
calls `onchange` instead.

Text typed into a server-rendered field before the page's code has loaded stays
in the field, updates the bound `value` and calls `oninput` on hydration. If
the user has already left the field, `onchange` is not called for that edit.

Use `onaccept` for searches that cost time or money. The bound `value` and
`oninput` still follow every edit. Canceling a word reports the text left in
the box. On phone keyboards that compose English, `onaccept` fires once per word.

## SearchInput props

Forwarded from TextInput: `value`, `placeholder`, `size`, `invalid`,
`disabled`, `readonly`, `block`, `autofocus`, `id`, `name`, `ariaLabel`
(default `"Search"`), the combobox wiring props (`role`, `ariaExpanded`,
`ariaControls`, `ariaActivedescendant`, `ariaAutocomplete`), `oninput`, `onaccept`,
`onchange`, `onkeydown`. (`type`, `prefix`, and `suffix` are owned by
SearchInput.) Plus:

| Prop         | Type         | Default          | Notes                                                 |
| ------------ | ------------ | ---------------- | ----------------------------------------------------- |
| `keys`       | `string[]`   | —                | Separate keycaps shown while empty, e.g. `["⌘", "K"]` |
| `onclear`    | `() => void` | —                | After the clear button or Escape empties the field    |
| `clearLabel` | `string`     | `"Clear search"` | Clear button label                                    |

Clearing behavior: the clear button only renders with content on an
enabled, non-readonly field (disabled fields can't be mutated through it),
and clearing — by click or Escape — returns focus to the input so keyboard
users aren't dropped when the button unmounts. Escape **stops propagation
only when it actually clears** — a search-in-modal clears before the
modal's Escape-to-close fires and a second Escape reaches the modal, while
a readonly/disabled/empty field passes Escape straight through. An Escape
that cancels an input method's composition leaves the text in place but
still stops propagation, so the modal stays open. `inputEl`
is bindable for app shortcut handlers that focus the field.

## Where NOT to use it

- `FindBar`, `Typeahead`, `SelectDropdown` keep their own inputs — they're
  comboboxes/cards with their own ARIA wiring and chrome ownership.
- `DateRangePicker`'s custom tab uses native `type="date"` inputs (native
  pickers beat styled text fields for dates).
- `FilterDropdown`'s search box uses `SearchInput` internally (`size="sm"
  block`).

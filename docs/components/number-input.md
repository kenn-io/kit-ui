# NumberInput

A numeric field built on `TextInput`, so it has the same sizes, border,
sunken fill, focus ring, and invalid and disabled states. The bound value
is a `number`, or `null` while the field is empty; it is never a string.

```svelte
<script lang="ts">
  import { NumberInput } from "@kenn-io/kit-ui";

  let timeout = $state<number | null>(30);
  let ratio = $state<number | null>(0.5);
</script>

<label for="timeout">Timeout in seconds</label>
<NumberInput id="timeout" bind:value={timeout} min={1} max={3600} invalid={timeout === null}>
  {#snippet suffix()}sec{/snippet}
</NumberInput>

<NumberInput bind:value={ratio} min={0} max={1} step={0.1} ariaLabel="Ratio" />

<!-- Shows and accepts "0,5" -->
<NumberInput bind:value={ratio} min={0} max={1} step={0.1} locale="de-DE" ariaLabel="Ratio" />
```

## Props

| Prop                                 | Type                              | Default                                             | Notes                                                                                                                                                                                                                   |
| ------------------------------------ | --------------------------------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `value`                              | `number \| null` (bindable)       | `null`                                              | `null` while the field holds no digits                                                                                                                                                                                  |
| `min` / `max`                        | `number`                          | —                                                   | Arrow keys stay inside the range; leaving the field clamps a typed value into it. A `min` of 0 or more blocks the minus key                                                                                             |
| `step`                               | `number`                          | `1`                                                 | Arrow-key increment and the grid it snaps to, anchored at `min`. Must be positive                                                                                                                                       |
| `locale`                             | `string`                          | browser's locale                                    | Hyphenated BCP 47 language tag whose decimal separator the field shows and accepts, such as `"de-DE"` for `0,5`. A malformed tag such as `"en_US"` throws. See Decimal separator                                        |
| `placeholder`                        | `string`                          | —                                                   |                                                                                                                                                                                                                         |
| `size`                               | `"sm" \| "md" \| "lg"`            | `"md"`                                              | Same heights as TextInput                                                                                                                                                                                               |
| `invalid`                            | `boolean`                         | `false`                                             | Red border + `aria-invalid`. The field does not set it on its own: the consumer decides what is invalid                                                                                                                 |
| `disabled` / `readonly` / `required` | `boolean`                         | `false`                                             | A read-only field ignores the arrow keys and keeps its value as given, even out of range. A required field also fails form validation while it holds text that is not a number yet, such as a lone `-`                  |
| `requiredMessage`                    | `string`                          | `"Enter a number."`                                 | Validation message for that case. An empty required field uses the browser's own message                                                                                                                                |
| `minMessage` / `maxMessage`          | `string`                          | `"Enter {min} or more."` / `"Enter {max} or less."` | Validation message while the typed number is out of range, so a form saved from a keyboard shortcut is not submitted with it                                                                                            |
| `block`                              | `boolean`                         | `false`                                             | Stretch to container width                                                                                                                                                                                              |
| `id` / `name`                        | `string`                          | —                                                   | For `<label for>` / forms                                                                                                                                                                                               |
| `ariaLabel` / `ariaDescribedby`      | `string`                          | —                                                   | Name the unit in the label: the `suffix` text is not part of the accessible name                                                                                                                                        |
| `autofocus`                          | `boolean`                         | `false`                                             | Focus on mount                                                                                                                                                                                                          |
| `oninput`                            | `(value: number \| null) => void` | —                                                   | Each time typing or an arrow key changes the number (not on keystrokes that leave it unchanged, such as a trailing `.`). A handler may correct the value, such as capping it; the field then shows the corrected number |
| `onchange`                           | `(value: number \| null) => void` | —                                                   | When a change is committed: each arrow step that changes the number, and blur or Enter when the number differs from the one on focus                                                                                    |
| `onkeydown`                          | `(event: KeyboardEvent) => void`  | —                                                   | Runs first; calling `preventDefault()` skips the field's own arrow and Enter handling                                                                                                                                   |
| `onblur`                             | `() => void`                      | —                                                   | After the blur commit                                                                                                                                                                                                   |
| `prefix` / `suffix`                  | `Snippet`                         | —                                                   | TextInput's adornments, e.g. a unit such as `sec` or `px` in `suffix`                                                                                                                                                   |
| `inputEl`                            | `HTMLInputElement` (bindable)     | —                                                   | The underlying input, for focus management                                                                                                                                                                              |
| `class`                              | `string`                          | `""`                                                | Added to the wrapper beside `kit-number-input`                                                                                                                                                                          |

## Behavior

- **Typing.** The field accepts digits, one leading minus sign when the
  range reaches below 0 (no `min`, or a negative one), and one decimal
  separator when `step`, `min` or `max` has decimal places. The default `step` of
  1 takes integers only. Whitespace around a pasted number is dropped. Any
  other edit, including a paste with grouping such as `1,000,000` or `1 2`,
  is rejected whole. Digits that a JavaScript number cannot hold are refused,
  since the value would no longer match them: numbers beyond
  `Number.MAX_SAFE_INTEGER`, and decimals with more than about 16 digits in
  all, so a pasted `3.14159265358979323846` is rejected. A larger value set
  from outside can still be shortened with Backspace.
- **Decimal separator.** The field shows and accepts the separator of
  `locale` (default: the browser's locale), taken from
  `Intl.NumberFormat`: `.` for `en-US`, `,` for `de-DE` and `fr-FR`. It is
  the separator the locale uses with ASCII digits, which the field always
  shows, so `ar-EG` gets `.`. A `.` is also accepted in every locale,
  because numbers copied from code, logs and other pages use it, and it is
  rewritten to the locale's separator as it lands: typing `0.5` in a
  `de-DE` field shows `0,5`. A consequence: a `de-DE` paste of `1.000`
  (one thousand with grouping) reads as 1. A `,` is never a separator in a
  `.` locale. The bound value is a JavaScript number either way. Numbers
  are shown without grouping separators or exponent form.
- **Arrow Up / Arrow Down** step by `step`. A value between grid points
  snaps to the next point in that direction, as native number inputs do.
  An empty field starts at `min` going up and `max` going down (0 when
  that bound is unset). The grid math is exact in decimal, so 0.1 steps
  land on 0.2 and 0.3, even on a grid anchored far from the value. When
  a grid point has no exact JavaScript number and would round to the
  current value, the arrow skips to the first point that changes it, so
  each press still moves the value. Stepping stays within
  `Number.MAX_SAFE_INTEGER` in either direction, an empty field
  included; a larger value set from outside moves to that limit on the
  first press toward zero.
- **Leaving the field** (blur, or Enter) clamps the number into
  `min`..`max` and rewrites in-progress text in its canonical form:
  `1.` (or `1,`) becomes `1`, `007` becomes `7`, and a lone `-` empties
  the field. Until then, a typed number outside the range fails form
  validation, so a shortcut that calls `requestSubmit()` cannot send it.
  A message that the app sets with `inputEl.setCustomValidity()` stays until
  the app clears it, with three exceptions: the field has one of its own to
  show, the text is the same as its own, or the number changes inside a
  disabled `<fieldset>`. The field shows the corrected number before
  `onchange` runs, so the handler can submit the form.
  Very small and very large values are written out in full (`0.0000001`,
  never `1e-7`), so they stay editable. A value the app sets while the
  field has focus replaces in-progress text the same way.
- **Composing keys do nothing.** Enter and the arrows pressed while an
  input method composes text neither commit nor step. They still reach
  `onkeydown`.
- **The wheel does nothing**, unlike a native number input that changes
  under a scrolling pointer.

## Implementation notes

The control is `<input type="text" role="spinbutton">` with
`aria-valuenow`, `aria-valuemin` and `aria-valuemax`, not
`type="number"`. A text input has no spinner buttons in any engine, keeps
the typed text readable so the filter can run before an edit lands, and
sizes exactly like TextInput. `inputmode` asks touch keyboards for digits
(`numeric`, or `decimal` when decimals are allowed). A field that takes
negatives uses the full keyboard, since iOS digit keypads have no minus
key.

`kit-ui-check` flags native `type="number"` inputs
(`hand-rolled-number-input`) and points at this component.

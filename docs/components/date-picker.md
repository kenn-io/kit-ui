# DatePicker

A single-date trigger and popover around [Calendar](calendar.md). Use it for
one date, such as a start date; use [DateRangePicker](date-range-picker.md)
for a span.

The component is controlled: hold the date as a `YYYY-MM-DD` string (or
`null` before one is chosen) and assign the value `onchange` receives.
Picking a day commits it and closes the popover. Escape and outside clicks
dismiss without changing the value. Each time it opens, the calendar shows
the chosen date's month, or today's month when no date is chosen, and focus
moves to the chosen day (or today). The
[calendar keys](calendar.md#keyboard) then move between days, and Enter
picks one.

```svelte
<script lang="ts">
  import { DatePicker } from "@kenn-io/kit-ui";
  let start = $state<string | null>("2026-09-07");
</script>

<DatePicker value={start} onchange={(date) => (start = date)} ariaLabel="Start date" />
```

## Typed dates

`textEntry` adds a text field above the calendar. It is off by default. When
it is on, the popover opens with focus in the field, except on touch devices,
where focus goes to the calendar so the on-screen keyboard stays closed.
As you type, the calendar shows the date the text means, and a line under
the field names it. Enter picks that date, the same as a click. Enter on text
that is not a date shows `noMatchLabel`. A date after `maxDate` is no match.

The field reads `today`, `yesterday`, `tomorrow`, `Friday`, `last Friday`,
`next Fri`, `Sep 10`, `10 Sep 2026`, `10-Sep-2026`, `10-Sep-26`, `Sep 10 '26`,
`2026-09-10`, `10/9` (in the locale's day and month order), `3 days ago`, and
`in 2 weeks`. Month and weekday names come from `locale`, and English names
always work. The field also reads a date as the browser writes it in that
language, such as `10. 9. 2026`, `4 de março de 2026` or `2026年9月10日`, so
the text of the picker's own button can be pasted. This does not cover other
calendars, as in Thai, or other digits than 0 to 9, as in Persian. Words such as `ago` and
`last` are English only.

```svelte
<DatePicker value={start} onchange={(date) => (start = date)} textEntry />
```

## Props

| Prop                                      | Type                     | Default                  | Purpose                                                 |
| ----------------------------------------- | ------------------------ | ------------------------ | ------------------------------------------------------- |
| `value`                                   | `string \| null`         | —                        | The chosen date (`YYYY-MM-DD`).                         |
| `onchange`                                | `(date: string) => void` | —                        | Called with the picked date.                            |
| `placeholder`                             | `string`                 | `"Choose a date"`        | Trigger text while no date is chosen.                   |
| `ariaLabel`                               | `string`                 | `"Date"`                 | Trigger accessible name; the chosen date is appended.   |
| `maxDate`                                 | `string \| null`         | `null`                   | Disables later days (`YYYY-MM-DD`).                     |
| `disabled`                                | `boolean`                | `false`                  | Disables the trigger.                                   |
| `align`                                   | `"left" \| "right"`      | `"left"`                 | Popover edge alignment.                                 |
| `block`                                   | `boolean`                | `false`                  | Stretches the trigger to its container.                 |
| `dialogLabel`                             | `string`                 | `"Select date"`          | Popover accessible name.                                |
| `locale`                                  | `string`                 | browser                  | BCP 47 tag for the trigger label and calendar.          |
| `textEntry`                               | `boolean`                | `false`                  | Adds the typed-date field.                              |
| `textEntryPlaceholder` / `textEntryLabel` | `string`                 | `"Type a date"`          | Field placeholder and accessible name.                  |
| `noMatchLabel`                            | `string`                 | `"No date matches that"` | Shown when Enter is pressed on text that is not a date. |
| `applyLabel`                              | `string`                 | `"Press Enter to pick"`  | Follows the typed date while Enter would pick it.       |

It also forwards Calendar's navigation labels (`previousMonthLabel`,
`nextMonthLabel`, and the rest of `CalendarNavLabels`).

Dates are local-timezone calendar days. The consumer decides how a
`YYYY-MM-DD` value maps to an instant.

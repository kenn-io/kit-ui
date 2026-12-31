# DateRangePicker

Date-range trigger + popover with three tabs: **Relative** (rolling "last N
days" pills), **Calendar** (a day/week/month period picked on an embedded
[Calendar](calendar.md) month grid — clicking a day selects the day/ISO
week/month containing it), and **Custom** (an explicit from/to span picked
with two clicks on the same embedded calendar: the first click starts the
range, the second completes it — an earlier second click swaps the ends — and
a From/To readout shows which endpoint the next click sets; only a complete
range commits). Ported from agentsview's shared `DateRangePicker`, decoupled
from its stores and i18n.

The component is controlled: you hold a `RangeSelection` and it calls
`onSelect` with a new one whenever a selection **commits** — relative pills
and calendar picks commit immediately; a custom range commits only on the
completing second click. Treat `selection` as replace-only (hold it in
`$state.raw` as below and assign a new object in `onSelect`), never mutate it
in place. `resolveRange()` turns any selection into concrete inclusive
`{from, to}` bounds (local-timezone `YYYY-MM-DD` strings). Escape and outside
clicks dismiss the popover.

Opening on the Calendar or Custom tab moves focus to the calendar's day
grid, where the [calendar keys](calendar.md#keyboard) move between days and
Enter picks one. The Relative tab has no grid, so opening there leaves
focus on the trigger.

**Typed dates**: `textEntry` adds a text field above the tabs. It is off by
default. When it is on, the popover opens with focus in the field, except on
touch devices. A phrase previews where it would apply: a window of days or
weeks ending today that matches a preset (`last 30 days`, `past week`)
lights that preset's pill on the Relative tab, and anything else shows on the
Custom tab's calendar and readout. A line under the field names the dates.
Enter applies the phrase as a click would: a preset match commits
`{ mode: "relative", days }`, anything else a `custom` range. Clicking a pill,
tab, or day takes over from the typed text, and clearing the text returns to
the tab it left. Ranges are cut off at `maxDate`; a range that starts after it
is no match.

The field reads single dates (as in [DatePicker](date-picker.md#typed-dates))
and ranges: `Sep 10 to Oct 20`, `from Sep 10 until Oct 20`,
`between Sep 1 and Sep 5`, `Sep 10-20`, `since March`, `this week`,
`last month`, `next year`, `last 30 days`, `past 2 weeks`, `next 10 days`,
`September`, `Sep 2026`, and `2025`. An end without a year takes the other
end's year, or the next year when the range crosses New Year
(`Dec 20 to Jan 5`). After a single day in an earlier year, such as
`3 days ago` on January 2, it is the latest such date up to today, if
that is not before the start. Ends typed
in the wrong order are swapped. Sets of
separate days (`last 3 Fridays`) and times of day are no match.

The mode tabs (Relative / Calendar / Custom) are a normal SegmentedControl.
The chosen mode's options (7d … All, or Day / Week / Month) are a lower tier
tucked under the tabs: flush with their bottom edge, square on top and
rounded below, inset 20px so the tabs overhang it on both sides. A contact
line runs along its top over a quiet hairline ring, and its fill is a step
quieter than the tabs' track. The options are shorter and in smaller type
than the mode tabs, so the chosen preset can use the same selected pill and
still read as the lesser choice. The option height (17px) is a floor: when
the touch type scale and a larger browser font make a label taller, the
option and the tier grow to fit it.

**Mid-pick draft lifecycle**: between the two custom clicks the incomplete
range is internal UI state — it is never emitted through `onSelect`. The
draft survives switching tabs and dismissing/reopening the popover, so an
Escape between clicks doesn't discard the chosen start; committing from any
tab clears it, and a `selection` whose value differs from the one the draft
was started against (e.g. the app changed the range while the popover was
closed) drops it in favor of a full reseed. A controlled `selection` that is
itself incomplete (`from` set, `to` empty) reopens armed to complete the
range.

**Semantics**: bounds are inclusive on both ends, and "Last N days" means N
calendar days including today (so `from` is N−1 days back). All date math is
local-timezone, day-granular — the consumer decides how a `YYYY-MM-DD` bound
maps to instants (e.g. `to` + one day, exclusive, in its own timezone
handling). Date strings are trusted input: feed the helpers valid
`YYYY-MM-DD` only.

```svelte
<script lang="ts">
  import { DateRangePicker, resolveRange, type RangeSelection } from "@kenn-io/kit-ui";

  let selection = $state.raw<RangeSelection>({ mode: "relative", days: 30 });
  const range = $derived(resolveRange(selection, earliestDate));
</script>

<DateRangePicker {selection} onSelect={(sel) => (selection = sel)} {earliestDate} />
```

## Props

| Prop                                                                                                                     | Type                            | Default                                   | Notes                                                                                                                                                                                                                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------ | ------------------------------- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `selection`                                                                                                              | `RangeSelection`                | required                                  | Current selection (controlled)                                                                                                                                                                                                                                                                |
| `onSelect`                                                                                                               | `(sel: RangeSelection) => void` | required                                  | Fires on every committed selection (custom ranges commit on the second click)                                                                                                                                                                                                                 |
| `busy`                                                                                                                   | `boolean`                       | `false`                                   | Dims the trigger while data reloads                                                                                                                                                                                                                                                           |
| `earliestDate`                                                                                                           | `string \| null`                | `null`                                    | Earliest data date; anchors the "All" preset                                                                                                                                                                                                                                                  |
| `align`                                                                                                                  | `"left" \| "right"`             | `"left"`                                  | Popover edge alignment                                                                                                                                                                                                                                                                        |
| `maxDate`                                                                                                                | `string \| null`                | `null`                                    | Later dates are disabled in the calendar grid, month paging into fully-later months is blocked, and week/month highlights and Custom-tab seeds stop at `maxDate`. `resolveRange()` still returns full period bounds, so clamp `to` on the consumer side if your backend rejects future bounds |
| `block`                                                                                                                  | `boolean`                       | `false`                                   | Trigger/panel stretch to the container width                                                                                                                                                                                                                                                  |
| `presets`                                                                                                                | `RangePreset[]`                 | `DEFAULT_RANGE_PRESETS`                   | Relative pills (`{ label, longLabel, days }`; `days <= 0` = all-time)                                                                                                                                                                                                                         |
| `relativeTabLabel` / `calendarTabLabel` / `customTabLabel`                                                               | `string`                        | `"Relative"` / `"Calendar"` / `"Custom"`  | Mode-switch labels (rendered as a block [SegmentedControl](segmented-control.md), so the switch is a radiogroup with arrow-key movement)                                                                                                                                                      |
| `dayLabel` / `weekLabel` / `monthLabel`                                                                                  | `string`                        | `"Day"` / `"Week"` / `"Month"`            | Calendar unit pills                                                                                                                                                                                                                                                                           |
| `weekOfLabel`                                                                                                            | `string`                        | `"Week of"`                               | Week trigger label. A `"{date}"` placeholder is substituted with the week-start date (`"{date}所在周"`); without one the label is a prefix (`"Week of"` → "Week of Jun 29")                                                                                                                   |
| `lastDaysLabel`                                                                                                          | `string`                        | `"Last {days} days"`                      | Trigger label for non-preset relative windows                                                                                                                                                                                                                                                 |
| `customRangeLabel`                                                                                                       | `string`                        | `"Custom range"`                          | Trigger label for an incomplete custom range                                                                                                                                                                                                                                                  |
| `fromLabel` / `toLabel`                                                                                                  | `string`                        | `"From"` / `"To"`                         | Custom tab endpoint-readout labels                                                                                                                                                                                                                                                            |
| `dialogLabel`                                                                                                            | `string`                        | `"Select date range"`                     | Popover `aria-label`                                                                                                                                                                                                                                                                          |
| `relativeGroupLabel` / `calendarGroupLabel`                                                                              | `string`                        | `"Relative window"` / `"Calendar period"` | Pill group `aria-label`s                                                                                                                                                                                                                                                                      |
| `previousMonthLabel` / `nextMonthLabel`                                                                                  | `string`                        | `"Previous month"` / `"Next month"`       | Calendar month-arrow `aria-label`s.                                                                                                                                                                                                                                                           |
| `previousYearLabel` / `nextYearLabel` / `previousYearsLabel` / `nextYearsLabel` / `chooseMonthLabel` / `chooseYearLabel` | `string`                        | Calendar defaults                         | With the month arrows above, the shared `CalendarNavLabels` set — forwarded verbatim to the embedded [Calendar](calendar.md), whose own defaults apply                                                                                                                                        |
| `locale`                                                                                                                 | `string`                        | browser locale                            | BCP 47 tag for calendar-mode trigger labels and the embedded calendar, for apps whose language setting can diverge from the browser locale. Complete custom bounds remain canonical `YYYY-MM-DD`. Trusted input: `Intl` throws on malformed tags, so validate persisted values                |

Calendar-mode trigger labels and the embedded Calendar format with the browser
locale (memoized `Intl.DateTimeFormat` instances), or the `locale` prop when
set. Complete custom ranges are the deliberate exception: the trigger and
From/To readouts always render canonical `YYYY-MM-DD` bounds, regardless of
locale, so the year and range ordering stay explicit.

The standard trigger keeps a stable 168px width so changing ranges does not
shift adjacent toolbar controls. Labels that do not fit are ellipsized; the
button's accessible name and `title` retain the complete label. In `block`
mode the trigger follows its container width and applies the same overflow
handling.

Typed entry adds `textEntry` (`false`), `textEntryPlaceholder` and
`textEntryLabel` (`"Type dates"`), `noMatchLabel` (`"No dates match that"`),
and `applyLabel` (`"Press Enter to apply"`).

## Types and helpers (`date-range.ts`)

```ts
type RangeSelection =
  | { mode: "relative"; days: number } // rolling window; 0 = all
  | { mode: "calendar"; unit: "day" | "week" | "month"; anchor: string }
  | { mode: "custom"; from: string; to: string };

interface DateRange {
  from: string;
  to: string;
} // inclusive bounds
interface RangePreset {
  label: string;
  longLabel: string;
  days: number;
}
```

| Helper                                          | Purpose                                              |
| ----------------------------------------------- | ---------------------------------------------------- |
| `resolveRange(sel, earliestDate?)`              | Any selection → concrete `DateRange`                 |
| `presetRange(days, earliestDate?)`              | Bounds of a relative preset                          |
| `periodBounds(unit, anchor)`                    | Bounds of the day/ISO-week/month containing `anchor` |
| `stepAnchor(unit, anchor, dir)`                 | Move an anchor one period (month days clamp)         |
| `todayStr()` / `daysAgo(n)` / `localDateStr(d)` | Local `YYYY-MM-DD` helpers                           |
| `allFromDate(earliestDate?)`                    | "All" lower bound (falls back to one year)           |
| `DEFAULT_RANGE_PRESETS`                         | 7d / 30d / 90d / 1y / All                            |

### First day of the week

Set `weekStart="sunday"` for Sunday–Saturday weeks; the default is `"monday"`.
This controls the calendar columns, highlighted week, and trigger label. Pass
the same value to `resolveRange(selection, earliestDate, weekStart)` when
resolving a selection. `Calendar` also accepts `weekStart`; `periodBounds` and
`monthGridDates` take it as their last argument, as does `weekdayLabels`.

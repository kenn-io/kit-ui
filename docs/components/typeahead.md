# Typeahead

Filterable select: the closed state is a trigger button. Typing while it has focus
opens the search with the typed character. Clicking, Enter, Space, Arrow Down, or Arrow Up opens an empty
search input with a match-highlighted option list. The input covers the
trigger, and opening never moves anything beside the control. Like a native
select, the built-in trigger is as wide as the widest row its list shows, plus
a little padding, so choosing never resizes it either: hidden copies of each
option's list row (drawn in the row's type with its label, any meta, the icon
column, and a group's chevron and indent) and of the clear row sit beside the
shown value and the browser measures them. Every option's label and the
fallback also size the trigger in its own font, so a larger
`--typeahead-control-font-size` never clips the chosen label.

A custom or remote value that is no option sizes the trigger from its own text,
and an open `multiple` control keeps the width of the value it opened with
until the list closes. A list of more than 32 options measures each row once in the
fonts its copies use and keeps copies of only the 32 widest, so a very long
list stays cheap to render and still fits its widest row in any font. In
`multiple` mode the copies also leave room for the check column. The default
floor is 180px; set `--typeahead-min-width: 0` for a chip that fits its labels, and
`--typeahead-max-width` caps it, ellipsizing a longer value. Nested rows'
indent isn't measured, so a deep tree can set `--typeahead-min-width` or
`--typeahead-panel-min-width`. A `remote` list changes with each query, so it cannot reserve its rows; its shown value, and a custom value, sets the width instead.
While the list is open, the trigger keeps the label it had when it opened,
so no choice resizes the field; after the list closes, a remote label can.
No width is pinned while open, so the field still follows its container and
app CSS. Arrow keys navigate, Enter selects, Escape closes. Extracted from agentsview's `OptionTypeahead`;
extended with Forge's `TypeaheadTrigger` features (clear row, custom
values, veto, meta text) and grouped options.

```svelte
<script lang="ts">
  import { Typeahead, type TypeaheadOption } from "@kenn-io/kit-ui";

  let repo = $state("");
  const repos: TypeaheadOption[] = [
    { name: "kenn-io/forge", label: "kenn-io/forge", displayLabel: "Forge" },
    { name: "kenn-io/agentsview", label: "kenn-io/agentsview", displayLabel: "agentsview" },
  ];
</script>

<Typeahead
  options={repos}
  value={repo}
  fallbackLabel="All repositories"
  placeholder="Filter repositories…"
  onselect={(v) => {
    repo = v;
  }}
/>
```

## Filter chips

Set `triggerPrefix` to make the built-in trigger a filter chip, such as
`triggerPrefix="Project:"`:

- With nothing picked, the chip shows the label alone, without its trailing
  colon: "Project". Nothing picked means `value` is `""` (even if an "All"
  option is named `""`), or `values` is empty with `multiple`.
- With a pick, the chip shows it alone, such as "docs-site", in the accent color
  with an accent border. A value with no label, such as one restored from a URL
  before `remote` results arrive, shows as is.
- With several picks, the chip shows the label and their number, such as
  "Project: 2", in place of `multipleLabel`.
- The accessible name has both, such as "Project: docs-site", or "Project: All
  projects" from `fallbackLabel` with nothing picked.
- The chip fits its widest row or its label, so picking doesn't resize it.
- Open, the search input and list cover the chip and share one width: the
  chip's, or the widest listed row's where that is wider, as past
  `--typeahead-max-width` or with `remote` results. The width follows the rows
  as you search, and holds while `loading`. The box stays inside the viewport and nothing beside the chip
  moves. With `panelAnchor`, both take the anchor's left edge and width.

## Props

| Prop                   | Type                                                            | Default              | Notes                                                                                                                                      |
| ---------------------- | --------------------------------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `options`              | `TypeaheadOption[]`                                             | required             |                                                                                                                                            |
| `value`                | `string`                                                        | `""`                 | Matches `option.name`; unmatched shows `fallbackLabel`. Unused with `multiple`                                                             |
| `multiple`             | `boolean`                                                       | `false`              | Several choices; see [Several choices](#several-choices)                                                                                   |
| `values`               | `readonly string[]`                                             | `[]`                 | The chosen option names with `multiple`                                                                                                    |
| `multipleLabel`        | `string`                                                        | `"{count} selected"` | Closed-trigger text for more than one choice; `{count}` is replaced with the number chosen                                                 |
| `fallbackLabel`        | `string`                                                        | required             | Trigger text when nothing is selected                                                                                                      |
| `placeholder`          | `string`                                                        | required             | Search input placeholder + aria-label; the closed trigger is named `"<placeholder>: <selected label>"`                                     |
| `inputAttributes`      | `TypeaheadInputAttributes`                                      | `{}`                 | Native attributes for the open search input; excludes Typeahead-owned behavior and ARIA attributes                                         |
| `onselect`             | `(name: string) => void \| boolean \| Promise<void \| boolean>` | required             | Return `false` (or throw) to veto: the list stays open                                                                                     |
| `title`                | `string`                                                        | —                    | Trigger tooltip                                                                                                                            |
| `emptyLabel`           | `string`                                                        | `"No matches"`       |                                                                                                                                            |
| `disabled`             | `boolean`                                                       | `false`              |                                                                                                                                            |
| `allowClear`           | `boolean`                                                       | `false`              | Prepends a row that selects `""`                                                                                                           |
| `clearLabel`           | `string`                                                        | `"None"`             | Label of the clear row                                                                                                                     |
| `highlightFirstOption` | `boolean`                                                       | `false`              | Start on the first visible choice instead of a group row                                                                                   |
| `allowCustom`          | `boolean`                                                       | `false`              | Offers a trimmed non-empty query that is not exactly an option's name or label, including when partial matches exist                       |
| `customLabel`          | `string`                                                        | `Use "{query}"`      | Label of the custom-value row; `{query}` is replaced with the trimmed query                                                                |
| `placement`            | `"auto" \| "top" \| "bottom"`                                   | `"auto"`             | Force the list above/below; auto flips near the viewport bottom                                                                            |
| `panelAnchor`          | `HTMLElement`                                                   | —                    | Element whose left edge and width align the panel                                                                                          |
| `triggerPrefix`        | `string`                                                        | —                    | Label of a filter chip; see [Filter chips](#filter-chips)                                                                                  |
| `loading`              | `boolean`                                                       | `false`              | Replaces option rows with `loadingLabel` (async sources)                                                                                   |
| `loadingLabel`         | `string`                                                        | `"Loading…"`         |                                                                                                                                            |
| `remote`               | `boolean`                                                       | `false`              | Disables local option filtering for caller-supplied remote results                                                                         |
| `onquery`              | `(query: string) => void`                                       | —                    | Reports input changes, the initial query on open, and `""` on close                                                                        |
| `error`                | `string`                                                        | —                    | Error row above the options, which stay selectable (clear it in `onselect`)                                                                |
| `icon`                 | `Snippet<[TypeaheadOption]>`                                    | —                    | Optional decorative icon before each option and the selected trigger label. Omitted for unmatched, clear, and custom values.               |
| `header`               | `Snippet`                                                       | —                    | Rendered inside the popover above the options (e.g. a Branches/Tags tab switcher)                                                          |
| `trigger`              | `Snippet<[TypeaheadTriggerProps]>`                              | —                    | Replaces the built-in trigger with a button the app renders; see [Open from a button the app renders](#open-from-a-button-the-app-renders) |

## Option shape

```ts
interface TypeaheadOption {
  name: string; // stable value; must be unique across the whole tree
  label: string; // shown + searched in the list
  displayLabel?: string; // shorter text for the closed trigger
  count?: number;
  meta?: string; // secondary text: searched, rendered dim at the row's end
  children?: TypeaheadOption[]; // makes this a non-selectable expand/collapse group
  expanded?: boolean; // initial expansion for a group (default true)
}
```

## Several choices

Set `multiple` and pass the chosen names in `values` to let the reader choose
more than one option. Each choice calls `onselect` with that option's name and
the list stays open, keeping the query, so the reader can choose the next one.
The caller adds the name to `values` or removes it; Typeahead does not hold the
selection. With `allowClear`, the clear row calls `onselect("")`, which the
caller treats as "choose none".

The list sets `aria-multiselectable="true"`, every chosen row has
`aria-selected="true"`, and a check mark before the row shows the same state.
The closed trigger shows `fallbackLabel` with no choice, the option's label
with one, and `multipleLabel` with more.

```svelte
<Typeahead
  options={labelOptions}
  multiple
  values={labels}
  fallbackLabel="Any label"
  placeholder="Filter labels…"
  allowClear
  clearLabel="Any label"
  onselect={(name) => {
    if (name === "") labels = [];
    else if (labels.includes(name)) labels = labels.filter((label) => label !== name);
    else labels = [...labels, name];
  }}
/>
```

Local search matches every word in any order across an option’s label, name, and meta text.

## Long lists

A list of more than 100 rows renders the first 100, and 100 more each time the
end of those comes near, by scrolling or by arrow keys. Each opening and each
query starts over. Search always covers every option, and the `aria-setsize` and
`aria-posinset` of each row count the whole list. Tests and scripts that look
for an option far down the list need to search for it or scroll first. A filter
chip's list can widen as longer rows render.

## Grouped options

Give an option `children` to render it as a group row. Groups expand and
collapse instead of selecting: Enter and click toggle them, ArrowRight
expands, ArrowLeft collapses (or, on a leaf, jumps to the parent row). While
filtering, groups are forced open and shown only when they or a descendant
match; a group whose own label matches keeps all its descendants. When any
option has children the list uses `role="tree"` semantics
(`treeitem`/`aria-expanded`/`aria-level`) instead of a flat listbox. The input
advertises the matching popup type through `aria-haspopup`, and visible tree
rows expose their position and sibling count through `aria-posinset` and
`aria-setsize`. Filtering recalculates that metadata for the visible result
tree while retaining the path to a deep match.

Set `highlightFirstOption` to highlight the first visible choice, so Enter selects a choice instead of toggling a group.

## Password managers

Password managers can mistake the search input for a login field and open a
credential menu over the list. Browsers treat `autocomplete="off"` as a hint
only, so the input also carries each manager's opt-out attribute:
`data-1p-ignore` (1Password), `data-bwignore` (Bitwarden), `data-lpignore`
(LastPass), and `data-form-type="other"` (Dashlane). Typeahead owns these
attributes; `inputAttributes` cannot turn them off.

## Remote option sources

Set `remote` when the caller fetches and replaces `options` from an external
source. Local filtering is disabled, while `onquery` reports each input change
so the caller can debounce requests and reject stale responses. After the
reader types, no row is marked until `options` change, so Enter cannot take a
row from the previous results. A row the reader moves to, or one whose name or
label is exactly the query, can still be chosen. Set `loading` from the first
key to show that a search is running. The callback
also receives `""` whenever the picker opens or closes, allowing caller-owned
results, loading state, and errors to reset consistently.

## Veto and error rows

`onselect` may return `false` (or a promise of `false`), or throw, to keep
the list open — use this to reject a value and surface a message through the
`error` prop without losing the user's query. The error renders as a
`role="alert"` row _above_ the options, which stay visible and selectable —
the user's retry is what lets you clear the error. `error` is caller-owned:
the component never sets or clears it, so clear it yourself on the next
attempt (the demo resets it at the top of `onselect`) to avoid a menu stuck
on a stale error row. `loading` covers async option sources (e.g. refetching
after a `header` tab switch).

While a `loading` status row is showing it stands in for the options: arrow
keys and Enter are inert (Escape still closes), and `aria-activedescendant`
is dropped so nothing hidden is announced as active.

The `role="listbox"` (or `tree`) element renders only while it has rows to
choose from, because an empty listbox is invalid ARIA. Loading, empty, and
error messages render beside it, and while no list is showing the input
reports `aria-expanded="false"` and drops `aria-controls`.

Escape closes the list from any focused descendant — the input or a
focusable `header` control — consuming the event so a parent overlay does
not also close (a header control that already handled Escape, e.g. a
SearchInput clearing its text, wins). Keyboard-driven closes (Escape,
selection) return focus to the trigger; closes caused by focus leaving the
component do not steal focus back.

Keys an input method uses while it composes text (Enter to confirm a
candidate, Escape to cancel it, the arrows) leave the list as it is: Enter
does not select and the highlight does not move. A composing Escape still
stops at the input, so a parent overlay stays open
([`isComposingKey`](../utilities.md#input-method-composition)).

The list opens on the current choice, or on the collapsed group that holds it,
so Enter keeps it. If the list has neither, as when `remote` results do not
include the choice, no row is marked until the reader types or moves. While the reader types, the row whose name or label is
exactly the query is marked, or else the custom value or the first match.
For local searches, the first match containing the whole phrase in its label,
name, or meta takes precedence over matches with separate words. A
search that finds nothing marks no row, so Enter does not take the clear row
unless the reader moves to it. A row
the reader moves to stays marked when `options` change; if it is no longer
listed, no row is marked and Enter does nothing. The marked row scrolls into
view, also when a changed list moves it. Switching to another window or tab leaves the list open with its query.

Enter always commits exactly the row `aria-activedescendant` names — the
clear row clears even while filtering, and a custom value (`allowCustom`)
appears as a real "Use \"query\"" row whenever the query is not exactly an
option's name or label, including alongside partial matches, instead of being hidden Enter
behavior. Screen-reader users are therefore never told one row is active while
Enter selects another. Concurrent async `onselect` calls are
ordered: only the latest attempt may close the list, so a slow earlier
selection can't dismiss a newer veto/error. Changing the query also keeps the
list open when a pending selection finishes; the caller's callback still runs
to completion and may update its value.

## Open from a button the app renders

Pass a `trigger` snippet to open the list from a button you render, such as
an `IconButton` in a toolbar. Attach the snippet's `attachment` to that
button:

```svelte
<Typeahead {options} {value} fallbackLabel="Server time" placeholder="Time zone" {onselect}>
  {#snippet trigger({ attachment })}
    <Tooltip text={label}>
      <IconButton ariaLabel={label} title="" {@attach attachment}>
        <GlobeIcon size={14} aria-hidden="true" />
      </IconButton>
    </Tooltip>
  {/snippet}
</Typeahead>
```

The attachment sets `aria-haspopup`, `aria-expanded`, and, while the list is
open with rows, `aria-controls` on the button, and adds `kit-control-states`. Click,
Arrow Up, and Arrow Down open the list, and typing a character opens it with
that character as the query. The button stays in place while the list is
open, so the search field moves into the popover above the options. Escape or
a choice closes the list and returns focus to the button, including Escape
pressed on the button itself after Shift+Tab. Clicking the button again closes
it. A button with `aria-disabled="true"`, such as an `ariaDisabled`
IconButton, does not open the list.

You name the button. Put the current value in its accessible name, as the
built-in trigger does. The popover is at least 240px wide, or
`--typeahead-panel-min-width`, and hangs off the button.

## CSS knobs

`--typeahead-min-width` (180px preferred, capped by the available container width),
`--typeahead-max-width` (300px),
`--typeahead-panel-min-width` (0, the list is only as wide as the trigger, or a filter chip's widest row),
`--typeahead-control-height` (`--control-height`), `--typeahead-control-padding` (0 8px),
`--typeahead-control-font-size` (var(--font-size-xs)),
`--typeahead-icon-width` (16px, reserved whenever `icon` is supplied, including empty slots).

## Positioning

The option list is `position: fixed` via `floatingPopoverStyle` (shared
popover contract): it escapes overflow-hidden ancestors, repositions on
scroll/resize/filter changes, and flips above the trigger near the viewport
bottom (override with `placement`). Its width pins to the trigger width, so
long labels truncate instead of widening the menu; a [filter chip](#filter-chips)'s
list widens to its rows. A compact trigger over
long labels (a time zone picker) can set `--typeahead-panel-min-width` on the
component; the list then opens at least that wide, positioned with its real
width so it slides left to stay inside the viewport rather than hanging past
the right edge. The list is never wider than the viewport minus the edge gaps,
including inside an ancestor with CSS `zoom`.

Pass `panelAnchor` to align the panel's left edge and width with a wider element while keeping its vertical position relative to the trigger; the panel follows the element when it resizes or scrolls.

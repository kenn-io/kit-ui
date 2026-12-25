# ShortcutSheet

A help dialog listing an app's keyboard shortcuts. It extends [Modal](modal.md)
with a search box and a two-column list: each group has a plain heading, each
action sits on the left, and its keys ([KbdBadge](kbd-badge.md)) on the right.
Typing in the search box keeps the shortcuts whose action or keys contain the
text, ignoring case and accents as [`foldText`](../utilities.md#text-matching)
does, and hides groups left empty. Keys also answer to their names (`shift`,
`cmd`, `ctrl`, `escape`, `delete`), and `ctrl+k` finds `ctrl k`.
The dialog is anchored near the top, so the search box stays put while the list
narrows. On a narrow screen the columns stack.

Render it conditionally, as with `Modal`; the parent owns the open state:

```svelte
<script lang="ts">
  import { ShortcutSheet } from "@kenn-io/kit-ui";

  let open = $state(false);
</script>

{#if open}
  <ShortcutSheet
    onclose={() => (open = false)}
    groups={[
      {
        title: "Navigation",
        items: [
          { label: "Open command palette", keys: ["Ctrl", "K"] },
          { label: "Find in session", keys: ["Ctrl", "F"], alternate: ["/"] },
        ],
      },
    ]}
  />
{/if}
```

The search box takes focus when the sheet opens, except on touch devices, where
the on-screen keyboard would cover the shortcuts. With text in the focused search
box, the first Escape clears it and the next closes the sheet. Key badges stay
visible on touch devices. Shortcuts registered with `appShortcuts` are suspended
while the sheet is open.

## Props

| Prop                | Type              | Default                | Notes                                            |
| ------------------- | ----------------- | ---------------------- | ------------------------------------------------ |
| `groups`            | `ShortcutGroup[]` | required               | `{ title, items }`; groups fill columns in order |
| `onclose`           | `() => void`      | none                   | Escape, overlay click, or the X button           |
| `title`             | `string`          | `"Keyboard shortcuts"` | Dialog title                                     |
| `searchPlaceholder` | `string`          | `"Search shortcuts"`   |                                                  |
| `searchLabel`       | `string`          | `"Search shortcuts"`   | Accessible name of the search box                |
| `clearLabel`        | `string`          | `"Clear search"`       | Accessible name of the search box's clear button |
| `closeLabel`        | `string`          | `"Close"`              | Accessible name of the close button              |
| `alternateLabel`    | `string`          | `"or"`                 | Spoken between alternative shortcuts             |
| `emptyTitle`        | `string`          | `"No shortcuts match"` | Shown when the search matches nothing            |

A `ShortcutItem` is `{ label, keys, alternate? }`. `keys` and `alternate` are
glyph lists as `KbdBadge` takes them; `alternate` is a second way to do the
same thing, shown after a slash.

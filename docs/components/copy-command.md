# CopyCommand

Shell commands, one per row. Trailing whitespace is removed before display and
copy, except for a space escaped by an odd number of backslashes. Clicking a row copies its command immediately; a check stays on that row until the
command changes or a later copy attempt fails. Dragging to select text copies nothing. A double-click copies
the full command on its first click and selects a word on its second click. If copying
fails, the row shows an alert icon and selects its text for a manual copy. Copy results are announced to screen readers.

The box inherits the surrounding text size. A single command fits its text by default; use `width="fill"` when the command changes in place, such as a shell switch.

```svelte
<CopyCommand command={["git status", "git log"]} />
```

| Prop                          | Type                                  | Default                        | Notes                                         |
| ----------------------------- | ------------------------------------- | ------------------------------ | --------------------------------------------- |
| `command`                     | `string \| string[]`                  | required                       | One row per string                            |
| `label`                       | `string`                              | `"command"`                    | Screen readers hear "Copy {label}: {command}" |
| `ariaLabel`                   | `string`                              | generated name                 | Replaces each row's accessible name           |
| `wrap`                        | `boolean`                             | `true`                         | `false` scrolls long commands sideways        |
| `width`                       | `"fit" \| "fill"`                     | `"fit"`                        | `"fill"` stretches the box to its container   |
| `copiedLabel` / `failedLabel` | `string`                              | `"Copied"` / `"Couldn't copy"` | Screen reader announcements                   |
| `oncopy`                      | `(text: string, ok: boolean) => void` | —                              | Runs after each copy attempt                  |
| `class`                       | `string`                              | `""`                           |                                               |

Use [CopyValue](copy-value.md) for a value inside a sentence and
[CodeBlock](code-block.md) for a file excerpt.

# CopyValue

An outlined value inside a sentence that copies when clicked, or with Enter or Space. Dragging across the value selects its text without copying. The box is as wide as the value plus a copy icon on the right. The icon is dimmed at rest, turns full strength on hover or focus, and is always full strength on touch devices; only its opacity changes, so the box never moves. After a copy, a check or red alert icon replaces the icon for 1.5 seconds, and screen readers hear "Copied" or the failure message. On failure, the tooltip shows the failure message. In a narrow parent, the value truncates with an ellipsis.

With `wrap`, a long value wraps anywhere and the icon stays beside its first line. Feedback works the same as without `wrap`, so a short wrapped value is as wide as an unwrapped one.

```svelte
Project <CopyValue value="project-a" label="project" /> is ready.
```

| Prop                          | Type      | Default                        | Notes                                    |
| ----------------------------- | --------- | ------------------------------ | ---------------------------------------- |
| `value`                       | `string`  | required                       | Shown and copied                         |
| `label`                       | `string`  | required                       | Accessible name: "Copy {label}: {value}" |
| `ariaLabel`                   | `string`  | generated name                 | Replaces the accessible name             |
| `wrap`                        | `boolean` | `false`                        | Wrap long values                         |
| `mono`                        | `boolean` | `true`                         | Monospace text                           |
| `copiedLabel` / `failedLabel` | `string`  | `"Copied"` / `"Couldn't copy"` | Announced; failure tooltip               |

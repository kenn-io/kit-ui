# CopyValue

An outlined value inside a sentence that copies when clicked, or with Enter or Space. Dragging across the value selects its text without copying. The box is as wide as the value plus a copy icon on the right, which appears on hover or focus and stays visible on touch devices. After a copy, a check or red alert icon replaces the icon for 1.5 seconds, and screen readers hear "Copied" or the failure message. On failure, the tooltip shows the failure message. In a narrow parent, the value truncates with an ellipsis.

With `wrap`, a long value wraps anywhere and the box shows the copied or failed label beside the icon on the first line. On failure, the copy icon and value tooltip remain. The box keeps room for the longer label, so showing it doesn't change the box's size, and a short value stays on that first line.

```svelte
Project <CopyValue value="project-a" label="project" /> is ready.
```

| Prop                          | Type      | Default                        | Notes                                    |
| ----------------------------- | --------- | ------------------------------ | ---------------------------------------- |
| `value`                       | `string`  | required                       | Shown and copied                         |
| `label`                       | `string`  | required                       | Accessible name: "Copy {label}: {value}" |
| `ariaLabel`                   | `string`  | generated name                 | Replaces the accessible name             |
| `wrap`                        | `boolean` | `false`                        | Wrap long values; shows a status label   |
| `mono`                        | `boolean` | `true`                         | Monospace text                           |
| `copiedLabel` / `failedLabel` | `string`  | `"Copied"` / `"Couldn't copy"` |                                          |

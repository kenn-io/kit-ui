# CopyValue

An outlined value inside a sentence that copies when clicked. The copy icon appears on hover or focus. After each attempt, it shows the copied or failed label for 1.5 seconds.

```svelte
Project <CopyValue value="project-a" label="project" /> is ready.
```

| Prop                          | Type      | Default                        | Notes                              |
| ----------------------------- | --------- | ------------------------------ | ---------------------------------- |
| `value`                       | `string`  | required                       | Shown and copied                   |
| `label`                       | `string`  | required                       | Screen readers hear "Copy {label}" |
| `mono`                        | `boolean` | `true`                         | Monospace text                     |
| `copiedLabel` / `failedLabel` | `string`  | `"Copied"` / `"Couldn't copy"` |                                    |

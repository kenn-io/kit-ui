# CopyValue

A value inside a sentence that copies when clicked.

```svelte
Project <CopyValue value="project-a" label="project" /> is ready.
```

| Prop                          | Type      | Default                        | Notes                              |
| ----------------------------- | --------- | ------------------------------ | ---------------------------------- |
| `value`                       | `string`  | required                       | Shown and copied                   |
| `label`                       | `string`  | required                       | Screen readers hear "Copy {label}" |
| `mono`                        | `boolean` | `true`                         | Monospace text                     |
| `copiedLabel` / `failedLabel` | `string`  | `"Copied"` / `"Couldn't copy"` |                                    |

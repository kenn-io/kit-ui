# CopyValue

An outlined value inside a sentence that copies when clicked. The copy icon sits on the right, appears on hover or focus, and stays visible on touch devices. After each attempt, it shows the copied or failed label for 1.5 seconds.

```svelte
Project <CopyValue value="project-a" label="project" /> is ready.
```

| Prop                          | Type      | Default                        | Notes                                    |
| ----------------------------- | --------- | ------------------------------ | ---------------------------------------- |
| `value`                       | `string`  | required                       | Shown and copied                         |
| `label`                       | `string`  | required                       | Accessible name: "Copy {label}: {value}" |
| `ariaLabel`                   | `string`  | generated name                 | Replaces the accessible name             |
| `wrap`                        | `boolean` | `false`                        | Wrap long values anywhere                |
| `mono`                        | `boolean` | `true`                         | Monospace text                           |
| `copiedLabel` / `failedLabel` | `string`  | `"Copied"` / `"Couldn't copy"` |                                          |

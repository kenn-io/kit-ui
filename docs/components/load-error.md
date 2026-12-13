# LoadError

The message for a pane or page whose content failed to load. It replaces the
content with a warning icon, what failed, the error code, a blue Try again
button, and Copy details, which copies the code and message for a bug report.
It composes [EmptyState](empty-state.md), so it has no frame or fill.

```svelte
<script lang="ts">
  import { LoadError } from "@kenn-io/kit-ui";
</script>

<div class="pane">
  <LoadError title="Can't load activity" code={500} message="internal error" onretry={reload} />
</div>
```

Like `EmptyState`, the default `align="center"` uses `margin: auto`, which
centers vertically only inside a flex parent. Put it in a flex pane, or use
`align="top"` under a page header.

Pass translated strings; the labels have English defaults.

## Error code

The caller passes the code; the component does not read an app's error type.

- `unreachable`: the server never answered. The code reads `network` and the
  message adds "Couldn't reach the server." Translate the code with `networkLabel`.
- `code` set: it reads `Error code: 500`.
- No code: it reads `Error code: unknown`; translate it with `unknownLabel`.

## Copy details

Copy details writes three lines: the title, the code line, and `message` when
set. For 1.5 seconds the button reads "Copied", or "Couldn't copy" when both copy
methods fail, while the details still match what was tried. Screen readers hear the
failure.

## Props

| Prop               | Type                | Default                        | Notes                                               |
| ------------------ | ------------------- | ------------------------------ | --------------------------------------------------- |
| `title`            | `string`            | —                              | What failed ("Can't load activity")                 |
| `onretry`          | `() => void`        | —                              | Runs on Try again                                   |
| `code`             | `string \| number`  | —                              | Error code; reads "unknown" when missing            |
| `unreachable`      | `boolean`           | `false`                        | The server never answered; the code reads "network" |
| `message`          | `string`            | —                              | Copied with the details, never shown                |
| `align`            | `"top" \| "center"` | `"center"`                     | As [EmptyState](empty-state.md#placement)           |
| `retryLabel`       | `string`            | `"Try again"`                  |                                                     |
| `copyLabel`        | `string`            | `"Copy details"`               |                                                     |
| `copiedLabel`      | `string`            | `"Copied"`                     |                                                     |
| `failedLabel`      | `string`            | `"Couldn't copy"`              |                                                     |
| `codeLabel`        | `string`            | `"Error code"`                 |                                                     |
| `unreachableLabel` | `string`            | `"Couldn't reach the server."` |                                                     |
| `networkLabel`     | `string`            | `"network"`                    | Code shown when `unreachable`                       |
| `unknownLabel`     | `string`            | `"unknown"`                    | Code shown when `code` is missing                   |

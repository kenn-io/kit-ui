# PierreFileDiff (`@kenn-io/kit-ui/pierre-diff`)

Source/code diff viewer backed by `@pierre/diffs`. Extracted from Forge's
`PierreFileDiff.svelte` and decoupled from Forge's runtime, store, and
review-thread services so multiple frontends can share one implementation.

**Deliberately not in the root library barrel.** `@pierre/diffs` is an optional
peer dependency (like `mermaid`); importing from `@kenn-io/kit-ui/pierre-diff`
opts in explicitly without adding `@pierre/diffs` to apps that do not use it.

```svelte
<script lang="ts">
  import { PierreFileDiff } from "@kenn-io/kit-ui/pierre-diff";
</script>

<PierreFileDiff
  file={{ path: "src/app.ts", patch }}
  viewMode="unified"
  enableLineSelection
  onLineSelected={(range) => console.log(range)}
/>
```

Install the peer dependency in consuming apps: `bun add @pierre/diffs`.

## Props

| Prop                          | Type                                                                    | Default                           | Notes                                                                                                                                                                                                      |
| ----------------------------- | ----------------------------------------------------------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `file`                        | `DiffFileInput \| null`                                                 | `null`                            | Structured hunks and/or unified diff `patch`                                                                                                                                                               |
| `active`                      | `boolean`                                                               | `true`                            | Defers rendering when `false` and no `virtualizer` is set                                                                                                                                                  |
| `contextPrefetchIdentity`     | `string`                                                                | `""`                              | Generation key passed to `contextScheduler`                                                                                                                                                                |
| `viewMode`                    | `"unified" \| "split"`                                                  | `"unified"`                       | Inline or side-by-side diff                                                                                                                                                                                |
| `wordWrap`                    | `boolean`                                                               | `false`                           | Soft-wrap long lines instead of scrolling horizontally                                                                                                                                                     |
| `tabWidth`                    | `number`                                                                | `4`                               | CSS tab width inside the diff                                                                                                                                                                              |
| `diffIndicators`              | `"bars" \| "classic" \| "none"`                                         | `"bars"`                          | Change marker style (`"classic"` renders `+/-` signs)                                                                                                                                                      |
| `themeType`                   | `"light" \| "dark" \| "system"`                                         | follows `html.dark`               | Explicit theme override                                                                                                                                                                                    |
| `unsafeCSS`                   | `string`                                                                | `""`                              | Extra shadow-DOM CSS appended after kit-ui's token defaults                                                                                                                                                |
| `workerPool`                  | `WorkerPoolManager \| null \| undefined`                                | shared kit-ui pool                | `null` disables workers; pass an instance to manage lifecycle externally                                                                                                                                   |
| `workerPoolReady`             | `boolean`                                                               | `true`                            | Defer initial rendering until an externally managed worker pool resolves                                                                                                                                   |
| `disableSyntaxHighlighting`   | `boolean \| undefined`                                                  | automation check                  | Force plain-text rendering without Shiki tokenization                                                                                                                                                      |
| `loadFileContext`             | `(signal: AbortSignal) => Promise<{ oldText, newText }>`                | `undefined`                       | Enables demand context expansion and syntax-state gap prefetching                                                                                                                                          |
| `contextScheduler`            | `DiffContextScheduler`                                                  | built-in idle/foreground fallback | External prefetch queue/prioritizer (e.g. Forge's `DiffContextPrefetch`)                                                                                                                                   |
| `lineAnnotations`             | `DiffLineAnnotation<unknown>[]`                                         | `[]`                              | Persistent inline line annotations                                                                                                                                                                         |
| `transientLineAnnotation`     | `DiffLineAnnotation<unknown> \| null`                                   | `null`                            | Ephemeral line annotation (e.g. inline comment composer)                                                                                                                                                   |
| `renderAnnotation`            | `(annotation: DiffLineAnnotation<unknown>) => HTMLElement \| undefined` | `undefined`                       | DOM builder for slotted annotations. The element stays, with its text and focus, until that annotation changes or leaves the list, or the file changes; it is not built again for a new `renderAnnotation` |
| `selectedRange`               | `SelectedLineRange \| null`                                             | `undefined`                       | Active selected line range; see [Selecting lines](#selecting-lines)                                                                                                                                        |
| `selectedRanges`              | `SelectedLineRange[]`                                                   | `[]`                              | Additional highlighted line ranges (e.g. draft comment ranges)                                                                                                                                             |
| `enableLineSelection`         | `boolean`                                                               | `false`                           | Enables line selection and the gutter utility button; see [Selecting lines](#selecting-lines)                                                                                                              |
| `onLineSelected`              | `(selection: SelectedLineRange \| null) => void`                        | `undefined`                       | Selection callback                                                                                                                                                                                         |
| `onGutterUtilityClick`        | `(selection: SelectedLineRange) => void`                                | `undefined`                       | Gutter action callback                                                                                                                                                                                     |
| `virtualizer`                 | `Virtualizer`                                                           | `undefined`                       | Switches to `VirtualizedFileDiff` when supplied                                                                                                                                                            |
| `scrollViewportSelector`      | `string`                                                                | `".kit-scrollbox__viewport"`      | Scroll container selector for virtualized visibility checks                                                                                                                                                |
| `loadingLabel`                | `string`                                                                | `"Loading diff"`                  | Accessible + visible loading label                                                                                                                                                                         |
| `emptyLabel`                  | `string`                                                                | `"No textual changes"`            | Shown when the diff has no renderable textual hunks                                                                                                                                                        |
| `contextErrorPrefix`          | `string`                                                                | `"Could not load more context:"`  | Prefix for context load failures                                                                                                                                                                           |
| `gutterUtilityLabel`          | `string`                                                                | `"Add comment to selected lines"` | Accessible label + title on Pierre's gutter utility button                                                                                                                                                 |
| `lineSelectLabel`             | `(side: "old" \| "new", lineNumber: number) => string`                  | `"Select {side} line {n}"`        | Accessible label for keyboard-focusable line numbers                                                                                                                                                       |
| `expandLabel`                 | `(direction: "up" \| "down" \| "both") => string`                       | see [Hidden lines](#hidden-lines) | Accessible label for the buttons that show unmodified lines                                                                                                                                                |
| `hiddenAnnotationsLabel`      | `(count: number) => string`                                             | `"1 comment"`, `"{n} comments"`   | On a bar of unmodified lines, how many annotations those lines have                                                                                                                                        |
| `loadingLinesLabel`           | `string`                                                                | `"Loading lines"`                 | On a bar of unmodified lines, while the file loads                                                                                                                                                         |
| `header` / `footer` / `empty` | `Snippet`                                                               | `undefined`                       | Extension slots around the diff surface                                                                                                                                                                    |

## Hidden lines

With `loadFileContext`, buttons between the changes show the unmodified lines.
Tab reaches them, and Enter or Space presses them; with Shift, all lines of the
gap appear. Afterwards focus is on the button that shows more of the same gap,
or on the number of the first line shown when the gap is gone. Focus also stays
in place when the diff is drawn again, such as when the code gets its colors.
Opening lines with the mouse does not move focus onto them.

`expandLabel` names each button by what it adds: `up` adds lines after the
change above ("Show more lines after the change above"), `down` adds lines
before the change below ("Show more lines before the change below"), and `both`
does both ("Show unmodified lines").

A bar says how many of the `lineAnnotations` are on the lines behind it, and
that the lines are loading after a press. Screen readers hear both with the
bar's buttons. If your annotations are not comments,
set `hiddenAnnotationsLabel`.

## Selecting lines

With `enableLineSelection`, a click on a line number selects the line, and a
drag or Shift+click selects a range. On a touch screen a tap selects, a swipe
scrolls the page, and dragging the gutter button extends the selection. With
`onLineSelected` or `onGutterUtilityClick`, Tab reaches the line numbers: Enter
selects the line, and Shift+Enter extends the selection to it. The gutter button
comes right after the number of the last selected line.

Leave `selectedRange` out and the diff keeps the reader's selection itself,
until the file, its patch, or `viewMode` changes. Pass a range, or `null` for none, to
decide in the app.

Screen readers announce added and removed lines as insertions and deletions,
with every `diffIndicators` style.

## Methods (`bind:this`)

- `scrollToHunk(hunkIndex: number, behavior?: ScrollBehavior): boolean`
- `scrollToLine(lineNumber: number, side?: "deletions" | "additions", behavior?: ScrollBehavior): boolean`
- `getHunkCount(): number`

With `loadFileContext`, `scrollToLine` also reaches a line between the changes.
It loads the file, opens the lines around that one, then scrolls, and returns
`true` at once. A later jump, or a press on a bar, replaces one that still
waits. If the file cannot be loaded, the message and its Retry button appear as
they do after a press. A line past the end of the file returns `false` only
once the file is loaded. With a `virtualizer`, `scrollToLine` also reaches
unrendered rows by scrolling to Pierre's line offset, and opens folded lines
when `loadFileContext` is supplied.

## Subpath exports

- `@kenn-io/kit-ui/pierre-diff` — `PierreDiffViewer`, `PierreFileDiff`, types, parsing, DOM helpers, and worker pool.
- `@kenn-io/kit-ui/utils/pierre-diff` — `parsePierreFileDiff`, `parsePierreFileDiffWithContents`, `diffFileWithPatch`, `fileLanguage`, `hasCollapsedContext`, `sparseContextMayDistortSyntax`, `patchPath`, `pierreFileContents`, `appThemeType`.
- `@kenn-io/kit-ui/utils/pierre-dom` — `renderedCodeColumns`, `renderedCodeSide`.
- `@kenn-io/kit-ui/utils/pierre-worker-pool` — `createPierreDiffWorkerPool`, `getSharedPierreDiffWorkerPool`, `disposeSharedPierreDiffWorkerPool`, `ensurePierreDefaultExtensions`, `syntaxHighlightingDisabledForAutomation`, `diffTokenizeMaxLineLength`.

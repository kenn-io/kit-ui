# DiffViewer & PierreDiffViewer

Reusable multi-file diff viewer shell for reviewing code and documentation changes across apps. Built from composable parts so consumers can adopt the integrated shell or assemble custom layouts from the individual pieces:

- **`DiffViewer`** (`@kenn-io/kit-ui`) — complete multi-file shell (`DiffToolbar`, `CollapsibleSidebar`, `DiffFileTree`, `DiffFileHeader`, `MarkdownDiff`) with zero dependency on `@pierre/diffs`.
- **`PierreDiffViewer`** (`@kenn-io/kit-ui/pierre-diff`) — wraps `DiffViewer` and wires `PierreFileDiff` as the default source-diff surface, keeping `@pierre/diffs` isolated under the optional subpath export.
- **`DiffToolbar`**, **`DiffFileTree`**, **`DiffFileHeader`** (`@kenn-io/kit-ui`) — standalone building blocks for custom diff layouts (such as Forge's virtualized stacked diff view).

```svelte
<script lang="ts">
  import { PierreDiffViewer } from "@kenn-io/kit-ui/pierre-diff";
</script>

<PierreDiffViewer {files} loadFileContext={(file) => getContextLoader(file)} showViewedControls />
```

## Key behaviors

- **Narrow-viewport Unified fallback**: at or below `narrowLayoutBreakpoint` (`"compact"` = `640px`, `"medium"` = `760px`), the Unified/Split toggle hides and `DiffViewer` automatically renders in `"unified"` mode while preserving the user's `"split"` preference when widened.
- **Responsive sidebar overlay**: built on `CollapsibleSidebar` (`overlayOnNarrow`), auto-collapsing at `<= 900px` and collapsing again after selecting a file on narrow viewports.
- **Directory grouping & bulk-deleted auto-collapse**: `groupDiffFiles()` groups changed files first and deleted files separately by directory, collapsing deleted directories with 5+ files by default (e.g. folded `changelog.d` fragments) until searched or filtered to Deleted.
- **Per-file Rendered / Diff view & stepping**: files with `markdownSource` or `markdownPreview` get a per-file Rendered / Diff toggle, change stepping (including optional `leadingChangeCount` for frontmatter strips), and source hunk stepping.
- **Keyboard shortcuts** (when `enableShortcuts` and `shortcutsActive` are true): `/` focus file filter, `[` / `]` previous/next file, `v` toggle viewed, `d` toggle Rendered/Diff, `s` toggle Unified/Split, `w` toggle word wrap, `n` / `p` next/previous change or hunk.

## Props (`DiffViewer`)

| Prop                                                   | Type                                              | Default               | Notes                                                                                                          |
| ------------------------------------------------------ | ------------------------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------------------- |
| `files`                                                | `readonly DiffViewerFile[]`                       | required              | Files to group and display                                                                                     |
| `selectedPath`                                         | `string \| null \| undefined` (bindable)          | `undefined`           | `undefined` or stale path auto-selects first non-deleted file; `null` shows `customPane` or `noSelectionLabel` |
| `viewMode`                                             | `"unified" \| "split"` (bindable)                 | `"unified"`           | Falls back to `"unified"` below `narrowLayoutBreakpoint`                                                       |
| `wordWrap`                                             | `boolean` (bindable)                              | `false`               | Word wrap toggle state for source diffs                                                                        |
| `viewedPaths`                                          | `Record<string, boolean>` (bindable)              | `{}`                  | Viewed state per `file.path`                                                                                   |
| `fileViews`                                            | `Record<string, "rendered" \| "diff">` (bindable) | `{}`                  | Per-file Rendered / Diff overrides                                                                             |
| `query`                                                | `string` (bindable)                               | `""`                  | Sidebar search filter                                                                                          |
| `filter`                                               | `"all" \| "changed" \| "deleted"` (bindable)      | `"all"`               | Sidebar change-type filter                                                                                     |
| `sidebarCollapsed`                                     | `boolean` (bindable)                              | `false`               | Auto-collapses at `<= 900px`                                                                                   |
| `sidebarWidth` / `minSidebarWidth` / `maxSidebarWidth` | `number`                                          | `276` / `200` / `460` | Forwarded to `CollapsibleSidebar`                                                                              |
| `autoCollapseDeletedThreshold`                         | `number \| false`                                 | `5`                   | Minimum deleted files in a directory to collapse by default                                                    |
| `narrowLayoutBreakpoint`                               | `"compact" \| "medium"`                           | `"compact"`           | Breakpoint (`640px` or `760px`) for Unified fallback                                                           |
| `showCustomPane`                                       | `boolean`                                         | `false`               | Renders `customPane` snippet instead of active file                                                            |
| `leadingChangeCount`                                   | `number \| ((file) => number)`                    | `0`                   | Changes above `MarkdownDiff` (e.g. frontmatter) included in stepping                                           |
| `onStepLeadingChange`                                  | `(file, index) => void`                           | `undefined`           | Called when stepping lands on a leading change                                                                 |
| `onStepHunk`                                           | `(file, hunkIndex) => void`                       | `undefined`           | Called when stepping hunks in source diff view                                                                 |
| `onRenderedRoot`                                       | `(root, file) => void \| (() => void)`            | `undefined`           | Attachment hook on rendered Markdown wrapper (e.g. Mermaid, link clicks)                                       |
| `enableShortcuts` / `shortcutsActive`                  | `boolean`                                         | `true` / `true`       | Built-in keyboard shortcuts                                                                                    |

## Snippets

- `toolbarMeta` / `toolbarActions` — left metadata and trailing actions in `DiffToolbar`.
- `subbar` — strip between the toolbar and sidebar layout (summary strip or stale banner).
- `sidebarTop` / `fileTrailing` — custom entries above search in `DiffFileTree` (e.g. Overview & PR) and per-row trailing decorations.
- `customPane` — full main-pane view when `showCustomPane` is true or no file is selected.
- `main` — complete main-pane override receiving `DiffMainSlotContext` (for stacked virtualized diff views).
- `fileIdentityExtra` / `fileHeaderControls` — extra badges and controls in `DiffFileHeader`.
- `beforeFileContent` / `afterFileContent` — strips above/below the diff surface (frontmatter diff, file-level or detached review threads).
- `sourceDiff` — source diff renderer (`PierreDiffViewer` supplies `PierreFileDiff`).
- `markdownHeader` / `markdownFooter` / `markdownAfterBlock` / `markdownAfterBeforeBlock` / `markdownAfterAfterBlock` — forwarded to `MarkdownDiff`.

## `PierreDiffViewer` additional props

Exported from `@kenn-io/kit-ui/pierre-diff`. Accepts every `DiffViewer` prop and snippet plus `PierreFileDiff` options (`tabWidth`, `diffIndicators`, `themeType`, `unsafeCSS`, `workerPool`, `workerPoolReady`, `disableSyntaxHighlighting`, `contextPrefetchIdentity`, `loadFileContext`, `contextScheduler`, `lineAnnotations`, `transientLineAnnotation`, `selectedRange`, `selectedRanges`, `enableLineSelection`, `onLineSelected`, `onGutterUtilityClick`, `renderAnnotation`, `virtualizer`, `scrollViewportSelector`).

## Pure utilities

Exported from `@kenn-io/kit-ui`:

- `groupDiffFiles(files, options?)` — directory grouping, search/change filtering, counts, and bulk-deleted auto-collapse.
- `defaultSelectedDiffPath(files)` — picks the first non-deleted file, falling back to the first file.
- `formatDiffFileDisplayPath(file)` — formats `old_path -> path` for renames/copies.
- `normalizeDiffFileStatus(status)` / `diffFileStatusLetter(status)` / `splitDiffFilePath(path)` / `diffFileHunkCount(file)` / `diffFileFallbackHunks(file)`.

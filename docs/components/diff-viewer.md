# DiffViewer & PierreDiffViewer

Reusable multi-file diff viewer shell for reviewing code and documentation changes across apps:

- **`DiffViewer`** (`@kenn-io/kit-ui`) — complete multi-file shell (toolbar, `CollapsibleSidebar` with directory-grouped file tree, sticky file header, and `MarkdownDiff`) with zero dependency on `@pierre/diffs`.
- **`PierreDiffViewer`** (`@kenn-io/kit-ui/pierre-diff`) — wraps `DiffViewer` and wires `PierreFileDiff` as the default source-diff surface, keeping `@pierre/diffs` isolated under the optional subpath export.

```svelte
<script lang="ts">
  import { PierreDiffViewer } from "@kenn-io/kit-ui/pierre-diff";
</script>

<PierreDiffViewer
  {files}
  pierreProps={(file) => ({ loadFileContext: getContextLoader(file) })}
  showViewedControls
/>
```

## Key behaviors

- **Narrow-viewport Unified fallback**: at or below `narrowLayoutBreakpoint` (`"compact"` = `640px`, `"medium"` = `760px`), the Unified/Split toggle hides and `DiffViewer` automatically renders in `"unified"` mode while preserving the user's `"split"` preference when widened.
- **Responsive sidebar overlay**: built on `CollapsibleSidebar` (`overlayOnNarrow`), auto-collapsing at `<= 900px` and collapsing again after selecting a file or opening `customPane` on narrow viewports.
- **Directory grouping & bulk-deleted auto-collapse**: `groupDiffFiles()` groups changed files first and deleted files separately by directory, collapsing deleted directories with 5+ files by default (e.g. folded `changelog.d` fragments) until searched or filtered to Deleted.
- **Per-file Rendered / Diff view & stepping**: files with `markdownSource` or `markdownPreview` get a per-file Rendered / Diff toggle, change stepping (including optional `leadingChangeCount` for frontmatter strips), and source hunk stepping.
- **Keyboard shortcuts** (when `enableShortcuts` is true and no other modal or shortcut scope is active; the dialog that the viewer is in does not count): `/` focus file filter, `[` / `]` previous/next file, `v` toggle viewed, `d` toggle Rendered/Diff, `s` toggle Unified/Split, `w` toggle word wrap, `n` / `p` next/previous change or hunk.

## Props (`DiffViewer`)

| Prop                           | Type                                              | Default                             | Notes                                                                                             |
| ------------------------------ | ------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------- |
| `files`                        | `readonly DiffViewerFile[]`                       | required                            | Files to group and display                                                                        |
| `selectedPath`                 | `string \| null \| undefined` (bindable)          | `undefined`                         | `undefined` or stale path auto-selects first non-deleted file; `null` shows `customPane` or empty |
| `onSelectFile`                 | `(path: string) => void`                          | `undefined`                         | Called when the user selects a file from the tree or via keyboard navigation                      |
| `viewMode`                     | `"unified" \| "split"` (bindable)                 | `"unified"`                         | Falls back to `"unified"` below `narrowLayoutBreakpoint`                                          |
| `wordWrap`                     | `boolean` (bindable)                              | `false`                             | Word wrap toggle state for source diffs                                                           |
| `viewedPaths`                  | `Record<string, boolean>` (bindable)              | `{}`                                | Viewed state per `file.path`                                                                      |
| `fileViews`                    | `Record<string, "rendered" \| "diff">` (bindable) | `{}`                                | Per-file Rendered / Diff overrides                                                                |
| `query`                        | `string` (bindable)                               | `""`                                | Sidebar search filter                                                                             |
| `filter`                       | `"all" \| "changed" \| "deleted"` (bindable)      | `"all"`                             | Sidebar change-type filter                                                                        |
| `sidebarCollapsed`             | `boolean` (bindable)                              | `false`                             | Auto-collapses at `<= 900px`                                                                      |
| `sidebarWidth`                 | `number`                                          | `276`                               | Initial sidebar width forwarded to `CollapsibleSidebar` (`200`–`460` resize range)                |
| `onSidebarResize`              | `(width: number) => void`                         | `undefined`                         | Called when the user resizes the sidebar                                                          |
| `hideSidebar`                  | `boolean`                                         | auto                                | Defaults to hidden when `files` is empty and no `sidebarTop` snippet is provided                  |
| `showSearch`                   | `boolean \| "auto"`                               | `"auto"`                            | `"auto"` shows search when `files.length > 1`                                                     |
| `showChangeFilter`             | `boolean \| "auto"`                               | `"auto"`                            | `"auto"` shows All/Changed/Deleted tabs when both changed and deleted files exist                 |
| `autoCollapseDeletedThreshold` | `number \| false`                                 | `5`                                 | Minimum deleted files in a directory to collapse by default                                       |
| `showViewedControls`           | `boolean`                                         | `true`                              | Show viewed progress counter, checkboxes, and checkmarks                                          |
| `showLayoutToggle`             | `boolean`                                         | `true`                              | Show Unified / Split segmented control when layout switching applies                              |
| `showWordWrap`                 | `boolean \| "diff-only"`                          | `"diff-only"`                       | Show Wrap toggle only in source diff mode or always                                               |
| `narrowLayoutBreakpoint`       | `"compact" \| "medium"`                           | `"compact"`                         | Breakpoint (`640px` or `760px`) for Unified fallback                                              |
| `showCustomPane`               | `boolean`                                         | `false`                             | Renders `customPane` snippet instead of active file                                               |
| `leadingChangeCount`           | `number \| ((file) => number)`                    | `0`                                 | Changes above `MarkdownDiff` (e.g. frontmatter) included in stepping                              |
| `onStepLeadingChange`          | `(file, index) => void`                           | `undefined`                         | Called when stepping lands on a leading change                                                    |
| `onStepHunk`                   | `(file, hunkIndex) => void`                       | `undefined`                         | Called when stepping hunks in source diff view                                                    |
| `onRenderedRoot`               | `(root, file) => void \| (() => void)`            | `undefined`                         | Attachment hook on rendered Markdown wrapper (e.g. Mermaid, link clicks)                          |
| `enableShortcuts`              | `boolean`                                         | `true`                              | Enable or pause built-in keyboard shortcuts                                                       |
| `searchPlaceholder`            | `string`                                          | `"Filter files"`                    | Placeholder and accessible label for the file filter input                                        |
| `noMatchingFilesLabel`         | `string`                                          | `"No matching files"`               | Placeholder when search/filter matches no files                                                   |
| `binaryFileLabel`              | `string`                                          | `"Binary file changed"`             | Placeholder for binary files                                                                      |
| `noSelectionLabel`             | `string`                                          | `"Select a file"`                   | Placeholder when `selectedPath` is `null` without `customPane`                                    |
| `emptyFilesLabel`              | `string`                                          | `"No changed files"`                | Placeholder when `files` is empty without `customPane`                                            |
| `sourceUnavailableLabel`       | `string`                                          | `"Source diff preview unavailable"` | Placeholder when a changed source file is rendered without `sourceDiff` or `main`                 |
| `emptyDiffLabel`               | `string`                                          | `"No textual diff"`                 | Placeholder when a source diff has no textual patch or hunks                                      |

## Snippets

- `toolbarMeta` / `toolbarActions` — left metadata and trailing actions in the toolbar.
- `sidebarTop` — custom entries above search in the file tree sidebar (e.g. Overview & PR).
- `customPane` — full main-pane view when `showCustomPane` is true or no file is selected.
- `main` — complete main-pane override receiving `DiffMainSlotContext` (for stacked virtualized diff views).
- `fileHeaderControls` — extra controls in the sticky file header.
- `beforeFileContent` / `afterFileContent` — strips above/below the diff surface (frontmatter diff, file-level or detached review threads).
- `sourceDiff` — source diff renderer (`PierreDiffViewer` supplies `PierreFileDiff`). When neither `sourceDiff` nor `main` is supplied to the root `DiffViewer`, Markdown files stay in Rendered view without a Diff toggle and non-Markdown files render `sourceUnavailableLabel` (or `emptyDiffLabel` when no patch/hunks exist).

## `PierreDiffViewer` additional props

Exported from `@kenn-io/kit-ui/pierre-diff`. Accepts every `DiffViewer` prop and snippet plus `pierreProps`, which can be either a static `PierreDiffViewerFileProps` object or `(file: DiffViewerFile) => PierreDiffViewerFileProps | undefined` forwarding any `PierreFileDiff` prop (`loadFileContext`, `enableLineSelection`, `selectedRange`, `onLineSelected`, `lineAnnotations`, `workerPool`, `themeType`, `tabWidth`, `diffIndicators`, `unsafeCSS`, etc.).

## Pure utilities

Exported from `@kenn-io/kit-ui`:

- `groupDiffFiles(files, options?)` — directory grouping, search/change filtering, counts, and bulk-deleted auto-collapse.
- `defaultSelectedDiffPath(files)` — picks the first non-deleted file, falling back to the first file.
- `formatDiffFileDisplayPath(file)` — formats `old_path -> path` for renames/copies.
- `normalizeDiffFileStatus(status)` — normalizes raw status aliases into `DiffFileStatus`.
- `diffFileHunkCount(file)` — counts effective hunks from structured hunks or unified patch.

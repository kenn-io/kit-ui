# MarkdownDiff

DOM-level Markdown rich diff component and utilities (`markdown-diff`,
`markdown-rich-preview`). Renders unified inline diffs or aligned side-by-side
split views over rendered Markdown blocks, preserving list and table structure.
Extracted from Forge's rich diff preview and decoupled for shared use across
consuming apps.

```svelte
<script lang="ts">
  import { MarkdownDiff } from "@kenn-io/kit-ui";
</script>

<MarkdownDiff
  source={{ before, after }}
  viewMode="unified"
  options={{
    rewriteLinkHref: (href) => resolveDocHref(href),
    rewriteImageSrc: (src, side) => resolveDocImage(src, side),
  }}
/>
```

A `#section` link scrolls within the unified view, or within its own side of
the split view; see [section links](code-block.md#section-links).

## Props

| Prop                | Type                                                             | Default                             | Notes                                                                 |
| ------------------- | ---------------------------------------------------------------- | ----------------------------------- | --------------------------------------------------------------------- |
| `source`            | `MarkdownRichPreviewSource \| null`                              | `null`                              | `DiffFileInput` (hunks or unified `patch`) or `{ before, after }`     |
| `preview`           | `MarkdownRichPreview \| null`                                    | `null`                              | Precomputed result from `buildMarkdownRichPreview()`                  |
| `options`           | `MarkdownRichPreviewOptions`                                     | `undefined`                         | Renderer, list-split lines, link/image rewriters, `allowedAttributes` |
| `viewMode`          | `"unified" \| "split"`                                           | `"unified"`                         | Inline diff or aligned before/after panes                             |
| `stackBreakpoint`   | `"compact" \| "medium"`                                          | `"medium"`                          | Breakpoint (`640px` or `760px`) where Split stacks vertically         |
| `beforeLabel`       | `string`                                                         | `"Before"`                          | Split left-pane heading                                               |
| `afterLabel`        | `string`                                                         | `"After"`                           | Split right-pane heading                                              |
| `beforeAriaLabel`   | `string`                                                         | `"Before markdown preview"`         | Split left-pane accessible label                                      |
| `afterAriaLabel`    | `string`                                                         | `"After markdown preview"`          | Split right-pane accessible label                                     |
| `emptyLabel`        | `string`                                                         | `"No previewable markdown changes"` | Shown when preview has no blocks                                      |
| `activeChangeIndex` | `number \| null`                                                 | `null`                              | Highlights the Nth changed block (0-based)                            |
| `onChangeClick`     | `(context: MarkdownDiffBlockContext, event: MouseEvent) => void` | `undefined`                         | Called when a changed block is clicked                                |
| `header`            | `Snippet`                                                        | `undefined`                         | Rendered above the diff (e.g. file-level review threads)              |
| `footer`            | `Snippet`                                                        | `undefined`                         | Rendered below the diff (e.g. detached/outdated review threads)       |
| `afterBlock`        | `Snippet<[MarkdownDiffBlockContext]>`                            | `undefined`                         | Rendered after each block in unified mode                             |
| `afterBeforeBlock`  | `Snippet<[MarkdownDiffBlockContext]>`                            | `undefined`                         | Rendered after each block in split left pane                          |
| `afterAfterBlock`   | `Snippet<[MarkdownDiffBlockContext]>`                            | `undefined`                         | Rendered after each block in split right pane                         |
| `empty`             | `Snippet`                                                        | `undefined`                         | Custom empty state                                                    |

## Methods (`bind:this`)

- `scrollToChange(changeIndex: number, behavior?: ScrollBehavior): boolean` —
  scrolls the `changeIndex`-th changed block into view.
- `getChangeCount(): number` — returns the count of changed blocks.

## Utilities

Exported from `@kenn-io/kit-ui`, `@kenn-io/kit-ui/utils/markdown-diff`, and
`@kenn-io/kit-ui/utils/markdown-rich-preview`:

- `renderMarkdownDiff(beforeHtml, afterHtml, options?)` — DOM-level unified HTML diff.
- `renderMarkdownSplitDiff(beforeHtml, afterHtml, options?)` — aligned `{ beforeHtml, afterHtml }` projection with hidden placeholders.
- `buildMarkdownRichPreview(source, options?)` — block-aligned preview builder with line mappings and `hasChanges` flags. `unifiedHtml`, `beforeHtml`, and `afterHtml` are computed each time they are read, so keep the string if you use it more than once.
- `resolveMarkdownAnchorSplitLines(source, targets)` — expands `(side, line)` anchor targets into paired `splitOldLines`/`splitNewLines` so lists split at aligned item boundaries.

## Security model

Every output string from `renderMarkdownDiff`, `renderMarkdownSplitDiff`, and
`finalizeMarkdownDiffHtml` passes through `DOMPurify` with `<style>` forbidden,
`rel="noopener noreferrer"` added to `target`-bearing links, `kenn://` links
allowed on `<a href>`, and `allowedAttributes` restricted to `data-*`. Any
`rewriteLinkHref`, `rewriteImageSrc`, or `transformFragment` callback runs
before final sanitization.

## Theming

Uses kit-ui's semantic tokens (`--bg-surface`, `--border-default`,
`--accent-green`, `--accent-red`, `--accent-blue`, `--text-primary`). Apps that
define `--diff-border`, `--diff-add-bg`, `--diff-add-text`, `--diff-del-bg`, or
`--diff-del-text` override the diff tint automatically.

/**
 * Block-aligned Markdown rich-diff preview builder.
 *
 * Extracted from Forge's `utils/markdown-rich-preview.ts` and the list-anchor
 * helper in `components/diff/DiffRichPreview.svelte`. Decoupled from Forge's
 * repository context and review-thread types so Forge and other Svelte apps
 * can build block-aligned Markdown diffs from either unified diff hunks/patches
 * or raw `{ before, after }` Markdown strings.
 */
import { type DiffFileInput } from "./diff.js";
import { type MarkdownBlockRenderer } from "./markdown.js";
import { type MarkdownDiffOptions } from "./markdown-diff.js";
export type { MarkdownBlockRenderer };
export type MarkdownRichPreviewSource = DiffFileInput | {
    readonly before: string;
    readonly after: string;
};
export interface MarkdownRichPreviewBlock {
    key: string;
    oldStart?: number | undefined;
    oldEnd?: number | undefined;
    oldLines?: number[] | undefined;
    newStart?: number | undefined;
    newEnd?: number | undefined;
    newLines?: number[] | undefined;
    /** True when this block differs between the old and new sides. */
    hasChanges: boolean;
    /** Each view is computed when read, so keep the string if you need it often. */
    readonly unifiedHtml: string;
    readonly beforeHtml: string;
    readonly afterHtml: string;
}
export interface MarkdownRichPreview {
    blocks: MarkdownRichPreviewBlock[];
}
export interface MarkdownRichPreviewOptions extends MarkdownDiffOptions {
    /** Block renderer used for both sides. Defaults to kit-ui's default
     * `renderMarkdownBlocks` / `extractMarkdownDefinitionLines`. */
    renderer?: MarkdownBlockRenderer | undefined;
    /** 1-based old-side source line numbers that should split surrounding list
     * blocks so callers can anchor inline UI (e.g. review threads) between items. */
    splitOldLines?: readonly number[] | undefined;
    /** 1-based new-side source line numbers that should split surrounding list
     * blocks. */
    splitNewLines?: readonly number[] | undefined;
}
export interface MarkdownAnchorTarget {
    readonly side: "old" | "new";
    readonly line: number;
}
/** Build a block-aligned rich Markdown diff preview from either a `DiffFileInput`
 * (structured hunks or a unified diff `patch`) or a `{ before, after }` Markdown
 * string pair. */
export declare function buildMarkdownRichPreview(source: MarkdownRichPreviewSource, options?: MarkdownRichPreviewOptions): MarkdownRichPreview;
/** Expand a list of `(side, line)` anchor targets (such as inline review thread
 * positions) into paired `splitOldLines` / `splitNewLines` so lists split at
 * aligned item boundaries on both sides of the diff. */
export declare function resolveMarkdownAnchorSplitLines(source: DiffFileInput, targets: readonly MarkdownAnchorTarget[]): {
    splitOldLines: number[];
    splitNewLines: number[];
};

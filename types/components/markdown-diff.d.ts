import type { DiffViewMode } from "../utils/diff.js";
import type { MarkdownRichPreviewBlock } from "../utils/markdown-rich-preview.js";
export type MarkdownDiffViewMode = DiffViewMode;
export interface MarkdownDiffBlockContext {
    readonly block: MarkdownRichPreviewBlock;
    /** 0-based index among all preview blocks. */
    readonly index: number;
    /** 0-based index among changed blocks (`hasChanges === true`), or `-1` for unchanged blocks. */
    readonly changeIndex: number;
}
export interface MarkdownDiffHandle {
    /** Scroll the `changeIndex`-th changed block into view. Returns `false` if out of range. */
    scrollToChange(changeIndex: number, behavior?: ScrollBehavior): boolean;
    /** Number of changed blocks in the current preview. */
    getChangeCount(): number;
}

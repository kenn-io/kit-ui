import type { MarkdownDiffBlockContext, MarkdownDiffHandle, MarkdownDiffViewMode } from "./markdown-diff.js";
export type { MarkdownDiffBlockContext, MarkdownDiffHandle, MarkdownDiffViewMode };
import type { Snippet } from "svelte";
import { type MarkdownRichPreview, type MarkdownRichPreviewOptions, type MarkdownRichPreviewSource } from "../utils/markdown-rich-preview.js";
interface Props {
    /** Diff input (structured hunks, unified patch, or `{ before, after }` markdown strings).
     * Ignored when `preview` is provided directly. */
    source?: MarkdownRichPreviewSource | null | undefined;
    /** Precomputed preview from `buildMarkdownRichPreview()` (useful when the caller
     * derives block anchors or review-thread placements from the same preview). */
    preview?: MarkdownRichPreview | null | undefined;
    /** Options forwarded to `buildMarkdownRichPreview()` when `source` is used. */
    options?: MarkdownRichPreviewOptions | undefined;
    /** Unified inline diff or side-by-side split panes. */
    viewMode?: MarkdownDiffViewMode | undefined;
    /** Viewport breakpoint at which Split mode stacks vertically (`"medium"` = 760px, `"compact"` = 640px). */
    stackBreakpoint?: "compact" | "medium" | undefined;
    beforeLabel?: string | undefined;
    afterLabel?: string | undefined;
    beforeAriaLabel?: string | undefined;
    afterAriaLabel?: string | undefined;
    emptyLabel?: string | undefined;
    /** 0-based index among changed blocks to highlight during change navigation. */
    activeChangeIndex?: number | null | undefined;
    /** Called when the user clicks a changed block. */
    onChangeClick?: ((context: MarkdownDiffBlockContext, event: MouseEvent) => void) | undefined;
    /** Rendered above the diff surface (e.g. file-level review threads or toolbar). */
    header?: Snippet | undefined;
    /** Rendered below the diff surface (e.g. detached or outdated review threads). */
    footer?: Snippet | undefined;
    /** Rendered after each block in unified mode (e.g. anchored inline review threads). */
    afterBlock?: Snippet<[MarkdownDiffBlockContext]> | undefined;
    /** Rendered after each block in the split left ("before") pane. */
    afterBeforeBlock?: Snippet<[MarkdownDiffBlockContext]> | undefined;
    /** Rendered after each block in the split right ("after") pane. */
    afterAfterBlock?: Snippet<[MarkdownDiffBlockContext]> | undefined;
    /** Rendered when there are no preview blocks. */
    empty?: Snippet | undefined;
    class?: string | undefined;
}
declare const MarkdownDiff: import("svelte").Component<Props, {
    getChangeCount: () => number;
    scrollToChange: (changeIndex: number, behavior?: ScrollBehavior) => boolean;
}, "">;
type MarkdownDiff = ReturnType<typeof MarkdownDiff>;
export default MarkdownDiff;

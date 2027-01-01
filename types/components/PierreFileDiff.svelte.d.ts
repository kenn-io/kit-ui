import type { DiffContextLoadPriority, DiffContextScheduler, DiffContextSchedulerHandle, DiffFileContextText, LoadDiffFileContext, PierreDiffIndicators, PierreFileDiffHandle } from "./pierre-file-diff.js";
export type { DiffContextLoadPriority, DiffContextScheduler, DiffContextSchedulerHandle, DiffFileContextText, LoadDiffFileContext, PierreDiffIndicators, PierreFileDiffHandle, };
import type { DiffLineAnnotation, SelectedLineRange, ThemeTypes, Virtualizer } from "@pierre/diffs";
import type { WorkerPoolManager } from "@pierre/diffs/worker";
import { type Snippet } from "svelte";
import type { DiffFileInput, DiffViewMode } from "../utils/diff.js";
import { type RenderedCodeSide } from "../utils/pierre-dom.js";
interface Props {
    file: DiffFileInput | null | undefined;
    /** Whether this diff is active/visible; inactive non-virtualized diffs defer rendering. */
    active?: boolean | undefined;
    /** Generation key scoping cached file context and forwarded to `contextScheduler` (e.g. PR/commit identity). */
    contextPrefetchIdentity?: string | undefined;
    viewMode?: DiffViewMode | undefined;
    wordWrap?: boolean | undefined;
    tabWidth?: number | undefined;
    /** Diff gutter indicator style (`"bars"`, `"classic"`, or `"none"`). */
    diffIndicators?: PierreDiffIndicators | undefined;
    /** Explicit Pierre theme override; defaults to following kit-ui's `html.dark` class. */
    themeType?: ThemeTypes | undefined;
    /** Optional extra CSS injected inside `@pierre/diffs`'s shadow root after kit-ui defaults
     * (e.g. e-reader or app-specific Pierre token overrides). */
    unsafeCSS?: string | undefined;
    /** Worker pool for async Shiki highlighting. `undefined` uses kit-ui's shared pool;
     * `null` disables worker highlighting; pass an instance to manage lifecycle externally. */
    workerPool?: WorkerPoolManager | null | undefined;
    /** Defer initial rendering until an externally managed worker pool is ready (default `true`). */
    workerPoolReady?: boolean | undefined;
    /** Force plain-text rendering without Shiki tokenization. Defaults to kit-ui's
     * automation check (`syntaxHighlightingDisabledForAutomation()`). */
    disableSyntaxHighlighting?: boolean | undefined;
    /** Async loader for full before/after file contents (enables demand hunk expansion
     * and syntax-state gap prefetching). */
    loadFileContext?: LoadDiffFileContext | undefined;
    /** Optional external scheduler for prioritizing/throttling context prefetches across
     * many mounted diffs. Defaults to immediate foreground / idle-deferred background. */
    contextScheduler?: DiffContextScheduler | undefined;
    lineAnnotations?: DiffLineAnnotation<unknown>[] | undefined;
    transientLineAnnotation?: DiffLineAnnotation<unknown> | null | undefined;
    /** The active selection. Without it, the diff keeps the reader's own
     * selection; `null` shows none. */
    selectedRange?: SelectedLineRange | null | undefined;
    selectedRanges?: SelectedLineRange[] | undefined;
    enableLineSelection?: boolean | undefined;
    onLineSelected?: ((selection: SelectedLineRange | null) => void) | undefined;
    onGutterUtilityClick?: ((selection: SelectedLineRange) => void) | undefined;
    renderAnnotation?: ((annotation: DiffLineAnnotation<unknown>) => HTMLElement | undefined) | undefined;
    virtualizer?: Virtualizer | undefined;
    /** Scroll-viewport ancestor selector used for virtualized visibility checks. */
    scrollViewportSelector?: string | undefined;
    loadingLabel?: string | undefined;
    emptyLabel?: string | undefined;
    contextErrorPrefix?: string | undefined;
    retryLabel?: string | undefined;
    gutterUtilityLabel?: string | undefined;
    lineSelectLabel?: ((side: "old" | "new", lineNumber: number) => string) | undefined;
    /** Accessible label of the buttons that show unmodified lines: `up` adds
     * lines after the change above, `down` adds lines before the change
     * below, and `both` does both. */
    expandLabel?: ((direction: "up" | "down" | "both") => string) | undefined;
    /** Says on a bar of unmodified lines how many annotations those lines have. */
    hiddenAnnotationsLabel?: ((count: number) => string) | undefined;
    /** Shown on a bar of unmodified lines while the file loads to open it. */
    loadingLinesLabel?: string | undefined;
    /** Extension snippets around the diff surface. */
    header?: Snippet | undefined;
    footer?: Snippet | undefined;
    empty?: Snippet | undefined;
    class?: string | undefined;
}
declare const PierreFileDiff: import("svelte").Component<Props, {
    getHunkCount: () => number;
    scrollToLine: (lineNumber: number, side?: RenderedCodeSide, behavior?: ScrollBehavior) => boolean;
    scrollToHunk: (hunkIndex: number, behavior?: ScrollBehavior) => boolean;
}, "">;
type PierreFileDiff = ReturnType<typeof PierreFileDiff>;
export default PierreFileDiff;

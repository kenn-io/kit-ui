import type { RenderedCodeSide } from "../utils/pierre-dom.js";
export type PierreDiffIndicators = "bars" | "classic" | "none";
export type DiffContextLoadPriority = "foreground" | "background";
export interface DiffFileContextText {
    readonly oldText: string;
    readonly newText: string;
}
/** Async loader for full before/after file contents used by demand context
 * expansion and syntax-state gap prefetching. */
export type LoadDiffFileContext = (signal: AbortSignal) => Promise<DiffFileContextText>;
export interface DiffContextSchedulerHandle {
    setPriority(priority: DiffContextLoadPriority): void;
    cancel(): void;
}
/** Optional external scheduler for prioritizing and throttling syntax-context
 * prefetches across many mounted diffs (e.g. Forge's `DiffContextPrefetch`).
 * `getPriority()` passed to `run` should reflect the latest priority passed to
 * `handle.setPriority()` even while `run` is already in flight. */
export interface DiffContextScheduler {
    schedule(request: {
        readonly generation: string;
        readonly id: string;
        readonly priority: DiffContextLoadPriority;
        readonly run: (signal: AbortSignal, getPriority: () => DiffContextLoadPriority) => Promise<void>;
    }): DiffContextSchedulerHandle;
}
export interface PierreFileDiffHandle {
    /** Scroll the `hunkIndex`-th hunk into view. Returns `false` if unavailable. */
    scrollToHunk(hunkIndex: number, behavior?: ScrollBehavior): boolean;
    /** Scroll a specific 1-based line number into view. With `loadFileContext`, a
     * line between two changes is shown first, which can take a moment. Returns
     * `false` if unavailable, also for a virtualized line that is not drawn. */
    scrollToLine(lineNumber: number, side?: RenderedCodeSide, behavior?: ScrollBehavior): boolean;
    /** Number of hunks in the current diff. */
    getHunkCount(): number;
}

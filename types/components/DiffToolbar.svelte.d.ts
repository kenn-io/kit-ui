import type { Snippet } from "svelte";
import type { DiffViewMode } from "../utils/diff.js";
import type { DiffNarrowBreakpoint } from "./diff-viewer.js";
interface Props {
    /** Show the sidebar collapse/expand toggle button. */
    showSidebarToggle?: boolean | undefined;
    sidebarCollapsed?: boolean | undefined;
    sidebarToggleLabel?: string | undefined;
    onToggleSidebar?: (() => void) | undefined;
    /** Number of files marked viewed (for the progress counter). */
    viewedCount?: number | undefined;
    /** Total file count (for the progress counter). */
    totalCount?: number | undefined;
    /** Show the `{viewedCount} / {totalCount} viewed` progress indicator. */
    showViewedProgress?: boolean | undefined;
    /** Current Unified / Split layout preference. */
    viewMode?: DiffViewMode | undefined;
    /** Show the Unified / Split segmented control. */
    showLayoutToggle?: boolean | undefined;
    onViewModeChange?: ((mode: DiffViewMode) => void) | undefined;
    /** Viewport breakpoint at which the Unified/Split toggle hides and callers
     * fall back to Unified (`"compact"` = 640px, `"medium"` = 760px). */
    narrowLayoutBreakpoint?: DiffNarrowBreakpoint | undefined;
    /** Current word-wrap state (bindable). */
    wordWrap?: boolean | undefined;
    /** Show the Word Wrap toggle switch. */
    showWordWrap?: boolean | undefined;
    onWordWrapChange?: ((wrap: boolean) => void) | undefined;
    wordWrapLabel?: string | undefined;
    unifiedLabel?: string | undefined;
    splitLabel?: string | undefined;
    layoutAriaLabel?: string | undefined;
    viewedProgressLabel?: ((viewed: number, total: number) => string) | undefined;
    /** Left-side customizable metadata (chips, base SHA, diff stats, scope pickers). */
    meta?: Snippet | undefined;
    /** Right-side trailing actions after the built-in diff controls. */
    actions?: Snippet | undefined;
    class?: string | undefined;
}
declare const DiffToolbar: import("svelte").Component<Props, {}, "viewMode" | "wordWrap">;
type DiffToolbar = ReturnType<typeof DiffToolbar>;
export default DiffToolbar;

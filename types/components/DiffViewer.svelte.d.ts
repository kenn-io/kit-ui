import type { DiffFallbackHunk, DiffFileChangeFilter, DiffFileCounts, DiffFileEntry, DiffFileGroup, DiffFileSlotContext, DiffFileViewerMode, DiffMainSlotContext, DiffNarrowBreakpoint, DiffViewerFile, DiffViewerHandle, GroupedDiffFiles, GroupDiffFilesOptions } from "./diff-viewer.js";
export type { DiffFallbackHunk, DiffFileChangeFilter, DiffFileCounts, DiffFileEntry, DiffFileGroup, DiffFileSlotContext, DiffFileViewerMode, DiffMainSlotContext, DiffNarrowBreakpoint, DiffViewerFile, DiffViewerHandle, GroupedDiffFiles, GroupDiffFilesOptions, };
import { type Snippet } from "svelte";
import type { DiffViewMode } from "../utils/diff.js";
import type { MarkdownDiffBlockContext } from "./markdown-diff.js";
interface Props {
    files: readonly DiffViewerFile[];
    /** Selected file path (bindable). Leave `undefined` to auto-select the first
     * non-deleted file; pass `null` to show `customPane` or `noSelectionLabel`. */
    selectedPath?: string | null | undefined;
    onSelectFile?: ((path: string) => void) | undefined;
    /** Unified / Split preference (bindable). Automatically falls back to
     * `"unified"` at or below `narrowLayoutBreakpoint`. */
    viewMode?: DiffViewMode | undefined;
    onViewModeChange?: ((mode: DiffViewMode) => void) | undefined;
    /** Word-wrap preference for source diffs (bindable). */
    wordWrap?: boolean | undefined;
    onWordWrapChange?: ((wrap: boolean) => void) | undefined;
    /** Map of `file.path -> viewed` flags (bindable). */
    viewedPaths?: Record<string, boolean> | undefined;
    onToggleViewed?: ((path: string, viewed: boolean) => void) | undefined;
    /** Per-file `"rendered" | "diff"` override map (bindable). */
    fileViews?: Record<string, DiffFileViewerMode> | undefined;
    onFileViewChange?: ((path: string, view: DiffFileViewerMode) => void) | undefined;
    /** Sidebar file-tree search query (bindable). */
    query?: string | undefined;
    /** Sidebar change-type filter (bindable). */
    filter?: DiffFileChangeFilter | undefined;
    /** Sidebar collapsed state (bindable). Auto-collapses below 900px. */
    sidebarCollapsed?: boolean | undefined;
    sidebarWidth?: number | undefined;
    minSidebarWidth?: number | undefined;
    maxSidebarWidth?: number | undefined;
    onSidebarResize?: ((width: number) => void) | undefined;
    hideSidebar?: boolean | undefined;
    showSearch?: boolean | "auto" | undefined;
    showChangeFilter?: boolean | "auto" | undefined;
    separateDeleted?: boolean | undefined;
    autoCollapseDeletedThreshold?: number | false | undefined;
    rootLabel?: string | undefined;
    searchPlaceholder?: string | undefined;
    sidebarAriaLabel?: string | undefined;
    /** Show viewed progress in the toolbar and Viewed checkbox in file headers. */
    showViewedControls?: boolean | undefined;
    /** Show Unified / Split segmented control in the toolbar. */
    showLayoutToggle?: boolean | undefined;
    /** Show Word Wrap toggle (`"diff-only"` shows it only for source diffs). */
    showWordWrap?: boolean | "diff-only" | undefined;
    /** Viewport breakpoint at which Unified/Split hides and falls back to Unified. */
    narrowLayoutBreakpoint?: DiffNarrowBreakpoint | undefined;
    /** Render `customPane` instead of the active file view (e.g. Overview & PR). */
    showCustomPane?: boolean | undefined;
    /** Number of custom changes rendered above `MarkdownDiff` (e.g. frontmatter
     * edits) that participate in Previous/Next change stepping. */
    leadingChangeCount?: number | ((file: DiffViewerFile) => number) | undefined;
    /** Called when stepping selects a leading change (`0 <= index < leadingChangeCount`). */
    onStepLeadingChange?: ((file: DiffViewerFile, index: number) => void) | undefined;
    /** Called when stepping selects a hunk in source diff view. */
    onStepHunk?: ((file: DiffViewerFile, hunkIndex: number) => void) | undefined;
    /** Called when the rendered Markdown container mounts or updates; return a
     * cleanup function to run on teardown (e.g. Mermaid or draft-link hooks). */
    onRenderedRoot?: ((root: HTMLElement, file: DiffViewerFile) => void | (() => void)) | undefined;
    /** Enable built-in diff keyboard shortcuts (`/`, `[`, `]`, `v`, `d`, `s`, `w`, `n`, `p`). */
    enableShortcuts?: boolean | undefined;
    /** Temporarily pause keyboard shortcuts without unregistering them. */
    shortcutsActive?: boolean | undefined;
    emptyLabel?: string | undefined;
    /** Shown when `files` is non-empty, `selectedPath` is explicitly `null`, and
     * no `customPane` is supplied. */
    noSelectionLabel?: string | undefined;
    emptyDiffLabel?: string | undefined;
    binaryLabel?: string | undefined;
    markdownBeforeLabel?: string | undefined;
    markdownAfterLabel?: string | undefined;
    /** Toolbar left metadata snippet. */
    toolbarMeta?: Snippet | undefined;
    /** Toolbar trailing actions snippet. */
    toolbarActions?: Snippet | undefined;
    /** Optional strip between the toolbar and sidebar layout (e.g. summary or stale banner). */
    subbar?: Snippet | undefined;
    /** Custom items above search in the sidebar (e.g. Overview & PR button). */
    sidebarTop?: Snippet | undefined;
    /** Optional trailing slot on each file-tree row. */
    fileTrailing?: Snippet<[DiffFileEntry<DiffViewerFile>]> | undefined;
    /** Custom main pane shown when `showCustomPane` is true or no file is selected. */
    customPane?: Snippet | undefined;
    /** Complete main-pane override (e.g. Forge's virtualized stacked scroll view). */
    main?: Snippet<[DiffMainSlotContext]> | undefined;
    /** Extra badges/metadata in the active file header. */
    fileIdentityExtra?: Snippet<[DiffFileSlotContext]> | undefined;
    /** Extra controls in the active file header (e.g. Changes / Full page toggle). */
    fileHeaderControls?: Snippet<[DiffFileSlotContext]> | undefined;
    /** Content above the active file's diff (e.g. frontmatter diff strip or file-level threads). */
    beforeFileContent?: Snippet<[DiffFileSlotContext]> | undefined;
    /** Content below the active file's diff (e.g. detached review threads). */
    afterFileContent?: Snippet<[DiffFileSlotContext]> | undefined;
    /** Source diff surface renderer when the active file is in `"diff"` view. */
    sourceDiff?: Snippet<[DiffFileSlotContext]> | undefined;
    /** Forwarded `MarkdownDiff` extension slots. */
    markdownHeader?: Snippet<[DiffFileSlotContext]> | undefined;
    markdownFooter?: Snippet<[DiffFileSlotContext]> | undefined;
    markdownAfterBlock?: Snippet<[DiffFileSlotContext, MarkdownDiffBlockContext]> | undefined;
    markdownAfterBeforeBlock?: Snippet<[DiffFileSlotContext, MarkdownDiffBlockContext]> | undefined;
    markdownAfterAfterBlock?: Snippet<[DiffFileSlotContext, MarkdownDiffBlockContext]> | undefined;
    class?: string | undefined;
}
declare const DiffViewer: import("svelte").Component<Props, {
    resetScroll: () => void;
    selectFile: (path: string) => void;
    stepFile: (delta: -1 | 1) => void;
    stepChange: (delta: -1 | 1) => void;
    stepHunk: (delta: -1 | 1) => void;
    focusFilter: () => void;
}, "query" | "filter" | "viewMode" | "wordWrap" | "selectedPath" | "viewedPaths" | "fileViews" | "sidebarCollapsed">;
type DiffViewer = ReturnType<typeof DiffViewer>;
export default DiffViewer;

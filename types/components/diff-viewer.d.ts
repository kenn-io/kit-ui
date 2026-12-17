import type { ChipTone } from "./chip.js";
import { type DiffFileInput, type DiffFileStatus, type DiffViewMode } from "../utils/diff.js";
import type { MarkdownRichPreview, MarkdownRichPreviewOptions, MarkdownRichPreviewSource } from "../utils/markdown-rich-preview.js";
export type DiffFileViewerMode = "rendered" | "diff";
export type DiffFileChangeFilter = "all" | "changed" | "deleted";
export type DiffNarrowBreakpoint = "compact" | "medium";
/** A file entry displayed by `DiffViewer`, `PierreDiffViewer`, `DiffFileTree`,
 * and `DiffFileHeader`. Extends `DiffFileInput` so Forge's `DiffFile` and
 * patch-based diff items map with minimal adaptation. */
export interface DiffViewerFile extends DiffFileInput {
    /** Number of added lines (shown in `DiffStats` when present). */
    additions?: number | undefined;
    /** Number of deleted lines (shown in `DiffStats` when present). */
    deletions?: number | undefined;
    /** True for binary files with no textual diff. */
    isBinary?: boolean | undefined;
    /** Optional display badge/label for the file action (e.g. "Added", "Deleted"). */
    statusLabel?: string | undefined;
    /** Optional semantic tone for `statusLabel`. */
    statusTone?: ChipTone | undefined;
    /** Optional rich Markdown diff source (enables per-file Rendered/Diff toggle). */
    markdownSource?: MarkdownRichPreviewSource | null | undefined;
    /** Optional precomputed Markdown rich preview (takes precedence over `markdownSource`). */
    markdownPreview?: MarkdownRichPreview | null | undefined;
    /** Optional `MarkdownDiff` options for this file. */
    markdownOptions?: MarkdownRichPreviewOptions | undefined;
    /** Default view when the file has rendered Markdown support (`"rendered"` or `"diff"`). */
    defaultView?: DiffFileViewerMode | undefined;
    /** Optional stable DOM anchor ID for this file's container. */
    anchorId?: string | undefined;
}
export interface DiffFileEntry<T extends DiffViewerFile = DiffViewerFile> {
    readonly file: T;
    readonly index: number;
    readonly status: DiffFileStatus;
    readonly directory: string;
    readonly name: string;
}
export interface DiffFileGroup<T extends DiffViewerFile = DiffViewerFile> {
    readonly key: string;
    readonly directory: string;
    readonly label: string;
    readonly deleted: boolean;
    readonly collapsedByDefault: boolean;
    readonly files: readonly DiffFileEntry<T>[];
}
export interface DiffFileCounts {
    readonly total: number;
    readonly changed: number;
    readonly added: number;
    readonly modified: number;
    readonly deleted: number;
    readonly renamed: number;
}
export interface GroupedDiffFiles<T extends DiffViewerFile = DiffViewerFile> {
    readonly counts: DiffFileCounts;
    readonly groups: readonly DiffFileGroup<T>[];
    readonly orderedFiles: readonly DiffFileEntry<T>[];
}
export interface GroupDiffFilesOptions {
    /** Case-insensitive substring filter matched against `path` and `old_path`. */
    query?: string | undefined;
    /** Optional change-type filter (`"all"`, `"changed"`, or `"deleted"`). */
    filter?: DiffFileChangeFilter | undefined;
    /** Group deleted files in separate directory sections after changed files (default `true`). */
    separateDeleted?: boolean | undefined;
    /** Auto-collapse deleted directory groups with at least this many files (default `5`;
     * set `0` or `false` to disable auto-collapse). */
    autoCollapseDeletedThreshold?: number | false | undefined;
    /** Directory label for files at the repository root (default `"Repository root"`). */
    rootLabel?: string | undefined;
}
export interface DiffFileSlotContext {
    readonly file: DiffViewerFile;
    readonly index: number;
    readonly status: DiffFileStatus;
    readonly view: DiffFileViewerMode;
    readonly viewMode: DiffViewMode;
    readonly wordWrap: boolean;
    /** 0-based active change index across leading + Markdown body changes, or `null`. */
    readonly activeChangeIndex: number | null;
    /** 0-based active hunk index in source diff view, or `-1`. */
    readonly activeHunkIndex: number;
}
export interface DiffMainSlotContext {
    readonly files: readonly DiffViewerFile[];
    readonly grouped: GroupedDiffFiles<DiffViewerFile>;
    readonly selectedPath: string | null;
    readonly activeFile: DiffViewerFile | null;
    readonly viewMode: DiffViewMode;
    readonly wordWrap: boolean;
    readonly narrowLayout: boolean;
    readonly narrowSidebar: boolean;
    readonly viewedPaths: Readonly<Record<string, boolean>>;
    readonly selectFile: (path: string) => void;
    readonly toggleViewed: (path: string, next?: boolean) => void;
}
export interface DiffViewerHandle {
    selectFile(path: string): void;
    stepFile(delta: -1 | 1): void;
    stepChange(delta: -1 | 1): void;
    stepHunk(delta: -1 | 1): void;
    focusFilter(): void;
    resetScroll(): void;
}
export declare const DEFAULT_AUTO_COLLAPSE_DELETED_THRESHOLD = 5;
/** Normalize raw status strings (such as `"delete"`, `"add"`, `"renamed"`) into
 * a canonical `DiffFileStatus`. */
export declare function normalizeDiffFileStatus(status?: string): DiffFileStatus;
/** Single-letter status badge glyph for file-tree rows. */
export declare function diffFileStatusLetter(status: DiffFileStatus): string;
/** Split a repository-relative path into its directory prefix and basename. */
export declare function splitDiffFilePath(repoPath: string): {
    directory: string;
    name: string;
};
/** Format a file path for headers, showing `old_path -> path` on renames. */
export declare function formatDiffFileDisplayPath(file: Pick<DiffFileInput, "path" | "old_path" | "status">): string;
/** Check whether a file has rich Markdown diff data available. */
export declare function fileHasMarkdownPreview(file: DiffViewerFile | null | undefined): boolean;
/** Count hunks in a `DiffFileInput` from structured hunks or unified diff patch. */
export declare function diffFileHunkCount(file: DiffFileInput | null | undefined): number;
export interface DiffFallbackHunk {
    readonly index: number;
    readonly header: string;
    readonly text: string;
}
/** Build fallback plain-text hunk blocks from structured `file.hunks` or
 * unified `file.patch` so the root `DiffViewer` can render and step through
 * hunks without `@pierre/diffs`. */
export declare function diffFileFallbackHunks(file: DiffFileInput | null | undefined): DiffFallbackHunk[];
/** Group and filter diff files by directory. By default changed files come first
 * sorted by directory, followed by deleted files grouped by directory; bulk
 * deleted directories (e.g. folded `changelog.d` fragments) default to collapsed
 * unless the user is actively searching or filtering to deleted files. */
export declare function groupDiffFiles<T extends DiffViewerFile>(files: readonly T[], options?: GroupDiffFilesOptions): GroupedDiffFiles<T>;
/** Pick the initial file to show: the first non-deleted file, falling back to
 * the first file in the list, or `null` when empty. */
export declare function defaultSelectedDiffPath(files: readonly DiffViewerFile[]): string | null;

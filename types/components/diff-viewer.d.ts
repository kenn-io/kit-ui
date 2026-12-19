import type { ChipTone } from "./chip.js";
import { type DiffFileInput, type DiffFileStatus, type DiffViewMode } from "../utils/diff.js";
import type { MarkdownRichPreview, MarkdownRichPreviewOptions, MarkdownRichPreviewSource } from "../utils/markdown-rich-preview.js";
export type DiffFileViewerMode = "rendered" | "diff";
export type DiffFileChangeFilter = "all" | "changed" | "deleted";
export type DiffNarrowBreakpoint = "compact" | "medium";
/** A file entry displayed by `DiffViewer` and `PierreDiffViewer`. */
export interface DiffViewerFile extends DiffFileInput {
    additions?: number | undefined;
    deletions?: number | undefined;
    isBinary?: boolean | undefined;
    statusLabel?: string | undefined;
    statusTone?: ChipTone | undefined;
    markdownSource?: MarkdownRichPreviewSource | null | undefined;
    markdownPreview?: MarkdownRichPreview | null | undefined;
    markdownOptions?: MarkdownRichPreviewOptions | undefined;
    defaultView?: DiffFileViewerMode | undefined;
    anchorId?: string | undefined;
}
export interface DiffFileEntry<T extends DiffViewerFile = DiffViewerFile> {
    readonly file: T;
    readonly index: number;
    readonly status: DiffFileStatus;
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
export interface GroupedDiffFiles<T extends DiffViewerFile = DiffViewerFile> {
    readonly counts: {
        readonly total: number;
        readonly changed: number;
        readonly deleted: number;
    };
    readonly groups: readonly DiffFileGroup<T>[];
    readonly orderedFiles: readonly DiffFileEntry<T>[];
}
export interface GroupDiffFilesOptions {
    query?: string | undefined;
    filter?: DiffFileChangeFilter | undefined;
    separateDeleted?: boolean | undefined;
    autoCollapseDeletedThreshold?: number | false | undefined;
}
export interface DiffFileSlotContext {
    readonly file: DiffViewerFile;
    readonly index: number;
    readonly status: DiffFileStatus;
    readonly view: DiffFileViewerMode;
    readonly viewMode: DiffViewMode;
    readonly wordWrap: boolean;
    readonly activeChangeIndex: number | null;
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
/** Normalize raw status strings (such as `"delete"`, `"add"`, `"renamed"`) into
 * a canonical `DiffFileStatus`. */
export declare function normalizeDiffFileStatus(status?: string): DiffFileStatus;
/** Format a file path for headers, showing `old_path -> path` on renames. */
export declare function formatDiffFileDisplayPath(file: Pick<DiffFileInput, "path" | "old_path" | "status">): string;
/** Count hunks in a `DiffFileInput` from structured hunks or unified diff patch. */
export declare function diffFileHunkCount(file: DiffFileInput | null | undefined): number;
/** Group and filter diff files by directory, placing changed directories before
 * deleted directories and auto-collapsing bulk-deleted directories. */
export declare function groupDiffFiles<T extends DiffViewerFile>(files: readonly T[], options?: GroupDiffFilesOptions): GroupedDiffFiles<T>;
/** Pick the first non-deleted file, falling back to the first file, or `null`. */
export declare function defaultSelectedDiffPath(files: readonly DiffViewerFile[]): string | null;

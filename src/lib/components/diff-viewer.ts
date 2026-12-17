import type { ChipTone } from "./chip.js";
import {
  parseUnifiedDiffHunks,
  type DiffFileInput,
  type DiffFileStatus,
  type DiffViewMode,
} from "../utils/diff.js";
import type {
  MarkdownRichPreview,
  MarkdownRichPreviewOptions,
  MarkdownRichPreviewSource,
} from "../utils/markdown-rich-preview.js";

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

export const DEFAULT_AUTO_COLLAPSE_DELETED_THRESHOLD = 5;

/** Normalize raw status strings (such as `"delete"`, `"add"`, `"renamed"`) into
 * a canonical `DiffFileStatus`. */
export function normalizeDiffFileStatus(status?: string): DiffFileStatus {
  switch (status?.trim().toLowerCase()) {
    case "add":
    case "added":
      return "added";
    case "delete":
    case "deleted":
    case "remove":
    case "removed":
      return "deleted";
    case "rename":
    case "renamed":
      return "renamed";
    case "copy":
    case "copied":
      return "copied";
    default:
      return "modified";
  }
}

/** Single-letter status badge glyph for file-tree rows. */
export function diffFileStatusLetter(status: DiffFileStatus): string {
  switch (status) {
    case "added":
      return "A";
    case "deleted":
      return "D";
    case "renamed":
      return "R";
    case "copied":
      return "C";
    default:
      return "M";
  }
}

/** Split a repository-relative path into its directory prefix and basename. */
export function splitDiffFilePath(repoPath: string): { directory: string; name: string } {
  const slash = repoPath.lastIndexOf("/");
  if (slash < 0) return { directory: "", name: repoPath };
  return { directory: repoPath.slice(0, slash), name: repoPath.slice(slash + 1) };
}

/** Format a file path for headers, showing `old_path -> path` on renames. */
export function formatDiffFileDisplayPath(
  file: Pick<DiffFileInput, "path" | "old_path" | "status">,
): string {
  const status = normalizeDiffFileStatus(file.status);
  if (
    (status === "renamed" || status === "copied") &&
    file.old_path &&
    file.old_path !== file.path
  ) {
    return `${file.old_path} -> ${file.path}`;
  }
  return file.path;
}

/** Check whether a file has rich Markdown diff data available. */
export function fileHasMarkdownPreview(file: DiffViewerFile | null | undefined): boolean {
  return Boolean(file && (file.markdownPreview != null || file.markdownSource != null));
}

function resolveDiffHunks(file: DiffFileInput | null | undefined) {
  if (!file) return [];
  if (file.hunks && file.hunks.length > 0) {
    const hasStructuredLines = file.hunks.every((hunk) => hunk.lines != null);
    if (hasStructuredLines || !file.patch) return file.hunks;
    const parsed = parseUnifiedDiffHunks(file.patch);
    return parsed.length > 0 ? parsed : file.hunks;
  }
  return file.patch ? parseUnifiedDiffHunks(file.patch) : [];
}

/** Count hunks in a `DiffFileInput` from structured hunks or unified diff patch. */
export function diffFileHunkCount(file: DiffFileInput | null | undefined): number {
  return resolveDiffHunks(file).length;
}

/** Build fallback plain-text hunk blocks from structured `file.hunks` or
 * unified `file.patch` so the root `DiffViewer` can render and step through
 * hunks without `@pierre/diffs`. */
export function diffFileFallbackHunks(file: DiffFileInput | null | undefined): string[] {
  const hunks = resolveDiffHunks(file);
  if (hunks.length === 0) return [];
  return hunks.map((hunk) => {
    const header = `@@ -${hunk.old_start},${hunk.old_count} +${hunk.new_start},${hunk.new_count} @@${hunk.section ? ` ${hunk.section}` : ""}`;
    const bodyLines = (hunk.lines ?? []).flatMap((line) => {
      const prefix = line.type === "add" ? "+" : line.type === "delete" ? "-" : " ";
      const text = `${prefix}${line.content}`;
      return line.no_newline ? [text, "\\ No newline at end of file"] : [text];
    });
    return [header, ...bodyLines].join("\n");
  });
}

/** Group and filter diff files by directory. By default changed files come first
 * sorted by directory, followed by deleted files grouped by directory; bulk
 * deleted directories (e.g. folded `changelog.d` fragments) default to collapsed
 * unless the user is actively searching or filtering to deleted files. */
export function groupDiffFiles<T extends DiffViewerFile>(
  files: readonly T[],
  options: GroupDiffFilesOptions = {},
): GroupedDiffFiles<T> {
  let changed = 0;
  let added = 0;
  let modified = 0;
  let deleted = 0;
  let renamed = 0;

  const query = (options.query ?? "").trim().toLowerCase();
  const filter = options.filter ?? "all";
  const separateDeleted = options.separateDeleted ?? true;
  const threshold =
    options.autoCollapseDeletedThreshold === false
      ? 0
      : (options.autoCollapseDeletedThreshold ?? DEFAULT_AUTO_COLLAPSE_DELETED_THRESHOLD);
  const rootLabel = options.rootLabel ?? "Repository root";

  const primaryByDir = new Map<string, DiffFileEntry<T>[]>();
  const deletedByDir = new Map<string, DiffFileEntry<T>[]>();

  files.forEach((file, index) => {
    const status = normalizeDiffFileStatus(file.status);
    if (status === "deleted") {
      deleted += 1;
    } else {
      changed += 1;
      if (status === "added") added += 1;
      else if (status === "renamed" || status === "copied") renamed += 1;
      else modified += 1;
    }

    if (filter === "changed" && status === "deleted") return;
    if (filter === "deleted" && status !== "deleted") return;
    if (query) {
      const pathMatch = file.path.toLowerCase().includes(query);
      const oldPathMatch = file.old_path ? file.old_path.toLowerCase().includes(query) : false;
      if (!pathMatch && !oldPathMatch) return;
    }

    const { directory, name } = splitDiffFilePath(file.path);
    const entry: DiffFileEntry<T> = { file, index, status, directory, name };
    const bucket = separateDeleted && status === "deleted" ? deletedByDir : primaryByDir;
    const list = bucket.get(directory);
    if (list) list.push(entry);
    else bucket.set(directory, [entry]);
  });

  const toGroups = (
    bucket: Map<string, DiffFileEntry<T>[]>,
    isDeletedGroup: boolean,
  ): DiffFileGroup<T>[] =>
    Array.from(bucket.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([directory, entries]) => ({
        key: `${isDeletedGroup ? "del" : "chg"}:${directory}`,
        directory,
        label: directory || rootLabel,
        deleted: isDeletedGroup,
        collapsedByDefault:
          isDeletedGroup &&
          !query &&
          filter !== "deleted" &&
          threshold > 0 &&
          entries.length >= threshold,
        files: entries,
      }));

  const groups = [...toGroups(primaryByDir, false), ...toGroups(deletedByDir, true)];
  const orderedFiles = groups.flatMap((group) => group.files);

  return {
    counts: {
      total: files.length,
      changed,
      added,
      modified,
      deleted,
      renamed,
    },
    groups,
    orderedFiles,
  };
}

/** Pick the initial file to show: the first non-deleted file, falling back to
 * the first file in the list, or `null` when empty. */
export function defaultSelectedDiffPath(files: readonly DiffViewerFile[]): string | null {
  if (files.length === 0) return null;
  const firstChanged = files.find((file) => normalizeDiffFileStatus(file.status) !== "deleted");
  return (firstChanged ?? files[0]!).path;
}

import type { ChipTone } from "./chip.js";
import {
  effectiveDiffHunks,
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
  readonly counts: { readonly total: number; readonly changed: number; readonly deleted: number };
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

const STATUS_ALIASES: Record<string, DiffFileStatus> = {
  add: "added",
  added: "added",
  delete: "deleted",
  deleted: "deleted",
  remove: "deleted",
  removed: "deleted",
  rename: "renamed",
  renamed: "renamed",
  copy: "copied",
  copied: "copied",
};

/** Normalize raw status strings (such as `"delete"`, `"add"`, `"renamed"`) into
 * a canonical `DiffFileStatus`. */
export function normalizeDiffFileStatus(status?: string): DiffFileStatus {
  return STATUS_ALIASES[status?.trim().toLowerCase() ?? ""] ?? "modified";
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

/** Count hunks in a `DiffFileInput` from structured hunks or unified diff patch. */
export function diffFileHunkCount(file: DiffFileInput | null | undefined): number {
  return effectiveDiffHunks(file).length;
}

/** Group and filter diff files by directory, placing changed directories before
 * deleted directories and auto-collapsing bulk-deleted directories. */
export function groupDiffFiles<T extends DiffViewerFile>(
  files: readonly T[],
  options: GroupDiffFilesOptions = {},
): GroupedDiffFiles<T> {
  let changed = 0;
  let deleted = 0;
  const query = (options.query ?? "").trim().toLowerCase();
  const filter = options.filter ?? "all";
  const separateDeleted = options.separateDeleted ?? true;
  const threshold =
    options.autoCollapseDeletedThreshold === false
      ? 0
      : (options.autoCollapseDeletedThreshold ?? 5);

  const primaryByDir = new Map<string, DiffFileEntry<T>[]>();
  const deletedByDir = new Map<string, DiffFileEntry<T>[]>();

  for (let index = 0; index < files.length; index += 1) {
    const file = files[index]!;
    const status = normalizeDiffFileStatus(file.status);
    if (status === "deleted") deleted += 1;
    else changed += 1;

    if (
      (filter === "changed" && status === "deleted") ||
      (filter === "deleted" && status !== "deleted") ||
      (query &&
        !file.path.toLowerCase().includes(query) &&
        !file.old_path?.toLowerCase().includes(query))
    ) {
      continue;
    }

    const slash = file.path.lastIndexOf("/");
    const directory = slash < 0 ? "" : file.path.slice(0, slash);
    const entry: DiffFileEntry<T> = {
      file,
      index,
      status,
      name: slash < 0 ? file.path : file.path.slice(slash + 1),
    };
    const bucket = separateDeleted && status === "deleted" ? deletedByDir : primaryByDir;
    const list = bucket.get(directory);
    if (list) list.push(entry);
    else bucket.set(directory, [entry]);
  }

  const groups: DiffFileGroup<T>[] = [];
  const appendGroups = (bucket: Map<string, DiffFileEntry<T>[]>, isDeleted: boolean) => {
    for (const [directory, entries] of Array.from(bucket.entries()).sort(([a], [b]) =>
      a.localeCompare(b),
    )) {
      groups.push({
        key: `${isDeleted ? "del" : "chg"}:${directory}`,
        directory,
        label: directory || "Repository root",
        deleted: isDeleted,
        collapsedByDefault:
          isDeleted &&
          !query &&
          filter !== "deleted" &&
          threshold > 0 &&
          entries.length >= threshold,
        files: entries,
      });
    }
  };
  appendGroups(primaryByDir, false);
  appendGroups(deletedByDir, true);

  return {
    counts: { total: files.length, changed, deleted },
    groups,
    orderedFiles: groups.flatMap((group) => group.files),
  };
}

/** Pick the first non-deleted file, falling back to the first file, or `null`. */
export function defaultSelectedDiffPath(files: readonly DiffViewerFile[]): string | null {
  if (files.length === 0) return null;
  return (files.find((file) => normalizeDiffFileStatus(file.status) !== "deleted") ?? files[0]!)
    .path;
}

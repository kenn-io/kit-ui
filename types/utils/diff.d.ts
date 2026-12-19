/**
 * Shared app-agnostic diff data shapes and unified-diff parsing helpers used
 * by both `MarkdownDiff` and `PierreFileDiff`.
 */
export type DiffViewMode = "unified" | "split";
export type DiffFileStatus = "added" | "modified" | "deleted" | "renamed" | "copied";
export interface DiffLine {
    type: "context" | "add" | "delete";
    content: string;
    old_num?: number | undefined;
    new_num?: number | undefined;
    no_newline?: boolean | undefined;
}
export interface DiffHunk {
    old_start: number;
    old_count: number;
    new_start: number;
    new_count: number;
    section?: string | undefined;
    lines: readonly DiffLine[] | null | undefined;
}
/** Structural diff file accepted by kit-ui diff viewers and helpers.
 * Matches Forge's `DiffFile` directly and also accepts patch-only payloads
 * (such as unified-diff file entries) without requiring unused fields. */
export interface DiffFileInput {
    path: string;
    old_path?: string | undefined;
    status?: DiffFileStatus | (string & {}) | undefined;
    patch?: string | undefined;
    hunks?: readonly DiffHunk[] | null | undefined;
}
export interface NormalizedDiffFile {
    path: string;
    old_path: string;
    status: string;
    patch: string;
    hunks: readonly DiffHunk[];
}
/** Parse standard unified-diff `@@ ... @@` hunks from a single-file patch.
 * Returns an empty array for empty, binary, or header-only patches. */
export declare function parseUnifiedDiffHunks(patch: string): DiffHunk[];
/** Return structured hunks for a file, falling back to parsing `patch` when
 * structured hunks are absent or omit line bodies. */
export declare function effectiveDiffHunks(file: DiffFileInput | null | undefined): readonly DiffHunk[];

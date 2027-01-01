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

// The `s` flag lets the section heading hold any character, such as U+2028.
const HUNK_HEADER_RE = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(?:\s?(.*))?$/s;

/** Parse standard unified-diff `@@ ... @@` hunks from a single-file patch.
 * Returns an empty array for empty, binary, or header-only patches. */
export function parseUnifiedDiffHunks(patch: string): DiffHunk[] {
  if (!patch) return [];
  const rawLines = patch.split("\n");
  if (rawLines.at(-1) === "") rawLines.pop();

  const hunks: DiffHunk[] = [];
  let current: (DiffHunk & { lines: DiffLine[] }) | null = null;
  let oldLine = 0;
  let newLine = 0;

  for (const rawLine of rawLines) {
    const headerLine = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;
    const header = HUNK_HEADER_RE.exec(headerLine);
    if (header) {
      const oldStart = Number.parseInt(header[1]!, 10);
      const oldCount = header[2] !== undefined ? Number.parseInt(header[2], 10) : 1;
      const newStart = Number.parseInt(header[3]!, 10);
      const newCount = header[4] !== undefined ? Number.parseInt(header[4], 10) : 1;
      const section = header[5]?.trim() || undefined;
      current = {
        old_start: oldStart,
        old_count: oldCount,
        new_start: newStart,
        new_count: newCount,
        ...(section !== undefined ? { section } : {}),
        lines: [],
      };
      hunks.push(current);
      oldLine = oldStart;
      newLine = newStart;
      continue;
    }

    if (!current) continue;

    if (rawLine.startsWith("\\ No newline at end of file")) {
      const previous = current.lines.at(-1);
      if (previous) previous.no_newline = true;
      continue;
    }

    const prefix = rawLine[0];
    if (prefix === "+") {
      current.lines.push({
        type: "add",
        content: rawLine.slice(1),
        new_num: newLine,
      });
      newLine += 1;
    } else if (prefix === "-") {
      current.lines.push({
        type: "delete",
        content: rawLine.slice(1),
        old_num: oldLine,
      });
      oldLine += 1;
    } else if (prefix === " ") {
      current.lines.push({
        type: "context",
        content: rawLine.slice(1),
        old_num: oldLine,
        new_num: newLine,
      });
      oldLine += 1;
      newLine += 1;
    } else if (rawLine === "") {
      // Some patch emitters omit the leading space on blank context lines.
      current.lines.push({
        type: "context",
        content: "",
        old_num: oldLine,
        new_num: newLine,
      });
      oldLine += 1;
      newLine += 1;
    }
  }

  return hunks;
}

/** Return structured hunks for a file, falling back to parsing `patch` when
 * structured hunks are absent or omit line bodies. */
export function effectiveDiffHunks(file: DiffFileInput | null | undefined): readonly DiffHunk[] {
  if (!file) return [];
  if (file.hunks && file.hunks.length > 0) {
    const hasStructuredLines = file.hunks.every((hunk) => hunk.lines != null);
    if (hasStructuredLines || !file.patch) return file.hunks;
    const parsed = parseUnifiedDiffHunks(file.patch);
    return parsed.length > 0 ? parsed : file.hunks;
  }
  return file.patch ? parseUnifiedDiffHunks(file.patch) : [];
}

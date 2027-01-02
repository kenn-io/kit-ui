/**
 * Patch parsing, sparse/full context synthesis, cache keys, and language
 * detection for `@pierre/diffs`.
 *
 * Extracted from Forge's `components/diff/pierre-diff.ts` and
 * `components/diff/file-language.ts`.
 */

import { getFiletypeFromFileName, parsePatchFiles, processFile } from "@pierre/diffs";
import type { FileContents, FileDiffMetadata, SupportedLanguages, ThemeTypes } from "@pierre/diffs";
import {
  effectiveDiffHunks,
  type DiffFileInput,
  type DiffHunk,
  type NormalizedDiffFile,
} from "./diff.js";
import {
  ensurePierreDefaultExtensions,
  syntaxHighlightingDisabledForAutomation,
} from "./pierre-worker-pool.js";

export interface ParsePierreFileDiffOptions {
  enableDemandContextExpansion?: boolean | undefined;
  /** Override automation plain-text mode (defaults to `syntaxHighlightingDisabledForAutomation()`). */
  disableSyntaxHighlighting?: boolean | undefined;
}

export type PierreDiffDebugDetails = Record<string, unknown>;

const debugDiffStorageKey = "kit-ui:debug:diff";
const maxSparseContextLine = 50_000;
const syntheticPatchFiles = new WeakSet<NormalizedDiffFile>();

// Objective-C, Wolfram, and MATLAB all use `.m`, so the extension alone cannot
// pick a grammar. These checks follow GitHub Linguist's `.m` heuristics, in its
// order: Objective-C directives first, because C function pointers such as
// `(*callback)` also look like the start of a Wolfram comment.
const objectiveCPattern =
  /^\s*(@(interface|class|protocol|property|end|synchronised|selector|implementation)\b|#import\s+.+\.h[">])/m;
const wolframCommentStartPattern = /\(\*/;
const wolframCommentEndPattern = /\*\)$/m;
const matlabCommentPattern = /^\s*%/m;

/** Pick the syntax-highlighting grammar for a file. Text heuristics apply only
 * for `.m`; every other path delegates to `@pierre/diffs`'s filename mapping. */
export function fileLanguage(path: string, text: string): SupportedLanguages {
  if (!path.endsWith(".m")) return getFiletypeFromFileName(path);
  if (objectiveCPattern.test(text)) return "objective-c";
  if (wolframCommentStartPattern.test(text) && wolframCommentEndPattern.test(text)) {
    return "wolfram";
  }
  if (matlabCommentPattern.test(text)) return "matlab";
  return "objective-c";
}

function withAutomationLanguage(
  meta: FileDiffMetadata | undefined,
  disableSyntaxHighlighting: boolean | undefined,
): FileDiffMetadata | undefined {
  const skip = disableSyntaxHighlighting ?? syntaxHighlightingDisabledForAutomation();
  if (!meta || !skip) return meta;
  return {
    ...meta,
    lang: "text",
    cacheKey: meta.cacheKey ? `${meta.cacheKey}:plain` : undefined,
  };
}

/** Resolve `@pierre/diffs`'s `ThemeTypes` from kit-ui's root `html.dark` class. */
export function appThemeType(): ThemeTypes {
  if (typeof document === "undefined") return "system";
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

/** Parse a `DiffFileInput` into `@pierre/diffs` metadata, optionally building
 * sparse contents so Pierre renders hunk-expansion controls before full file
 * contents are fetched. */
export function parsePierreFileDiff(
  file: DiffFileInput,
  options: ParsePierreFileDiffOptions = {},
): FileDiffMetadata | undefined {
  ensurePierreDefaultExtensions();
  const patchedFile = diffFileWithPatch(file);
  if (!patchedFile.patch) return undefined;
  if (options.enableDemandContextExpansion && canBuildSparsePatchContents(patchedFile)) {
    const contents = sparsePatchContents(patchedFile);
    const meta = withAutomationLanguage(
      withRenderMetadata(
        patchedFile,
        withSyntheticPatchCacheKey(patchedFile, processPatchWithContext(patchedFile, contents)),
        contextRenderCacheIdentity(patchedFile, "sparse", contents),
      ),
      options.disableSyntaxHighlighting,
    );
    debugPierreDiff(
      "parse sparse context diff",
      contextDebugDetails(patchedFile, "sparse", contents, meta),
    );
    return meta;
  }
  const meta = withAutomationLanguage(
    withRenderMetadata(
      patchedFile,
      withSyntheticPatchCacheKey(patchedFile, parsePatchOnly(patchedFile)),
    ),
    options.disableSyntaxHighlighting,
  );
  debugPierreDiff("parse patch diff", {
    path: patchedFile.path,
    status: patchedFile.status,
    cacheKey: meta?.cacheKey,
    hunkCount: meta?.hunks.length,
  });
  return meta;
}

/** Parse a `DiffFileInput` together with full old/new file contents so Pierre
 * can expand collapsed context lines and highlight across hunk boundaries. */
export function parsePierreFileDiffWithContents(
  file: DiffFileInput,
  contents: { oldFile: FileContents; newFile: FileContents },
  options: Pick<ParsePierreFileDiffOptions, "disableSyntaxHighlighting"> = {},
): FileDiffMetadata | undefined {
  ensurePierreDefaultExtensions();
  const patchedFile = diffFileWithPatch(file);
  const meta = withAutomationLanguage(
    withRenderMetadata(
      patchedFile,
      withSyntheticPatchCacheKey(patchedFile, processPatchWithContext(patchedFile, contents)),
      contextRenderCacheIdentity(patchedFile, "full", contents),
    ),
    options.disableSyntaxHighlighting,
  );
  debugPierreDiff(
    "parse full context diff",
    contextDebugDetails(patchedFile, "full", contents, meta),
  );
  return meta;
}

/** Construct a content-hashed `FileContents` descriptor for `@pierre/diffs`. */
export function pierreFileContents(
  name: string,
  contents: string,
  cacheIdentity: string,
): FileContents {
  return {
    name,
    contents,
    cacheKey: fileContentsCacheKey(name, contents, cacheIdentity),
  };
}

export function debugPierreDiff(message: string, details?: PierreDiffDebugDetails): void {
  if (!pierreDiffDebugEnabled()) return;
  console.debug("[kit-ui:diff]", message, details ?? {});
}

export function pierreDiffDebugEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (new URLSearchParams(window.location.search).get("debugDiff") === "1") return true;
    return window.localStorage?.getItem(debugDiffStorageKey) === "1";
  } catch {
    return false;
  }
}

/** Normalize a `DiffFileInput` and ensure its `patch` carries a Git file header
 * (`diff --git ...` / `--- ...` / `+++ ...`) by synthesizing one from hunks or
 * hunk-only patch text when missing. */
export function diffFileWithPatch(file: DiffFileInput): NormalizedDiffFile {
  const normalized: NormalizedDiffFile = {
    path: file.path,
    old_path: file.old_path ?? "",
    status: file.status ?? "modified",
    patch: restoreBlankContext(file.patch ?? ""),
    hunks: file.hunks ?? [],
  };
  const patch =
    normalized.patch && patchHasFileHeader(normalized.patch)
      ? normalized.patch
      : synthesizePatch(normalized) || normalized.patch;
  if (patch === normalized.patch) return normalized;
  const patchedFile: NormalizedDiffFile = { ...normalized, patch };
  syntheticPatchFiles.add(patchedFile);
  return patchedFile;
}

/** Give a blank context line back the leading space that trimming tools and
 * some patch emitters drop. Pierre skips an empty line, and every later line
 * in the hunk would get a number one too low. The counts in the hunk header
 * tell such a line from an empty one after the hunk. */
function restoreBlankContext(patch: string): string {
  if (!/\n\r?\n/.test(patch)) return patch;
  let oldLeft = 0;
  let newLeft = 0;
  return patch
    .split("\n")
    .map((line) => {
      if (oldLeft <= 0 && newLeft <= 0) {
        const header = /^@@ -\d+(?:,(\d+))? \+\d+(?:,(\d+))? @@/.exec(line);
        if (header) {
          oldLeft = Number(header[1] ?? 1);
          newLeft = Number(header[2] ?? 1);
        }
        return line;
      }
      if (line.startsWith("\\")) return line;
      if (line.startsWith("-")) oldLeft--;
      else if (line.startsWith("+")) newLeft--;
      else {
        oldLeft--;
        newLeft--;
        if (line === "" || line === "\r") return ` ${line}`;
      }
      return line;
    })
    .join("\n");
}

export { effectiveDiffHunks };

/** Whether the diff omits unchanged lines before, between, or potentially after hunks. */
export function hasCollapsedContext(file: DiffFileInput): boolean {
  const hunks = effectiveDiffHunks(file);
  let previousOldEnd = 1;
  for (const hunk of hunks) {
    if (hunk.old_start > previousOldEnd) return true;
    previousOldEnd = Math.max(1, hunk.old_start + hunk.old_count);
  }
  return mayHaveTrailingContext(hunks.at(-1));
}

// Git defaults to three context lines, but a wider leading block proves it used more.
function mayHaveTrailingContext(hunk: DiffHunk | undefined): boolean {
  const lines = hunk?.lines;
  if (!lines) return false;
  const contextWidth = Math.max(
    3,
    lines.findIndex((line) => line.type !== "context"),
  );
  return Boolean(
    lines.length >= contextWidth &&
    lines
      .slice(-contextWidth)
      .every(
        (line) =>
          line.type === "context" &&
          line.old_num != null &&
          line.new_num != null &&
          !line.no_newline,
      ),
  );
}

/** Verify that full old/new file texts cover and match every hunk line in `file`.
 * Returns an error description when mismatched so callers can keep the patch visible
 * and surface an actionable error instead of letting `@pierre/diffs` throw mid-render. */
export function validateFileContextForPatch(
  file: DiffFileInput,
  contents: { oldText: string; newText: string },
): string | null {
  const normalized = diffFileWithPatch(file);
  const hunks = effectiveDiffHunks(normalized);
  if (hunks.length === 0) return null;

  const oldLines = splitContextLines(contents.oldText);
  const newLines = splitContextLines(contents.newText);

  for (const hunk of hunks) {
    if (hunk.old_count > 0 && hunk.old_start + hunk.old_count - 1 > oldLines.length) {
      return `Loaded old file has ${oldLines.length} lines, but the diff references line ${hunk.old_start + hunk.old_count - 1}.`;
    }
    if (hunk.new_count > 0 && hunk.new_start + hunk.new_count - 1 > newLines.length) {
      return `Loaded new file has ${newLines.length} lines, but the diff references line ${hunk.new_start + hunk.new_count - 1}.`;
    }
    let nextOldLine = hunk.old_start;
    let nextNewLine = hunk.new_start;
    for (const line of hunk.lines ?? []) {
      const expected = stripTrailingCarriageReturn(line.content);
      if (line.type === "context" || line.type === "delete") {
        const oldNum = line.old_num ?? nextOldLine;
        const actual = oldLines[oldNum - 1];
        if (actual === undefined || actual !== expected) {
          return `Loaded old file does not match the diff at line ${oldNum}.`;
        }
        nextOldLine = oldNum + 1;
      }
      if (line.type === "context" || line.type === "add") {
        const newNum = line.new_num ?? nextNewLine;
        const actual = newLines[newNum - 1];
        if (actual === undefined || actual !== expected) {
          return `Loaded new file does not match the diff at line ${newNum}.`;
        }
        nextNewLine = newNum + 1;
      }
    }
  }
  return null;
}

function splitContextLines(text: string): string[] {
  if (text === "") return [];
  const withoutTrailingNewline = text.endsWith("\n") ? text.slice(0, -1) : text;
  return withoutTrailingNewline.split("\n").map(stripTrailingCarriageReturn);
}

function stripTrailingCarriageReturn(line: string): string {
  return line.endsWith("\r") ? line.slice(0, -1) : line;
}

const backtickLiteralLanguages = new Set<SupportedLanguages>([
  "astro",
  "bash",
  "go",
  "html",
  "javascript",
  "jsx",
  "php",
  "ruby",
  "sh",
  "shellscript",
  "svelte",
  "tsx",
  "typescript",
  "vue",
  "zsh",
]);

const noBlockCommentLanguages = new Set<SupportedLanguages>(["markdown", "mdx", "text"]);

/** Detect whether any collapsed gap between hunks follows an unclosed template
 * literal or block comment, which can distort syntax highlighting in sparse
 * context mode unless full file contents are loaded. */
export function sparseContextMayDistortSyntax(file: DiffFileInput): boolean {
  const hunks = effectiveDiffHunks(file);
  if (hunks.length < 2) return false;
  const sampleText = hunks
    .flatMap((hunk) => (hunk.lines ?? []).map((line) => line.content))
    .join("\n");
  const lang = fileLanguage(file.path, sampleText);
  const checkBackticks = backtickLiteralLanguages.has(lang);
  const checkBlockComments = !noBlockCommentLanguages.has(lang);
  if (!checkBackticks && !checkBlockComments) return false;

  for (let index = 0; index < hunks.length - 1; index += 1) {
    const current = hunks[index];
    const next = hunks[index + 1];
    if (!current || !next || !hasCollapsedGap(current, next)) continue;
    if (hunkMayCarrySyntaxState(current, checkBackticks, checkBlockComments)) return true;
  }
  return false;
}

function processPatchWithContext(
  file: NormalizedDiffFile,
  contents: { oldFile: FileContents; newFile: FileContents },
): FileDiffMetadata | undefined {
  const parsed = tryProcessPatch(file.patch, contents);
  if (parsed) return parsed;

  const safePatch = safePierrePatch(file);
  if (safePatch === file.patch) return parsePatchOnly(file);
  return (
    tryProcessPatch(safePatch, {
      oldFile: fileContentsWithName(contents.oldFile, safePierreFileName(file, "old"), "safe-old"),
      newFile: fileContentsWithName(contents.newFile, safePierreFileName(file, "new"), "safe-new"),
    }) ?? parsePatchOnly({ ...file, patch: safePatch })
  );
}

function tryProcessPatch(
  patch: string,
  contents: { oldFile: FileContents; newFile: FileContents },
): FileDiffMetadata | undefined {
  try {
    return processFile(patch, {
      oldFile: contents.oldFile,
      newFile: contents.newFile,
      throwOnError: false,
    });
  } catch {
    return undefined;
  }
}

function parsePatchOnly(file: NormalizedDiffFile): FileDiffMetadata | undefined {
  const parsed = tryParsePatch(file.patch);
  if (parsed) return parsed;

  const safePatch = safePierrePatch(file);
  if (safePatch === file.patch) return undefined;
  return tryParsePatch(safePatch);
}

function tryParsePatch(patch: string): FileDiffMetadata | undefined {
  try {
    return parsePatchFiles(patch, undefined, false)[0]?.files[0];
  } catch {
    return undefined;
  }
}

function patchHasFileHeader(patch: string): boolean {
  return patch.startsWith("diff --git ") || patch.startsWith("--- ");
}

function withSyntheticPatchCacheKey(
  file: NormalizedDiffFile,
  meta: FileDiffMetadata | undefined,
): FileDiffMetadata | undefined {
  if (!meta || !syntheticPatchFiles.has(file)) return meta;
  return {
    ...meta,
    cacheKey: fileContentsCacheKey(
      file.path,
      file.patch,
      `synthetic-diff:${file.status}:${file.old_path || ""}`,
    ),
  };
}

function withRenderMetadata(
  file: NormalizedDiffFile,
  meta: FileDiffMetadata | undefined,
  cacheIdentity?: string,
): FileDiffMetadata | undefined {
  if (!meta) return meta;
  return {
    ...meta,
    cacheKey:
      cacheIdentity != null
        ? fileContentsCacheKey(file.path, file.patch, cacheIdentity)
        : (meta.cacheKey ??
          fileContentsCacheKey(
            file.path,
            file.patch,
            `${syntheticPatchFiles.has(file) ? "synthetic" : "provider"}-diff:${file.status}:${file.old_path || ""}`,
          )),
    lang:
      meta.lang ?? fileLanguage(file.path, [...meta.deletionLines, ...meta.additionLines].join("")),
  };
}

function contextRenderCacheIdentity(
  file: NormalizedDiffFile,
  kind: "full" | "sparse",
  contents: { oldFile: FileContents; newFile: FileContents },
): string {
  return [
    `${kind}-diff`,
    file.status,
    file.old_path || "",
    contents.oldFile.cacheKey ?? "",
    contents.newFile.cacheKey ?? "",
  ].join(":");
}

function contextDebugDetails(
  file: NormalizedDiffFile,
  kind: "full" | "sparse",
  contents: { oldFile: FileContents; newFile: FileContents },
  meta: FileDiffMetadata | undefined,
): PierreDiffDebugDetails {
  return {
    path: file.path,
    status: file.status,
    kind,
    cacheKey: meta?.cacheKey,
    hunkCount: meta?.hunks.length,
    oldCacheKey: contents.oldFile.cacheKey,
    newCacheKey: contents.newFile.cacheKey,
    oldLength: contents.oldFile.contents.length,
    newLength: contents.newFile.contents.length,
  };
}

function safePierrePatch(file: NormalizedDiffFile): string {
  const oldName = safePierreFileName(file, "old");
  const newName = safePierreFileName(file, "new");
  let inHeader = true;
  return file.patch
    .split("\n")
    .map((line) => {
      if (line.startsWith("@@ ")) {
        inHeader = false;
        return line;
      }
      if (!inHeader) return line;
      if (line.startsWith("diff --git ")) return `diff --git a/${oldName} b/${newName}`;
      if (line === "--- /dev/null") return line;
      if (line === "+++ /dev/null") return line;
      if (line.startsWith("--- ")) return `--- a/${oldName}`;
      if (line.startsWith("+++ ")) return `+++ b/${newName}`;
      if (line.startsWith("rename from ")) return `rename from ${oldName}`;
      if (line.startsWith("rename to ")) return `rename to ${newName}`;
      return line;
    })
    .join("\n");
}

function synthesizePatch(file: NormalizedDiffFile): string {
  if (!file.hunks.length && !file.patch) return "";
  const oldName = file.old_path || file.path;
  const newName = file.path;
  const oldPath = patchPath(`a/${oldName}`);
  const newPath = patchPath(`b/${newName}`);
  const statusMetadata = file.status === "added" ? ["new file mode 100644"] : [];
  return [
    `diff --git ${oldPath} ${newPath}`,
    ...statusMetadata,
    `--- ${file.status === "added" ? "/dev/null" : oldPath}`,
    `+++ ${file.status === "deleted" ? "/dev/null" : newPath}`,
    ...(file.hunks.length
      ? file.hunks.flatMap((hunk) => [
          `@@ -${hunk.old_start},${hunk.old_count} +${hunk.new_start},${hunk.new_count} @@${hunk.section ? ` ${hunk.section}` : ""}`,
          ...(hunk.lines ?? []).flatMap(patchLine),
        ])
      : patchBodyLines(file.patch)),
    "",
  ].join("\n");
}

function patchBodyLines(patch: string): string[] {
  const lines = patch.split("\n");
  if (lines.at(-1) === "") lines.pop();
  return lines;
}

function patchLine(line: {
  type: "context" | "add" | "delete";
  content: string;
  no_newline?: boolean | undefined;
}): string[] {
  const prefix = line.type === "add" ? "+" : line.type === "delete" ? "-" : " ";
  return line.no_newline
    ? [`${prefix}${line.content}`, "\\ No newline at end of file"]
    : [`${prefix}${line.content}`];
}

/** Quote a path for synthetic Git patch headers when it contains characters
 * that could break patch parsing or forge headers. */
export function patchPath(path: string): string {
  if (path === "/dev/null" || !needsPatchPathQuote(path)) return path;
  return JSON.stringify(path)
    .replace(
      /[\u007f-\u009f]/gu,
      (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`,
    )
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function needsPatchPathQuote(path: string): boolean {
  for (let index = 0; index < path.length; index += 1) {
    const code = path.charCodeAt(index);
    if (
      code === 0x22 ||
      code === 0x5c ||
      code < 0x20 ||
      (code >= 0x7f && code <= 0x9f) ||
      code === 0x2028 ||
      code === 0x2029
    ) {
      return true;
    }
  }
  return false;
}

function safePierreFileName(file: NormalizedDiffFile, side: "old" | "new"): string {
  const source = side === "old" ? file.old_path || file.path : file.path;
  const extensionIndex = source.lastIndexOf(".");
  const extension = extensionIndex >= 0 ? source.slice(extensionIndex) : "";
  return `kit-ui-diff${extension.replace(/[^A-Za-z0-9.]/g, "")}`;
}

function canBuildSparsePatchContents(file: NormalizedDiffFile): boolean {
  for (const hunk of effectiveDiffHunks(file)) {
    if (
      !lineRangeFits(hunk.old_start, hunk.old_count) ||
      !lineRangeFits(hunk.new_start, hunk.new_count)
    ) {
      return false;
    }

    for (const line of hunk.lines ?? []) {
      if (
        (line.old_num != null && !lineNumberFits(line.old_num)) ||
        (line.new_num != null && !lineNumberFits(line.new_num))
      ) {
        return false;
      }
    }
  }
  return true;
}

function hasCollapsedGap(current: DiffHunk, next: DiffHunk): boolean {
  const oldGap = next.old_start - (current.old_start + current.old_count);
  const newGap = next.new_start - (current.new_start + current.new_count);
  return oldGap > 0 || newGap > 0;
}

function hunkMayCarrySyntaxState(
  hunk: DiffHunk,
  checkBackticks: boolean,
  checkBlockComments: boolean,
): boolean {
  const oldState = syntaxStateAfterHunkSide(hunk, "old", checkBackticks, checkBlockComments);
  const newState = syntaxStateAfterHunkSide(hunk, "new", checkBackticks, checkBlockComments);
  return syntaxStateOpen(oldState) || syntaxStateOpen(newState);
}

function syntaxStateAfterHunkSide(
  hunk: DiffHunk,
  side: "old" | "new",
  checkBackticks: boolean,
  checkBlockComments: boolean,
): { templateBacktickCount: number; blockCommentOpen: boolean } {
  let templateBacktickCount = 0;
  let blockCommentOpen = false;
  for (const line of hunk.lines ?? []) {
    if (side === "old" && line.type === "add") continue;
    if (side === "new" && line.type === "delete") continue;
    const content = line.content;
    if (checkBackticks) templateBacktickCount += countUnescapedBackticks(content);
    if (checkBlockComments)
      blockCommentOpen = blockCommentStateAfterLine(content, blockCommentOpen);
  }

  return { templateBacktickCount, blockCommentOpen };
}

function syntaxStateOpen(state: {
  templateBacktickCount: number;
  blockCommentOpen: boolean;
}): boolean {
  return state.templateBacktickCount % 2 === 1 || state.blockCommentOpen;
}

function countUnescapedBackticks(line: string): number {
  let count = 0;
  let backslashes = 0;
  for (const char of line) {
    if (char === "\\") {
      backslashes += 1;
      continue;
    }
    if (char === "`" && backslashes % 2 === 0) count += 1;
    backslashes = 0;
  }
  return count;
}

function blockCommentStateAfterLine(line: string, open: boolean): boolean {
  let index = 0;
  while (index < line.length) {
    if (open) {
      const close = line.indexOf("*/", index);
      if (close < 0) return true;
      open = false;
      index = close + 2;
      continue;
    }

    const start = line.indexOf("/*", index);
    if (start < 0) return false;
    const close = line.indexOf("*/", start + 2);
    if (close < 0) return true;
    index = close + 2;
  }
  return open;
}

function lineRangeFits(start: number, count: number): boolean {
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(count)) return false;
  if (count < 0) return false;
  if (count === 0) return start >= 0 && start <= maxSparseContextLine;
  if (start < 1) return false;
  return start + count - 1 <= maxSparseContextLine;
}

function lineNumberFits(lineNumber: number): boolean {
  return Number.isSafeInteger(lineNumber) && lineNumber >= 1 && lineNumber <= maxSparseContextLine;
}

function sparsePatchContents(file: NormalizedDiffFile): {
  oldFile: FileContents;
  newFile: FileContents;
} {
  const oldLines: string[] = [];
  const newLines: string[] = [];

  const hunks = effectiveDiffHunks(file);
  for (const hunk of hunks) {
    for (const line of hunk.lines ?? []) {
      if ((line.type === "context" || line.type === "delete") && line.old_num != null) {
        oldLines[line.old_num - 1] = line.content;
      }
      if ((line.type === "context" || line.type === "add") && line.new_num != null) {
        newLines[line.new_num - 1] = line.content;
      }
    }
  }
  // Pierre automatically shows a single hidden line. Reserve two so it renders
  // the separator until the first click supplies the actual file contents.
  if (mayHaveTrailingContext(hunks.at(-1))) {
    oldLines.push("", "");
    newLines.push("", "");
  }
  const oldContents = joinSparseLines(oldLines);
  const newContents = joinSparseLines(newLines);

  return {
    oldFile: pierreFileContents(file.old_path || file.path, oldContents, "sparse-old"),
    newFile: pierreFileContents(file.path, newContents, "sparse-new"),
  };
}

function joinSparseLines(lines: string[]): string {
  while (lines.length > 0 && lines[lines.length - 1] == null) lines.pop();
  // Pierre splits after each newline, so a joined blank last line would vanish.
  // Array.from visits the holes between hunks, which map would skip.
  return Array.from(lines, (line) => `${line ?? ""}\n`).join("");
}

function fileContentsWithName(
  file: FileContents,
  name: string,
  cacheIdentity: string,
): FileContents {
  return {
    ...file,
    name,
    cacheKey: fileContentsCacheKey(name, file.contents, `${cacheIdentity}:${file.cacheKey ?? ""}`),
  };
}

function fileContentsCacheKey(name: string, contents: string, cacheIdentity: string): string {
  let hash = 0x811c9dc5;
  const seed = `${cacheIdentity}\0${name}\0${contents.length}\0${contents}`;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return `${cacheIdentity}:${contents.length}:${(hash >>> 0).toString(36)}`;
}

/**
 * Patch parsing, sparse/full context synthesis, cache keys, and language
 * detection for `@pierre/diffs`.
 *
 * Extracted from Forge's `components/diff/pierre-diff.ts` and
 * `components/diff/file-language.ts`.
 */
import type { FileContents, FileDiffMetadata, SupportedLanguages, ThemeTypes } from "@pierre/diffs";
import { effectiveDiffHunks, type DiffFileInput, type NormalizedDiffFile } from "./diff.js";
export interface ParsePierreFileDiffOptions {
    enableDemandContextExpansion?: boolean | undefined;
    /** Override automation plain-text mode (defaults to `syntaxHighlightingDisabledForAutomation()`). */
    disableSyntaxHighlighting?: boolean | undefined;
}
export type PierreDiffDebugDetails = Record<string, unknown>;
/** Pick the syntax-highlighting grammar for a file. Text heuristics apply only
 * for `.m`; every other path delegates to `@pierre/diffs`'s filename mapping. */
export declare function fileLanguage(path: string, text: string): SupportedLanguages;
/** Resolve `@pierre/diffs`'s `ThemeTypes` from kit-ui's root `html.dark` class. */
export declare function appThemeType(): ThemeTypes;
/** Parse a `DiffFileInput` into `@pierre/diffs` metadata, optionally building
 * sparse contents so Pierre renders hunk-expansion controls before full file
 * contents are fetched. */
export declare function parsePierreFileDiff(file: DiffFileInput, options?: ParsePierreFileDiffOptions): FileDiffMetadata | undefined;
/** Parse a `DiffFileInput` together with full old/new file contents so Pierre
 * can expand collapsed context lines and highlight across hunk boundaries. */
export declare function parsePierreFileDiffWithContents(file: DiffFileInput, contents: {
    oldFile: FileContents;
    newFile: FileContents;
}, options?: Pick<ParsePierreFileDiffOptions, "disableSyntaxHighlighting">): FileDiffMetadata | undefined;
/** Construct a content-hashed `FileContents` descriptor for `@pierre/diffs`. */
export declare function pierreFileContents(name: string, contents: string, cacheIdentity: string): FileContents;
export declare function debugPierreDiff(message: string, details?: PierreDiffDebugDetails): void;
export declare function pierreDiffDebugEnabled(): boolean;
/** Normalize a `DiffFileInput` and ensure its `patch` carries a Git file header
 * (`diff --git ...` / `--- ...` / `+++ ...`) by synthesizing one from hunks or
 * hunk-only patch text when missing. */
export declare function diffFileWithPatch(file: DiffFileInput): NormalizedDiffFile;
export { effectiveDiffHunks };
/** Whether the diff omits unchanged lines before, between, or potentially after hunks. */
export declare function hasCollapsedContext(file: DiffFileInput): boolean;
/** Verify that full old/new file texts cover and match every hunk line in `file`.
 * Returns an error description when mismatched so callers can keep the patch visible
 * and surface an actionable error instead of letting `@pierre/diffs` throw mid-render. */
export declare function validateFileContextForPatch(file: DiffFileInput, contents: {
    oldText: string;
    newText: string;
}): string | null;
/** Detect whether any collapsed gap between hunks follows an unclosed template
 * literal or block comment, which can distort syntax highlighting in sparse
 * context mode unless full file contents are loaded. */
export declare function sparseContextMayDistortSyntax(file: DiffFileInput): boolean;
/** Quote a path for synthetic Git patch headers when it contains characters
 * that could break patch parsing or forge headers. */
export declare function patchPath(path: string): string;

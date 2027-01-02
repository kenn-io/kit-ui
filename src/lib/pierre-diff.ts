/**
 * Opt-in `@pierre/diffs`-backed source diff viewer and utilities.
 *
 * Deliberately exported from `@kenn-io/kit-ui/pierre-diff` rather than the root
 * package barrel because `@pierre/diffs` is an optional peer dependency (like
 * `mermaid`), so apps that do not install `@pierre/diffs` stay unaffected.
 */

export { default as PierreDiffViewer } from "./components/PierreDiffViewer.svelte";
export type {
  PierreDiffViewerFileProps,
  PierreDiffViewerOptions,
} from "./components/pierre-diff-viewer.js";
export { default as PierreFileDiff } from "./components/PierreFileDiff.svelte";
export type {
  DiffContextLoadPriority,
  DiffContextScheduler,
  DiffContextSchedulerHandle,
  DiffFileContextText,
  LoadDiffFileContext,
  PierreDiffIndicators,
  PierreFileDiffHandle,
} from "./components/pierre-file-diff.js";
export {
  parseUnifiedDiffHunks,
  type DiffFileInput,
  type DiffFileStatus,
  type DiffHunk,
  type DiffLine,
  type DiffViewMode,
  type NormalizedDiffFile,
} from "./utils/diff.js";
export {
  appThemeType,
  debugPierreDiff,
  diffFileWithPatch,
  effectiveDiffHunks,
  fileLanguage,
  hasCollapsedContext,
  parsePierreFileDiff,
  parsePierreFileDiffWithContents,
  patchPath,
  pierreDiffDebugEnabled,
  pierreFileContents,
  sparseContextMayDistortSyntax,
  validateFileContextForPatch,
  type ParsePierreFileDiffOptions,
  type PierreDiffDebugDetails,
} from "./utils/pierre-diff.js";
export {
  renderedCodeColumns,
  renderedCodeSide,
  type RenderedCodeSide,
} from "./utils/pierre-dom.js";
export {
  createPierreDiffWorkerPool,
  diffTokenizeMaxLineLength,
  disposeSharedPierreDiffWorkerPool,
  ensurePierreDefaultExtensions,
  getSharedPierreDiffWorkerPool,
  syntaxHighlightingDisabledForAutomation,
  type PierreDiffWorkerPoolOptions,
} from "./utils/pierre-worker-pool.js";

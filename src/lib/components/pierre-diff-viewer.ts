import type { ComponentProps } from "svelte";
import type { DiffViewerFile } from "./diff-viewer.js";
import type PierreFileDiff from "./PierreFileDiff.svelte";

/** `PierreFileDiff` props configurable per file via `PierreDiffViewer`'s `pierreProps`. */
export type PierreDiffViewerFileProps = Partial<
  Omit<ComponentProps<typeof PierreFileDiff>, "file" | "viewMode" | "wordWrap" | "emptyLabel">
>;

/** Options accepted by `PierreDiffViewer` in addition to `DiffViewer` props. */
export interface PierreDiffViewerOptions {
  /** Static or per-file `PierreFileDiff` props (such as `loadFileContext`,
   * `enableLineSelection`, `selectedRange`, `onLineSelected`, `lineAnnotations`,
   * `workerPool`, or `themeType`). */
  pierreProps?:
    | PierreDiffViewerFileProps
    | ((file: DiffViewerFile) => PierreDiffViewerFileProps | undefined)
    | undefined;
}

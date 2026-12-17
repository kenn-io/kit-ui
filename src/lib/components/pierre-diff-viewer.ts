import type { DiffLineAnnotation, SelectedLineRange, ThemeTypes, Virtualizer } from "@pierre/diffs";
import type { WorkerPoolManager } from "@pierre/diffs/worker";
import type { DiffViewerFile } from "./diff-viewer.js";
import type {
  DiffContextScheduler,
  LoadDiffFileContext,
  PierreDiffIndicators,
} from "./pierre-file-diff.js";

/** Per-file or static Pierre configuration accepted by `PierreDiffViewer`. */
export interface PierreDiffViewerOptions {
  tabWidth?: number | undefined;
  diffIndicators?: PierreDiffIndicators | undefined;
  themeType?: ThemeTypes | undefined;
  unsafeCSS?: string | undefined;
  workerPool?: WorkerPoolManager | null | undefined;
  workerPoolReady?: boolean | undefined;
  disableSyntaxHighlighting?: boolean | undefined;
  contextPrefetchIdentity?: string | ((file: DiffViewerFile) => string) | undefined;
  loadFileContext?: ((file: DiffViewerFile) => LoadDiffFileContext | undefined) | undefined;
  contextScheduler?: DiffContextScheduler | undefined;
  lineAnnotations?:
    | ((file: DiffViewerFile) => DiffLineAnnotation<unknown>[] | undefined)
    | undefined;
  transientLineAnnotation?:
    | ((file: DiffViewerFile) => DiffLineAnnotation<unknown> | null | undefined)
    | undefined;
  selectedRange?: ((file: DiffViewerFile) => SelectedLineRange | null | undefined) | undefined;
  selectedRanges?: ((file: DiffViewerFile) => SelectedLineRange[] | undefined) | undefined;
  enableLineSelection?: boolean | ((file: DiffViewerFile) => boolean) | undefined;
  onLineSelected?:
    | ((file: DiffViewerFile, selection: SelectedLineRange | null) => void)
    | undefined;
  onGutterUtilityClick?: ((file: DiffViewerFile, selection: SelectedLineRange) => void) | undefined;
  renderAnnotation?:
    | ((file: DiffViewerFile, annotation: DiffLineAnnotation<unknown>) => HTMLElement | undefined)
    | undefined;
  virtualizer?: Virtualizer | undefined;
  scrollViewportSelector?: string | undefined;
}

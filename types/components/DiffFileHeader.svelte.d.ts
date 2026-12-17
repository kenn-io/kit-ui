import type { Snippet } from "svelte";
import { type DiffFileViewerMode, type DiffViewerFile } from "./diff-viewer.js";
interface Props {
    file: DiffViewerFile;
    /** Show a collapse chevron button for stacked multi-file layouts. */
    collapsible?: boolean | undefined;
    collapsed?: boolean | undefined;
    onToggleCollapse?: (() => void) | undefined;
    showCopyPath?: boolean | undefined;
    showStats?: boolean | undefined;
    showStatusBadge?: boolean | undefined;
    /** Active per-file display mode (`"rendered"` or `"diff"`). */
    view?: DiffFileViewerMode | undefined;
    /** Show the Rendered / Diff segmented control. */
    canToggleView?: boolean | undefined;
    onViewChange?: ((view: DiffFileViewerMode) => void) | undefined;
    renderedLabel?: string | undefined;
    diffLabel?: string | undefined;
    /** Number of steppable changes or hunks in the file. */
    stepCount?: number | undefined;
    /** 0-based active change/hunk index, or `null` / `-1` when inactive. */
    activeStepIndex?: number | null | undefined;
    stepSingular?: string | undefined;
    stepPlural?: string | undefined;
    stepGroupAriaLabel?: string | undefined;
    showStepper?: boolean | undefined;
    onStepPrev?: (() => void) | undefined;
    onStepNext?: (() => void) | undefined;
    previousStepLabel?: string | undefined;
    nextStepLabel?: string | undefined;
    /** Show the Viewed checkbox. */
    showViewed?: boolean | undefined;
    viewed?: boolean | undefined;
    viewedLabel?: string | undefined;
    onViewedChange?: ((checked: boolean) => void) | undefined;
    /** 0-based index of this file in the navigable list (`-1` when omitted). */
    fileIndex?: number | undefined;
    /** Total count of navigable files. */
    fileCount?: number | undefined;
    showFileNav?: boolean | undefined;
    prevFileDisabled?: boolean | undefined;
    nextFileDisabled?: boolean | undefined;
    onPrevFile?: (() => void) | undefined;
    onNextFile?: (() => void) | undefined;
    prevFileTitle?: string | undefined;
    nextFileTitle?: string | undefined;
    /** Extra badges or metadata after the file path and stats. */
    identityExtra?: Snippet | undefined;
    /** Extra controls inside the right-hand controls group (e.g. scope toggle). */
    controlsExtra?: Snippet | undefined;
    class?: string | undefined;
}
declare const DiffFileHeader: import("svelte").Component<Props, {}, "">;
type DiffFileHeader = ReturnType<typeof DiffFileHeader>;
export default DiffFileHeader;

import type { PierreDiffViewerOptions } from "./pierre-diff-viewer.js";
export type { PierreDiffViewerOptions };
import type { ComponentProps } from "svelte";
import DiffViewer from "./DiffViewer.svelte";
type Props = ComponentProps<typeof DiffViewer> & PierreDiffViewerOptions;
declare const PierreDiffViewer: import("svelte").Component<Props, {
    selectFile: (path: string) => void;
    stepFile: (delta: -1 | 1) => void;
    stepChange: (delta: -1 | 1) => void;
    stepHunk: (delta: -1 | 1) => void;
    focusFilter: () => void;
    resetScroll: () => void;
}, "query" | "filter" | "viewMode" | "wordWrap" | "selectedPath" | "viewedPaths" | "fileViews" | "sidebarCollapsed">;
type PierreDiffViewer = ReturnType<typeof PierreDiffViewer>;
export default PierreDiffViewer;

export type * from "./pierre-diff-viewer.js";
import type { ComponentProps } from "svelte";
import DiffViewer from "./DiffViewer.svelte";
import type { PierreDiffViewerOptions } from "./pierre-diff-viewer.js";
type Props = ComponentProps<typeof DiffViewer> & PierreDiffViewerOptions;
declare const PierreDiffViewer: import("svelte").Component<Props, {}, "selectedPath" | "viewMode" | "wordWrap" | "viewedPaths" | "fileViews" | "query" | "filter" | "sidebarCollapsed">;
type PierreDiffViewer = ReturnType<typeof PierreDiffViewer>;
export default PierreDiffViewer;

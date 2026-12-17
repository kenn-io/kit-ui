<script module lang="ts">
  import type { PierreDiffViewerOptions } from "./pierre-diff-viewer.js";

  export type { PierreDiffViewerOptions };
</script>

<script lang="ts">
  import type { ComponentProps } from "svelte";
  import type { DiffViewMode } from "../utils/diff.js";
  import DiffViewer from "./DiffViewer.svelte";
  import PierreFileDiff from "./PierreFileDiff.svelte";
  import type {
    DiffFileChangeFilter,
    DiffFileViewerMode,
    DiffViewerFile,
    DiffViewerHandle,
  } from "./diff-viewer.js";
  import type { PierreFileDiffHandle } from "./pierre-file-diff.js";

  type Props = ComponentProps<typeof DiffViewer> & PierreDiffViewerOptions;

  let {
    selectedPath = $bindable<string | null | undefined>(undefined),
    viewMode = $bindable<DiffViewMode>("unified"),
    wordWrap = $bindable(false),
    viewedPaths = $bindable<Record<string, boolean>>({}),
    fileViews = $bindable<Record<string, DiffFileViewerMode>>({}),
    query = $bindable(""),
    filter = $bindable<DiffFileChangeFilter>("all"),
    sidebarCollapsed = $bindable(false),
    emptyDiffLabel = undefined,
    onStepHunk = undefined,
    sourceDiff: customSourceDiff = undefined,
    tabWidth = undefined,
    diffIndicators = undefined,
    themeType = undefined,
    unsafeCSS = undefined,
    workerPool = undefined,
    workerPoolReady = undefined,
    disableSyntaxHighlighting = undefined,
    contextPrefetchIdentity = undefined,
    loadFileContext = undefined,
    contextScheduler = undefined,
    lineAnnotations = undefined,
    transientLineAnnotation = undefined,
    selectedRange = undefined,
    selectedRanges = undefined,
    enableLineSelection = false,
    onLineSelected = undefined,
    onGutterUtilityClick = undefined,
    renderAnnotation = undefined,
    virtualizer = undefined,
    scrollViewportSelector = undefined,
    ...rest
  }: Props = $props();

  let viewerRef = $state<DiffViewerHandle>();
  let pierreRef = $state<PierreFileDiffHandle>();

  export function selectFile(path: string): void {
    viewerRef?.selectFile(path);
  }

  export function stepFile(delta: -1 | 1): void {
    viewerRef?.stepFile(delta);
  }

  export function stepChange(delta: -1 | 1): void {
    viewerRef?.stepChange(delta);
  }

  export function stepHunk(delta: -1 | 1): void {
    viewerRef?.stepHunk(delta);
  }

  export function focusFilter(): void {
    viewerRef?.focusFilter();
  }

  export function resetScroll(): void {
    viewerRef?.resetScroll();
  }

  function handleStepHunk(file: DiffViewerFile, hunkIndex: number): void {
    pierreRef?.scrollToHunk(hunkIndex, "smooth");
    onStepHunk?.(file, hunkIndex);
  }

  function resolveContextIdentity(file: DiffViewerFile): string {
    if (typeof contextPrefetchIdentity === "function") return contextPrefetchIdentity(file);
    return contextPrefetchIdentity ?? file.path;
  }

  function resolveLineSelectionEnabled(file: DiffViewerFile): boolean {
    if (typeof enableLineSelection === "function") return enableLineSelection(file);
    return enableLineSelection;
  }
</script>

<DiffViewer
  bind:this={viewerRef}
  bind:selectedPath
  bind:viewMode
  bind:wordWrap
  bind:viewedPaths
  bind:fileViews
  bind:query
  bind:filter
  bind:sidebarCollapsed
  {emptyDiffLabel}
  onStepHunk={customSourceDiff ? onStepHunk : handleStepHunk}
  {...rest}
>
  {#snippet sourceDiff(ctx)}
    {#if customSourceDiff}
      {@render customSourceDiff(ctx)}
    {:else}
      {#key ctx.file.path}
        <PierreFileDiff
          bind:this={pierreRef}
          file={ctx.file}
          viewMode={ctx.viewMode}
          wordWrap={ctx.wordWrap}
          {tabWidth}
          {diffIndicators}
          {themeType}
          {unsafeCSS}
          {workerPool}
          {workerPoolReady}
          {disableSyntaxHighlighting}
          contextPrefetchIdentity={resolveContextIdentity(ctx.file)}
          loadFileContext={loadFileContext?.(ctx.file)}
          {contextScheduler}
          lineAnnotations={lineAnnotations?.(ctx.file)}
          transientLineAnnotation={transientLineAnnotation?.(ctx.file)}
          selectedRange={selectedRange?.(ctx.file)}
          selectedRanges={selectedRanges?.(ctx.file)}
          enableLineSelection={resolveLineSelectionEnabled(ctx.file)}
          onLineSelected={onLineSelected
            ? (selection) => onLineSelected(ctx.file, selection)
            : undefined}
          onGutterUtilityClick={onGutterUtilityClick
            ? (selection) => onGutterUtilityClick(ctx.file, selection)
            : undefined}
          renderAnnotation={renderAnnotation
            ? (annotation) => renderAnnotation(ctx.file, annotation)
            : undefined}
          {virtualizer}
          {scrollViewportSelector}
          emptyLabel={emptyDiffLabel ?? "No textual diff"}
        />
      {/key}
    {/if}
  {/snippet}
</DiffViewer>

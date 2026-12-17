<script module lang="ts">
  import type { PierreDiffViewerOptions } from "./pierre-diff-viewer.js";

  export type { PierreDiffViewerOptions };
</script>

<script lang="ts">
  import type { Snippet } from "svelte";
  import type { DiffViewMode } from "../utils/diff.js";
  import DiffViewer from "./DiffViewer.svelte";
  import PierreFileDiff from "./PierreFileDiff.svelte";
  import type {
    DiffFileChangeFilter,
    DiffFileEntry,
    DiffFileSlotContext,
    DiffFileViewerMode,
    DiffMainSlotContext,
    DiffNarrowBreakpoint,
    DiffViewerFile,
    DiffViewerHandle,
  } from "./diff-viewer.js";
  import type { MarkdownDiffBlockContext } from "./markdown-diff.js";
  import type { PierreFileDiffHandle } from "./pierre-file-diff.js";

  interface Props extends PierreDiffViewerOptions {
    files: readonly DiffViewerFile[];
    selectedPath?: string | null | undefined;
    onSelectFile?: ((path: string) => void) | undefined;
    viewMode?: DiffViewMode | undefined;
    onViewModeChange?: ((mode: DiffViewMode) => void) | undefined;
    wordWrap?: boolean | undefined;
    onWordWrapChange?: ((wrap: boolean) => void) | undefined;
    viewedPaths?: Record<string, boolean> | undefined;
    onToggleViewed?: ((path: string, viewed: boolean) => void) | undefined;
    fileViews?: Record<string, DiffFileViewerMode> | undefined;
    onFileViewChange?: ((path: string, view: DiffFileViewerMode) => void) | undefined;
    query?: string | undefined;
    filter?: DiffFileChangeFilter | undefined;
    sidebarCollapsed?: boolean | undefined;
    sidebarWidth?: number | undefined;
    minSidebarWidth?: number | undefined;
    maxSidebarWidth?: number | undefined;
    onSidebarResize?: ((width: number) => void) | undefined;
    hideSidebar?: boolean | undefined;
    showSearch?: boolean | "auto" | undefined;
    showChangeFilter?: boolean | "auto" | undefined;
    separateDeleted?: boolean | undefined;
    autoCollapseDeletedThreshold?: number | false | undefined;
    rootLabel?: string | undefined;
    searchPlaceholder?: string | undefined;
    sidebarAriaLabel?: string | undefined;
    showViewedControls?: boolean | undefined;
    showLayoutToggle?: boolean | undefined;
    showWordWrap?: boolean | "diff-only" | undefined;
    narrowLayoutBreakpoint?: DiffNarrowBreakpoint | undefined;
    showCustomPane?: boolean | undefined;
    leadingChangeCount?: number | ((file: DiffViewerFile) => number) | undefined;
    onStepLeadingChange?: ((file: DiffViewerFile, index: number) => void) | undefined;
    onStepHunk?: ((file: DiffViewerFile, hunkIndex: number) => void) | undefined;
    onRenderedRoot?: ((root: HTMLElement, file: DiffViewerFile) => void | (() => void)) | undefined;
    enableShortcuts?: boolean | undefined;
    shortcutsActive?: boolean | undefined;
    emptyLabel?: string | undefined;
    emptyDiffLabel?: string | undefined;
    binaryLabel?: string | undefined;
    markdownBeforeLabel?: string | undefined;
    markdownAfterLabel?: string | undefined;
    // Snippets
    toolbarMeta?: Snippet | undefined;
    toolbarActions?: Snippet | undefined;
    subbar?: Snippet | undefined;
    sidebarTop?: Snippet | undefined;
    fileTrailing?: Snippet<[DiffFileEntry<DiffViewerFile>]> | undefined;
    customPane?: Snippet | undefined;
    main?: Snippet<[DiffMainSlotContext]> | undefined;
    fileIdentityExtra?: Snippet<[DiffFileSlotContext]> | undefined;
    fileHeaderControls?: Snippet<[DiffFileSlotContext]> | undefined;
    beforeFileContent?: Snippet<[DiffFileSlotContext]> | undefined;
    afterFileContent?: Snippet<[DiffFileSlotContext]> | undefined;
    /** Optional custom override for the source diff surface; defaults to `PierreFileDiff`. */
    sourceDiff?: Snippet<[DiffFileSlotContext]> | undefined;
    markdownHeader?: Snippet<[DiffFileSlotContext]> | undefined;
    markdownFooter?: Snippet<[DiffFileSlotContext]> | undefined;
    markdownAfterBlock?: Snippet<[DiffFileSlotContext, MarkdownDiffBlockContext]> | undefined;
    markdownAfterBeforeBlock?: Snippet<[DiffFileSlotContext, MarkdownDiffBlockContext]> | undefined;
    markdownAfterAfterBlock?: Snippet<[DiffFileSlotContext, MarkdownDiffBlockContext]> | undefined;
    class?: string | undefined;
  }

  let {
    files,
    selectedPath = $bindable<string | null | undefined>(undefined),
    onSelectFile = undefined,
    viewMode = $bindable<DiffViewMode>("unified"),
    onViewModeChange = undefined,
    wordWrap = $bindable(false),
    onWordWrapChange = undefined,
    viewedPaths = $bindable<Record<string, boolean>>({}),
    onToggleViewed = undefined,
    fileViews = $bindable<Record<string, DiffFileViewerMode>>({}),
    onFileViewChange = undefined,
    query = $bindable(""),
    filter = $bindable<DiffFileChangeFilter>("all"),
    sidebarCollapsed = $bindable(false),
    sidebarWidth = 276,
    minSidebarWidth = 200,
    maxSidebarWidth = 460,
    onSidebarResize = undefined,
    hideSidebar = undefined,
    showSearch = "auto",
    showChangeFilter = "auto",
    separateDeleted = true,
    autoCollapseDeletedThreshold = undefined,
    rootLabel = undefined,
    searchPlaceholder = undefined,
    sidebarAriaLabel = undefined,
    showViewedControls = true,
    showLayoutToggle = true,
    showWordWrap = "diff-only",
    narrowLayoutBreakpoint = "compact",
    showCustomPane = false,
    leadingChangeCount = 0,
    onStepLeadingChange = undefined,
    onStepHunk = undefined,
    onRenderedRoot = undefined,
    enableShortcuts = true,
    shortcutsActive = true,
    emptyLabel = undefined,
    emptyDiffLabel = undefined,
    binaryLabel = undefined,
    markdownBeforeLabel = undefined,
    markdownAfterLabel = undefined,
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
    toolbarMeta = undefined,
    toolbarActions = undefined,
    subbar = undefined,
    sidebarTop = undefined,
    fileTrailing = undefined,
    customPane = undefined,
    main = undefined,
    fileIdentityExtra = undefined,
    fileHeaderControls = undefined,
    beforeFileContent = undefined,
    afterFileContent = undefined,
    sourceDiff: customSourceDiff = undefined,
    markdownHeader = undefined,
    markdownFooter = undefined,
    markdownAfterBlock = undefined,
    markdownAfterBeforeBlock = undefined,
    markdownAfterAfterBlock = undefined,
    class: className = "",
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
  {files}
  bind:selectedPath
  {onSelectFile}
  bind:viewMode
  {onViewModeChange}
  bind:wordWrap
  {onWordWrapChange}
  bind:viewedPaths
  {onToggleViewed}
  bind:fileViews
  {onFileViewChange}
  bind:query
  bind:filter
  bind:sidebarCollapsed
  {sidebarWidth}
  {minSidebarWidth}
  {maxSidebarWidth}
  {onSidebarResize}
  {hideSidebar}
  {showSearch}
  {showChangeFilter}
  {separateDeleted}
  {autoCollapseDeletedThreshold}
  {rootLabel}
  {searchPlaceholder}
  {sidebarAriaLabel}
  {showViewedControls}
  {showLayoutToggle}
  {showWordWrap}
  {narrowLayoutBreakpoint}
  {showCustomPane}
  {leadingChangeCount}
  {onStepLeadingChange}
  onStepHunk={handleStepHunk}
  {onRenderedRoot}
  {enableShortcuts}
  {shortcutsActive}
  {emptyLabel}
  {emptyDiffLabel}
  {binaryLabel}
  {markdownBeforeLabel}
  {markdownAfterLabel}
  {toolbarMeta}
  {toolbarActions}
  {subbar}
  {sidebarTop}
  {fileTrailing}
  {customPane}
  {main}
  {fileIdentityExtra}
  {fileHeaderControls}
  {beforeFileContent}
  {afterFileContent}
  {markdownHeader}
  {markdownFooter}
  {markdownAfterBlock}
  {markdownAfterBeforeBlock}
  {markdownAfterAfterBlock}
  class={className}
>
  {#snippet sourceDiff(ctx)}
    {#if customSourceDiff}
      {@render customSourceDiff(ctx)}
    {:else if ctx.file.patch || (ctx.file.hunks && ctx.file.hunks.length > 0)}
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
          emptyLabel={emptyDiffLabel}
        />
      {/key}
    {:else}
      <p class="kit-pierre-diff-viewer__empty">{emptyDiffLabel ?? "No textual diff"}</p>
    {/if}
  {/snippet}
</DiffViewer>

<style>
  .kit-pierre-diff-viewer__empty {
    margin: 0;
    padding: var(--space-6);
    color: var(--text-muted);
    font-size: var(--font-size-sm);
  }
</style>

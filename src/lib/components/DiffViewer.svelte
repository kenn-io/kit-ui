<script module lang="ts">
  import type {
    DiffFallbackHunk,
    DiffFileChangeFilter,
    DiffFileCounts,
    DiffFileEntry,
    DiffFileGroup,
    DiffFileSlotContext,
    DiffFileViewerMode,
    DiffMainSlotContext,
    DiffNarrowBreakpoint,
    DiffViewerFile,
    DiffViewerHandle,
    GroupedDiffFiles,
    GroupDiffFilesOptions,
  } from "./diff-viewer.js";

  export type {
    DiffFallbackHunk,
    DiffFileChangeFilter,
    DiffFileCounts,
    DiffFileEntry,
    DiffFileGroup,
    DiffFileSlotContext,
    DiffFileViewerMode,
    DiffMainSlotContext,
    DiffNarrowBreakpoint,
    DiffViewerFile,
    DiffViewerHandle,
    GroupedDiffFiles,
    GroupDiffFilesOptions,
  };
</script>

<script lang="ts">
  import { tick, type Snippet } from "svelte";
  import { MediaQuery } from "svelte/reactivity";
  import { MEDIA } from "../breakpoints.js";
  import type { DiffViewMode } from "../utils/diff.js";
  import {
    buildMarkdownRichPreview,
    type MarkdownRichPreview,
  } from "../utils/markdown-rich-preview.js";
  import { escapeLayer } from "../utils/overlay.js";
  import {
    appShortcuts,
    isMacPlatform,
    parseShortcut,
    ROOT_SCOPE,
    shortcutMatches,
  } from "../utils/shortcuts.js";
  import CollapsibleSidebar from "./CollapsibleSidebar.svelte";
  import DiffFileHeader from "./DiffFileHeader.svelte";
  import DiffFileTree from "./DiffFileTree.svelte";
  import DiffToolbar from "./DiffToolbar.svelte";
  import MarkdownDiff from "./MarkdownDiff.svelte";
  import type { MarkdownDiffBlockContext, MarkdownDiffHandle } from "./markdown-diff.js";
  import {
    DEFAULT_AUTO_COLLAPSE_DELETED_THRESHOLD,
    defaultSelectedDiffPath,
    diffFileFallbackHunks,
    diffFileHunkCount,
    fileHasMarkdownPreview,
    groupDiffFiles,
    normalizeDiffFileStatus,
  } from "./diff-viewer.js";

  interface Props {
    files: readonly DiffViewerFile[];
    /** Selected file path (bindable). Leave `undefined` to auto-select the first
     * non-deleted file; pass `null` to show `customPane` or `noSelectionLabel`. */
    selectedPath?: string | null | undefined;
    onSelectFile?: ((path: string) => void) | undefined;
    /** Unified / Split preference (bindable). Automatically falls back to
     * `"unified"` at or below `narrowLayoutBreakpoint`. */
    viewMode?: DiffViewMode | undefined;
    onViewModeChange?: ((mode: DiffViewMode) => void) | undefined;
    /** Word-wrap preference for source diffs (bindable). */
    wordWrap?: boolean | undefined;
    onWordWrapChange?: ((wrap: boolean) => void) | undefined;
    /** Map of `file.path -> viewed` flags (bindable). */
    viewedPaths?: Record<string, boolean> | undefined;
    onToggleViewed?: ((path: string, viewed: boolean) => void) | undefined;
    /** Per-file `"rendered" | "diff"` override map (bindable). */
    fileViews?: Record<string, DiffFileViewerMode> | undefined;
    onFileViewChange?: ((path: string, view: DiffFileViewerMode) => void) | undefined;
    /** Sidebar file-tree search query (bindable). */
    query?: string | undefined;
    /** Sidebar change-type filter (bindable). */
    filter?: DiffFileChangeFilter | undefined;
    /** Sidebar collapsed state (bindable). Auto-collapses below 900px. */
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
    /** Show viewed progress in the toolbar and Viewed checkbox in file headers. */
    showViewedControls?: boolean | undefined;
    /** Show Unified / Split segmented control in the toolbar. */
    showLayoutToggle?: boolean | undefined;
    /** Show Word Wrap toggle (`"diff-only"` shows it only for source diffs). */
    showWordWrap?: boolean | "diff-only" | undefined;
    /** Viewport breakpoint at which Unified/Split hides and falls back to Unified. */
    narrowLayoutBreakpoint?: DiffNarrowBreakpoint | undefined;
    /** Render `customPane` instead of the active file view (e.g. Overview & PR). */
    showCustomPane?: boolean | undefined;
    /** Number of custom changes rendered above `MarkdownDiff` (e.g. frontmatter
     * edits) that participate in Previous/Next change stepping. */
    leadingChangeCount?: number | ((file: DiffViewerFile) => number) | undefined;
    /** Called when stepping selects a leading change (`0 <= index < leadingChangeCount`). */
    onStepLeadingChange?: ((file: DiffViewerFile, index: number) => void) | undefined;
    /** Called when stepping selects a hunk in source diff view. */
    onStepHunk?: ((file: DiffViewerFile, hunkIndex: number) => void) | undefined;
    /** Called when the rendered Markdown container mounts or updates; return a
     * cleanup function to run on teardown (e.g. Mermaid or draft-link hooks). */
    onRenderedRoot?: ((root: HTMLElement, file: DiffViewerFile) => void | (() => void)) | undefined;
    /** Enable built-in diff keyboard shortcuts (`/`, `[`, `]`, `v`, `d`, `s`, `w`, `n`, `p`). */
    enableShortcuts?: boolean | undefined;
    /** Temporarily pause keyboard shortcuts without unregistering them. */
    shortcutsActive?: boolean | undefined;
    emptyLabel?: string | undefined;
    /** Shown when `files` is non-empty, `selectedPath` is explicitly `null`, and
     * no `customPane` is supplied. */
    noSelectionLabel?: string | undefined;
    emptyDiffLabel?: string | undefined;
    binaryLabel?: string | undefined;
    markdownBeforeLabel?: string | undefined;
    markdownAfterLabel?: string | undefined;
    /** Toolbar left metadata snippet. */
    toolbarMeta?: Snippet | undefined;
    /** Toolbar trailing actions snippet. */
    toolbarActions?: Snippet | undefined;
    /** Optional strip between the toolbar and sidebar layout (e.g. summary or stale banner). */
    subbar?: Snippet | undefined;
    /** Custom items above search in the sidebar (e.g. Overview & PR button). */
    sidebarTop?: Snippet | undefined;
    /** Optional trailing slot on each file-tree row. */
    fileTrailing?: Snippet<[DiffFileEntry<DiffViewerFile>]> | undefined;
    /** Custom main pane shown when `showCustomPane` is true or no file is selected. */
    customPane?: Snippet | undefined;
    /** Complete main-pane override (e.g. Forge's virtualized stacked scroll view). */
    main?: Snippet<[DiffMainSlotContext]> | undefined;
    /** Extra badges/metadata in the active file header. */
    fileIdentityExtra?: Snippet<[DiffFileSlotContext]> | undefined;
    /** Extra controls in the active file header (e.g. Changes / Full page toggle). */
    fileHeaderControls?: Snippet<[DiffFileSlotContext]> | undefined;
    /** Content above the active file's diff (e.g. frontmatter diff strip or file-level threads). */
    beforeFileContent?: Snippet<[DiffFileSlotContext]> | undefined;
    /** Content below the active file's diff (e.g. detached review threads). */
    afterFileContent?: Snippet<[DiffFileSlotContext]> | undefined;
    /** Source diff surface renderer when the active file is in `"diff"` view. */
    sourceDiff?: Snippet<[DiffFileSlotContext]> | undefined;
    /** Forwarded `MarkdownDiff` extension slots. */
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
    autoCollapseDeletedThreshold = DEFAULT_AUTO_COLLAPSE_DELETED_THRESHOLD,
    rootLabel = "Repository root",
    searchPlaceholder = "Filter files",
    sidebarAriaLabel = "Changed files",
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
    emptyLabel = "No changed files",
    noSelectionLabel = "Select a file",
    emptyDiffLabel = "No textual diff",
    binaryLabel = "Binary file changed",
    markdownBeforeLabel = "Before",
    markdownAfterLabel = "After",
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
    sourceDiff = undefined,
    markdownHeader = undefined,
    markdownFooter = undefined,
    markdownAfterBlock = undefined,
    markdownAfterBeforeBlock = undefined,
    markdownAfterAfterBlock = undefined,
    class: className = "",
  }: Props = $props();

  const compactQuery = new MediaQuery(MEDIA.compact);
  const mediumQuery = new MediaQuery(MEDIA.medium);
  const wideQuery = new MediaQuery(MEDIA.wide);

  const narrowLayout = $derived(
    narrowLayoutBreakpoint === "medium" ? mediumQuery.current : compactQuery.current,
  );
  const narrowSidebar = $derived(wideQuery.current);
  const effectiveViewMode = $derived<DiffViewMode>(narrowLayout ? "unified" : viewMode);

  let rootEl = $state<HTMLDivElement>();
  let searchInputEl = $state<HTMLInputElement>();
  let markdownDiffRef = $state<MarkdownDiffHandle>();
  let activeChangeIndex = $state<number | null>(null);
  let activeHunkIndex = $state(-1);

  const grouped = $derived.by(() =>
    groupDiffFiles(files, {
      query,
      filter,
      separateDeleted,
      autoCollapseDeletedThreshold,
      rootLabel,
    }),
  );

  const navFiles = $derived(grouped.orderedFiles);
  const resolvedHideSidebar = $derived(hideSidebar ?? (files.length === 0 && !sidebarTop));
  const searchVisible = $derived(
    !resolvedHideSidebar && (showSearch === "auto" ? files.length > 1 : Boolean(showSearch)),
  );
  const viewedCount = $derived(files.filter((file) => viewedPaths[file.path]).length);

  let wasNarrowSidebar = false;
  $effect(() => {
    const isNarrow = wideQuery.current;
    if (isNarrow && !wasNarrowSidebar) {
      sidebarCollapsed = true;
    }
    wasNarrowSidebar = isNarrow;
  });

  let wasCustomPane = false;
  $effect(() => {
    if (showCustomPane && !wasCustomPane && narrowSidebar) {
      sidebarCollapsed = true;
    }
    wasCustomPane = showCustomPane;
  });

  $effect(() => {
    if (!narrowSidebar || sidebarCollapsed || resolvedHideSidebar) return;
    return escapeLayer(() => {
      sidebarCollapsed = true;
    }, rootEl);
  });

  // Display-level fallback: a stale string selectedPath (missing after refresh)
  // displays the default file, while explicit `null` means no file selected.
  const resolvedSelectedPath = $derived.by<string | null>(() => {
    if (selectedPath === null) return null;
    if (selectedPath !== undefined && files.some((file) => file.path === selectedPath)) {
      return selectedPath;
    }
    return defaultSelectedDiffPath(files);
  });

  const activeEntry = $derived.by(() => {
    if (showCustomPane || !resolvedSelectedPath) return null;
    const index = files.findIndex((file) => file.path === resolvedSelectedPath);
    if (index < 0) return null;
    const file = files[index]!;
    return { file, index, status: normalizeDiffFileStatus(file.status) };
  });

  const activeFile = $derived(activeEntry?.file ?? null);
  const selectedNavIndex = $derived(
    activeEntry ? navFiles.findIndex((entry) => entry.file.path === activeEntry.file.path) : -1,
  );

  const canToggleActiveView = $derived(fileHasMarkdownPreview(activeFile));
  const activeFileView = $derived<DiffFileViewerMode>(
    activeFile && canToggleActiveView
      ? (fileViews[activeFile.path] ?? activeFile.defaultView ?? "rendered")
      : "diff",
  );

  const resolvedMarkdownPreview = $derived.by<MarkdownRichPreview | null>(() => {
    if (!activeFile || activeFileView !== "rendered") return null;
    if (activeFile.markdownPreview) return activeFile.markdownPreview;
    if (!activeFile.markdownSource || typeof document === "undefined") return null;
    return buildMarkdownRichPreview(activeFile.markdownSource, activeFile.markdownOptions);
  });

  const resolvedLeadingChanges = $derived(
    activeFile
      ? typeof leadingChangeCount === "function"
        ? leadingChangeCount(activeFile)
        : leadingChangeCount
      : 0,
  );
  const bodyChangeCount = $derived(
    resolvedMarkdownPreview
      ? resolvedMarkdownPreview.blocks.filter((block) => block.hasChanges).length
      : 0,
  );
  const totalRenderedChanges = $derived(resolvedLeadingChanges + bodyChangeCount);
  const markdownActiveChange = $derived(
    activeChangeIndex !== null && activeChangeIndex >= resolvedLeadingChanges
      ? activeChangeIndex - resolvedLeadingChanges
      : null,
  );

  const fallbackHunks = $derived(diffFileFallbackHunks(activeFile));
  const hasSourceDiffContent = $derived(
    Boolean(
      activeFile && (activeFile.patch?.trim() || (activeFile.hunks && activeFile.hunks.length > 0)),
    ),
  );
  const activeHunkCount = $derived(diffFileHunkCount(activeFile));
  const canStepHunks = $derived(
    activeHunkCount > 1 && (Boolean(onStepHunk) || (!sourceDiff && fallbackHunks.length > 1)),
  );

  const layoutToggleVisible = $derived(showLayoutToggle && Boolean(activeFile || main));
  const wordWrapVisible = $derived(
    showWordWrap === "diff-only"
      ? Boolean(activeFile && activeFileView === "diff")
      : Boolean(showWordWrap),
  );

  const activeSlotContext = $derived<DiffFileSlotContext | null>(
    activeEntry
      ? {
          file: activeEntry.file,
          index: activeEntry.index,
          status: activeEntry.status,
          view: activeFileView,
          viewMode: effectiveViewMode,
          wordWrap,
          activeChangeIndex,
          activeHunkIndex,
        }
      : null,
  );

  const mainSlotContext = $derived<DiffMainSlotContext>({
    files,
    grouped,
    selectedPath: resolvedSelectedPath,
    activeFile,
    viewMode: effectiveViewMode,
    wordWrap,
    narrowLayout,
    narrowSidebar,
    viewedPaths,
    selectFile,
    toggleViewed,
  });

  let lastResetKey = "";
  $effect(() => {
    const nextKey = activeFile ? `${activeFile.path}\0${activeFileView}` : "";
    if (nextKey !== lastResetKey) {
      lastResetKey = nextKey;
      activeChangeIndex = null;
      activeHunkIndex = -1;
    }
  });

  export function resetScroll(): void {
    const mainEl = rootEl?.querySelector<HTMLElement>(".kit-sidebar-layout__main");
    if (mainEl) mainEl.scrollTop = 0;
  }

  export function selectFile(path: string): void {
    selectedPath = path;
    activeChangeIndex = null;
    activeHunkIndex = -1;
    if (narrowSidebar) sidebarCollapsed = true;
    resetScroll();
    onSelectFile?.(path);
  }

  export function stepFile(delta: -1 | 1): void {
    if (navFiles.length === 0) return;
    if (selectedNavIndex < 0) {
      selectFile(navFiles[delta > 0 ? 0 : navFiles.length - 1]!.file.path);
      return;
    }
    const next = (selectedNavIndex + delta + navFiles.length) % navFiles.length;
    selectFile(navFiles[next]!.file.path);
  }

  export function stepChange(delta: -1 | 1): void {
    if (!activeFile || totalRenderedChanges <= 0) return;
    const next =
      activeChangeIndex === null
        ? delta > 0
          ? 0
          : totalRenderedChanges - 1
        : (activeChangeIndex + delta + totalRenderedChanges) % totalRenderedChanges;
    activeChangeIndex = next;
    if (next < resolvedLeadingChanges) {
      onStepLeadingChange?.(activeFile, next);
    } else {
      markdownDiffRef?.scrollToChange(next - resolvedLeadingChanges, "smooth");
    }
  }

  export function stepHunk(delta: -1 | 1): void {
    if (!activeFile || !canStepHunks) return;
    const next =
      activeHunkIndex < 0
        ? delta > 0
          ? 0
          : activeHunkCount - 1
        : (activeHunkIndex + delta + activeHunkCount) % activeHunkCount;
    activeHunkIndex = next;
    if (onStepHunk) {
      onStepHunk(activeFile, next);
    } else {
      const target = rootEl?.querySelector<HTMLElement>(`[data-kit-diff-fallback-hunk="${next}"]`);
      target?.scrollIntoView?.({ block: "center", behavior: "smooth" });
    }
  }

  export function focusFilter(): void {
    if (!searchVisible) return;
    sidebarCollapsed = false;
    void tick().then(() => searchInputEl?.focus());
  }

  function toggleViewed(path: string, next?: boolean): void {
    const value = next ?? !viewedPaths[path];
    viewedPaths = { ...viewedPaths, [path]: value };
    onToggleViewed?.(path, value);
  }

  function setFileView(path: string, next: DiffFileViewerMode): void {
    fileViews = { ...fileViews, [path]: next };
    activeChangeIndex = null;
    activeHunkIndex = -1;
    onFileViewChange?.(path, next);
  }

  function handleViewModeChange(mode: DiffViewMode): void {
    viewMode = mode;
    onViewModeChange?.(mode);
  }

  function handleWordWrapChange(wrap: boolean): void {
    wordWrap = wrap;
    onWordWrapChange?.(wrap);
  }

  function isEditableTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
    return target.isContentEditable || target.closest("[contenteditable='true']") !== null;
  }

  function hasForeignOpenModal(): boolean {
    if (typeof document === "undefined") return false;
    for (const modal of document.querySelectorAll('[aria-modal="true"], dialog[open]')) {
      if (!rootEl || !modal.contains(rootEl)) return true;
    }
    return false;
  }

  const isMac = isMacPlatform();
  const shortcutBindings = [
    {
      parsed: parseShortcut("/"),
      repeat: false,
      canRun: () => searchVisible,
      run: () => focusFilter(),
    },
    {
      parsed: parseShortcut("]"),
      repeat: true,
      canRun: () => navFiles.length > 0,
      run: () => stepFile(1),
    },
    {
      parsed: parseShortcut("["),
      repeat: true,
      canRun: () => navFiles.length > 0,
      run: () => stepFile(-1),
    },
    {
      parsed: parseShortcut("v"),
      repeat: false,
      canRun: () => Boolean(showViewedControls && activeFile),
      run: () => {
        if (activeFile) toggleViewed(activeFile.path);
      },
    },
    {
      parsed: parseShortcut("d"),
      repeat: false,
      canRun: () => Boolean(activeFile && canToggleActiveView),
      run: () => {
        if (activeFile) {
          setFileView(activeFile.path, activeFileView === "rendered" ? "diff" : "rendered");
        }
      },
    },
    {
      parsed: parseShortcut("s"),
      repeat: false,
      canRun: () => Boolean(layoutToggleVisible && !narrowLayout),
      run: () => handleViewModeChange(viewMode === "unified" ? "split" : "unified"),
    },
    {
      parsed: parseShortcut("w"),
      repeat: false,
      canRun: () => wordWrapVisible,
      run: () => handleWordWrapChange(!wordWrap),
    },
    {
      parsed: parseShortcut("n"),
      repeat: true,
      canRun: () =>
        Boolean(
          activeFile && (activeFileView === "rendered" ? totalRenderedChanges > 0 : canStepHunks),
        ),
      run: () => {
        if (activeFileView === "rendered") stepChange(1);
        else stepHunk(1);
      },
    },
    {
      parsed: parseShortcut("p"),
      repeat: true,
      canRun: () =>
        Boolean(
          activeFile && (activeFileView === "rendered" ? totalRenderedChanges > 0 : canStepHunks),
        ),
      run: () => {
        if (activeFileView === "rendered") stepChange(-1);
        else stepHunk(-1);
      },
    },
  ];

  function handleWindowKeydown(event: KeyboardEvent): void {
    if (!enableShortcuts || !shortcutsActive) return;
    if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
    if (appShortcuts.activeScope() !== ROOT_SCOPE || hasForeignOpenModal()) return;
    if (isEditableTarget(event.target)) return;
    for (const binding of shortcutBindings) {
      if (!shortcutMatches(binding.parsed, event, isMac)) continue;
      if (!binding.canRun()) return;
      event.preventDefault();
      if (event.repeat && !binding.repeat) return;
      binding.run();
      return;
    }
  }
</script>

<svelte:window onkeydown={handleWindowKeydown} />

{#snippet renderFileIdentityExtra()}
  {#if fileIdentityExtra && activeSlotContext}
    {@render fileIdentityExtra(activeSlotContext)}
  {/if}
{/snippet}

{#snippet renderFileHeaderControls()}
  {#if fileHeaderControls && activeSlotContext}
    {@render fileHeaderControls(activeSlotContext)}
  {/if}
{/snippet}

{#snippet renderMarkdownHeader()}
  {#if markdownHeader && activeSlotContext}
    {@render markdownHeader(activeSlotContext)}
  {/if}
{/snippet}

{#snippet renderMarkdownFooter()}
  {#if markdownFooter && activeSlotContext}
    {@render markdownFooter(activeSlotContext)}
  {/if}
{/snippet}

{#snippet renderMarkdownAfterBlock(blockCtx: MarkdownDiffBlockContext)}
  {#if markdownAfterBlock && activeSlotContext}
    {@render markdownAfterBlock(activeSlotContext, blockCtx)}
  {/if}
{/snippet}

{#snippet renderMarkdownAfterBeforeBlock(blockCtx: MarkdownDiffBlockContext)}
  {#if markdownAfterBeforeBlock && activeSlotContext}
    {@render markdownAfterBeforeBlock(activeSlotContext, blockCtx)}
  {/if}
{/snippet}

{#snippet renderMarkdownAfterAfterBlock(blockCtx: MarkdownDiffBlockContext)}
  {#if markdownAfterAfterBlock && activeSlotContext}
    {@render markdownAfterAfterBlock(activeSlotContext, blockCtx)}
  {/if}
{/snippet}

<div
  bind:this={rootEl}
  class={["kit-diff-viewer", className]}
  data-kit-diff-effective-view={effectiveViewMode}
>
  <DiffToolbar
    showSidebarToggle={!resolvedHideSidebar}
    {sidebarCollapsed}
    onToggleSidebar={() => {
      sidebarCollapsed = !sidebarCollapsed;
    }}
    {viewedCount}
    totalCount={files.length}
    showViewedProgress={showViewedControls}
    {viewMode}
    showLayoutToggle={layoutToggleVisible}
    onViewModeChange={handleViewModeChange}
    {narrowLayoutBreakpoint}
    {wordWrap}
    showWordWrap={wordWrapVisible}
    onWordWrapChange={handleWordWrapChange}
    meta={toolbarMeta}
    actions={toolbarActions}
  />

  {#if subbar}
    <div class="kit-diff-viewer__subbar">
      {@render subbar()}
    </div>
  {/if}

  <CollapsibleSidebar
    isCollapsed={sidebarCollapsed}
    hideSidebar={resolvedHideSidebar}
    {sidebarWidth}
    {minSidebarWidth}
    {maxSidebarWidth}
    {onSidebarResize}
    overlayOnNarrow
  >
    {#snippet sidebar()}
      <DiffFileTree
        {files}
        {grouped}
        selectedPath={showCustomPane ? null : resolvedSelectedPath}
        onSelect={selectFile}
        bind:query
        bind:filter
        {viewedPaths}
        {showSearch}
        {showChangeFilter}
        {separateDeleted}
        {autoCollapseDeletedThreshold}
        {rootLabel}
        {searchPlaceholder}
        ariaLabel={sidebarAriaLabel}
        bind:searchInputEl
        top={sidebarTop}
        {fileTrailing}
      />
    {/snippet}

    {#if main}
      {@render main(mainSlotContext)}
    {:else if (showCustomPane || !activeFile) && customPane}
      {@render customPane()}
    {:else if activeFile && activeSlotContext}
      <div
        id={activeFile.anchorId}
        class="kit-diff-viewer__file-panel"
        data-kit-diff-active-file={activeFile.path}
      >
        <DiffFileHeader
          file={activeFile}
          view={activeFileView}
          canToggleView={canToggleActiveView}
          onViewChange={(next) => setFileView(activeFile.path, next)}
          stepCount={activeFileView === "rendered" ? totalRenderedChanges : activeHunkCount}
          activeStepIndex={activeFileView === "rendered"
            ? activeChangeIndex
            : activeHunkIndex >= 0
              ? activeHunkIndex
              : null}
          stepSingular={activeFileView === "rendered" ? "change" : "hunk"}
          stepPlural={activeFileView === "rendered" ? "changes" : "hunks"}
          showStepper={activeFileView === "rendered" ? totalRenderedChanges > 0 : canStepHunks}
          onStepPrev={() => (activeFileView === "rendered" ? stepChange(-1) : stepHunk(-1))}
          onStepNext={() => (activeFileView === "rendered" ? stepChange(1) : stepHunk(1))}
          showViewed={showViewedControls}
          viewed={Boolean(viewedPaths[activeFile.path])}
          onViewedChange={(checked) => toggleViewed(activeFile.path, checked)}
          fileIndex={selectedNavIndex}
          fileCount={navFiles.length}
          onPrevFile={() => stepFile(-1)}
          onNextFile={() => stepFile(1)}
          prevFileTitle="Previous file ([)"
          nextFileTitle="Next file (])"
          identityExtra={fileIdentityExtra ? renderFileIdentityExtra : undefined}
          controlsExtra={fileHeaderControls ? renderFileHeaderControls : undefined}
        />

        {#if activeFileView === "rendered" && resolvedMarkdownPreview}
          <div
            class="kit-diff-viewer__rendered"
            {@attach (node) =>
              onRenderedRoot && activeFile ? onRenderedRoot(node, activeFile) : undefined}
          >
            {#if beforeFileContent}
              {@render beforeFileContent(activeSlotContext)}
            {/if}
            <MarkdownDiff
              bind:this={markdownDiffRef}
              preview={resolvedMarkdownPreview}
              viewMode={effectiveViewMode}
              stackBreakpoint={narrowLayoutBreakpoint}
              beforeLabel={markdownBeforeLabel}
              afterLabel={markdownAfterLabel}
              activeChangeIndex={markdownActiveChange}
              onChangeClick={(entry) => {
                activeChangeIndex = resolvedLeadingChanges + entry.changeIndex;
              }}
              header={markdownHeader ? renderMarkdownHeader : undefined}
              footer={markdownFooter ? renderMarkdownFooter : undefined}
              afterBlock={markdownAfterBlock ? renderMarkdownAfterBlock : undefined}
              afterBeforeBlock={markdownAfterBeforeBlock
                ? renderMarkdownAfterBeforeBlock
                : undefined}
              afterAfterBlock={markdownAfterAfterBlock ? renderMarkdownAfterAfterBlock : undefined}
            />
            {#if afterFileContent}
              {@render afterFileContent(activeSlotContext)}
            {/if}
          </div>
        {:else}
          <div class="kit-diff-viewer__source">
            {#if beforeFileContent}
              {@render beforeFileContent(activeSlotContext)}
            {/if}
            {#if activeFile.isBinary}
              <p class="kit-diff-viewer__empty">{binaryLabel}</p>
            {:else if !hasSourceDiffContent}
              <p class="kit-diff-viewer__empty">{emptyDiffLabel}</p>
            {:else if sourceDiff}
              {@render sourceDiff(activeSlotContext)}
            {:else if fallbackHunks.length > 0}
              <div class="kit-diff-viewer__fallback-hunks">
                {#each fallbackHunks as hunk (hunk.index)}
                  <pre
                    class={[
                      "kit-diff-viewer__fallback-patch",
                      wordWrap && "kit-diff-viewer__fallback-patch--wrap",
                      activeHunkIndex === hunk.index && "kit-diff-viewer__fallback-patch--active",
                    ]}
                    data-kit-diff-fallback-hunk={hunk.index}
                    data-kit-diff-active-hunk={activeHunkIndex === hunk.index
                      ? "true"
                      : undefined}>{hunk.text}</pre>
                {/each}
              </div>
            {:else}
              <pre
                class={[
                  "kit-diff-viewer__fallback-patch",
                  wordWrap && "kit-diff-viewer__fallback-patch--wrap",
                ]}>{activeFile.patch}</pre>
            {/if}
            {#if afterFileContent}
              {@render afterFileContent(activeSlotContext)}
            {/if}
          </div>
        {/if}
      </div>
    {:else}
      <p class="kit-diff-viewer__empty">{files.length > 0 ? noSelectionLabel : emptyLabel}</p>
    {/if}
  </CollapsibleSidebar>
</div>

<style>
  .kit-diff-viewer {
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
    background: var(--bg-surface);
  }

  .kit-diff-viewer :global(.kit-sidebar-layout__main) {
    background: var(--bg-surface);
  }

  .kit-diff-viewer__subbar {
    flex-shrink: 0;
    border-bottom: var(--border-width) solid var(--border-muted);
    background: var(--bg-surface);
  }

  .kit-diff-viewer__file-panel {
    min-width: 0;
  }

  .kit-diff-viewer__rendered {
    min-width: 0;
    background: var(--bg-surface);
  }

  .kit-diff-viewer__source {
    min-width: 0;
    background: var(--bg-inset);
  }

  .kit-diff-viewer__fallback-hunks {
    display: flex;
    flex-direction: column;
  }

  .kit-diff-viewer__fallback-patch {
    margin: 0;
    padding: var(--space-4) var(--space-5);
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    line-height: 1.5;
    overflow-x: auto;
    color: var(--text-primary);
  }

  .kit-diff-viewer__fallback-patch + .kit-diff-viewer__fallback-patch {
    border-top: var(--border-width) solid var(--border-muted);
  }

  .kit-diff-viewer__fallback-patch--active {
    outline: 2px solid color-mix(in srgb, var(--accent-blue) 60%, transparent);
    outline-offset: -2px;
  }

  .kit-diff-viewer__fallback-patch--wrap {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .kit-diff-viewer__empty {
    margin: 0;
    padding: var(--space-6);
    color: var(--text-muted);
    font-size: var(--font-size-sm);
  }
</style>

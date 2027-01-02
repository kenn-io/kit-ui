<script module lang="ts">
  export type * from "./diff-viewer.js";
</script>

<script lang="ts">
  import ArrowDownIcon from "@lucide/svelte/icons/arrow-down";
  import ArrowUpIcon from "@lucide/svelte/icons/arrow-up";
  import CheckIcon from "@lucide/svelte/icons/check";
  import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";
  import ChevronRightIcon from "@lucide/svelte/icons/chevron-right";
  import { tick, untrack, type Snippet } from "svelte";
  import { MediaQuery } from "svelte/reactivity";
  import { MEDIA } from "../breakpoints.js";
  import { surroundingShortcutScope } from "../utils/dialog-shortcuts.svelte.js";
  import type { DiffViewMode } from "../utils/diff.js";
  import {
    buildMarkdownRichPreview,
    type MarkdownRichPreview,
  } from "../utils/markdown-rich-preview.js";
  import { escapeLayer } from "../utils/overlay.js";
  import { overlayScrollbars } from "../utils/overlay-scrollbars.js";
  import { appShortcuts, createShortcutManager } from "../utils/shortcuts.js";
  import Button from "./Button.svelte";
  import Checkbox from "./Checkbox.svelte";
  import Chip from "./Chip.svelte";
  import CollapsibleSidebar from "./CollapsibleSidebar.svelte";
  import CopyButton from "./CopyButton.svelte";
  import DiffStats from "./DiffStats.svelte";
  import IconButton from "./IconButton.svelte";
  import MarkdownDiff from "./MarkdownDiff.svelte";
  import SearchInput from "./SearchInput.svelte";
  import SegmentedControl from "./SegmentedControl.svelte";
  import SidebarToggle from "./SidebarToggle.svelte";
  import Toggle from "./Toggle.svelte";
  import type { MarkdownDiffHandle } from "./markdown-diff.js";
  import {
    defaultSelectedDiffPath,
    diffFileHunkCount,
    formatDiffFileDisplayPath,
    groupDiffFiles,
    normalizeDiffFileStatus,
    type DiffFileChangeFilter,
    type DiffFileSlotContext,
    type DiffFileViewerMode,
    type DiffMainSlotContext,
    type DiffNarrowBreakpoint,
    type DiffViewerFile,
  } from "./diff-viewer.js";

  interface Props {
    files: readonly DiffViewerFile[];
    selectedPath?: string | null | undefined;
    onSelectFile?: ((path: string) => void) | undefined;
    viewMode?: DiffViewMode | undefined;
    wordWrap?: boolean | undefined;
    viewedPaths?: Record<string, boolean> | undefined;
    fileViews?: Record<string, DiffFileViewerMode> | undefined;
    query?: string | undefined;
    filter?: DiffFileChangeFilter | undefined;
    sidebarCollapsed?: boolean | undefined;
    sidebarWidth?: number | undefined;
    onSidebarResize?: ((width: number) => void) | undefined;
    hideSidebar?: boolean | undefined;
    showSearch?: boolean | "auto" | undefined;
    showChangeFilter?: boolean | "auto" | undefined;
    autoCollapseDeletedThreshold?: number | false | undefined;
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
    searchPlaceholder?: string | undefined;
    noMatchingFilesLabel?: string | undefined;
    binaryFileLabel?: string | undefined;
    noSelectionLabel?: string | undefined;
    emptyFilesLabel?: string | undefined;
    sourceUnavailableLabel?: string | undefined;
    emptyDiffLabel?: string | undefined;
    toolbarMeta?: Snippet | undefined;
    toolbarActions?: Snippet | undefined;
    sidebarTop?: Snippet | undefined;
    customPane?: Snippet | undefined;
    main?: Snippet<[DiffMainSlotContext]> | undefined;
    fileHeaderControls?: Snippet<[DiffFileSlotContext]> | undefined;
    beforeFileContent?: Snippet<[DiffFileSlotContext]> | undefined;
    afterFileContent?: Snippet<[DiffFileSlotContext]> | undefined;
    sourceDiff?: Snippet<[DiffFileSlotContext]> | undefined;
    class?: string | undefined;
  }

  const LAYOUT_OPTIONS = [
    { value: "unified", label: "Unified" },
    { value: "split", label: "Split" },
  ];
  const FILE_VIEW_OPTIONS = [
    { value: "rendered", label: "Rendered" },
    { value: "diff", label: "Diff" },
  ];

  let {
    files,
    selectedPath = $bindable<string | null | undefined>(undefined),
    onSelectFile = undefined,
    viewMode = $bindable<DiffViewMode>("unified"),
    wordWrap = $bindable(false),
    viewedPaths = $bindable<Record<string, boolean>>({}),
    fileViews = $bindable<Record<string, DiffFileViewerMode>>({}),
    query = $bindable(""),
    filter = $bindable<DiffFileChangeFilter>("all"),
    sidebarCollapsed = $bindable(false),
    sidebarWidth = 276,
    onSidebarResize = undefined,
    hideSidebar = undefined,
    showSearch = "auto",
    showChangeFilter = "auto",
    autoCollapseDeletedThreshold = undefined,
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
    searchPlaceholder = "Filter files",
    noMatchingFilesLabel = "No matching files",
    binaryFileLabel = "Binary file changed",
    noSelectionLabel = "Select a file",
    emptyFilesLabel = "No changed files",
    sourceUnavailableLabel = "Source diff preview unavailable",
    emptyDiffLabel = "No textual diff",
    toolbarMeta = undefined,
    toolbarActions = undefined,
    sidebarTop = undefined,
    customPane = undefined,
    main = undefined,
    fileHeaderControls = undefined,
    beforeFileContent = undefined,
    afterFileContent = undefined,
    sourceDiff = undefined,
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
  let activeStepIndex = $state<number | null>(null);
  let collapsedGroups = $state<Record<string, boolean>>({});
  let searchCollapsedGroups = $state<Record<string, boolean>>({});
  let lastSearchQuery = "";
  let lastScrolledPath: string | null = null;

  $effect(() => {
    const trimmed = query.trim();
    if (trimmed !== lastSearchQuery) {
      lastSearchQuery = trimmed;
      searchCollapsedGroups = {};
    }
  });

  const grouped = $derived(groupDiffFiles(files, { query, filter, autoCollapseDeletedThreshold }));
  const navFiles = $derived(grouped.orderedFiles);
  const resolvedHideSidebar = $derived(hideSidebar ?? (files.length === 0 && !sidebarTop));
  const searchVisible = $derived(
    !resolvedHideSidebar && (showSearch === "auto" ? files.length > 1 : Boolean(showSearch)),
  );
  const changeFilterVisible = $derived(
    showChangeFilter === "auto"
      ? grouped.counts.changed > 0 && grouped.counts.deleted > 0
      : Boolean(showChangeFilter),
  );
  const filterOptions = $derived([
    { value: "all", label: `All (${grouped.counts.total})` },
    { value: "changed", label: `Changed (${grouped.counts.changed})` },
    { value: "deleted", label: `Deleted (${grouped.counts.deleted})` },
  ]);
  function isPathViewed(path: string): boolean {
    return Object.hasOwn(viewedPaths, path) && Boolean(viewedPaths[path]);
  }

  const viewedCount = $derived(files.filter((file) => isPathViewed(file.path)).length);

  function isGroupCollapsed(
    groupKey: string,
    collapsedByDefault: boolean,
    containsSelected: boolean,
  ): boolean {
    if (query.trim()) return searchCollapsedGroups[groupKey] ?? false;
    return collapsedGroups[groupKey] ?? (collapsedByDefault && !containsSelected);
  }

  function toggleGroup(groupKey: string, nextCollapsed: boolean): void {
    if (query.trim())
      searchCollapsedGroups = { ...searchCollapsedGroups, [groupKey]: nextCollapsed };
    else collapsedGroups = { ...collapsedGroups, [groupKey]: nextCollapsed };
  }

  function revealSelectedRow(path: string, isSelected: boolean) {
    return (node: HTMLButtonElement) => {
      if (!isSelected || lastScrolledPath === path) return;
      lastScrolledPath = path;
      const container = node.closest<HTMLElement>(".kit-diff-tree__groups");
      if (container) {
        const row = node.getBoundingClientRect();
        const box = container.getBoundingClientRect();
        if (row.top < box.top) container.scrollTop -= box.top - row.top;
        else if (row.bottom > box.bottom) container.scrollTop += row.bottom - box.bottom;
      }
      return () => {
        if (lastScrolledPath === path) lastScrolledPath = null;
      };
    };
  }

  let wasNarrowSidebar = false;
  let wasCustomPane = false;
  $effect.pre(() => {
    const isNarrow = wideQuery.current;
    if ((isNarrow && !wasNarrowSidebar) || (showCustomPane && !wasCustomPane && isNarrow)) {
      sidebarCollapsed = true;
    }
    wasNarrowSidebar = isNarrow;
    wasCustomPane = showCustomPane;
  });

  // When the file tree collapses while keyboard focus is inside it (e.g.
  // narrowing the window or pressing Escape in narrow overlay mode), move
  // focus to the toolbar toggle unless the app already moved focus elsewhere.
  let wasSidebarCollapsed = untrack(() => sidebarCollapsed);
  $effect.pre(() => {
    const collapsed = sidebarCollapsed;
    if (!wasSidebarCollapsed && collapsed) {
      const tree = rootEl?.querySelector<HTMLElement>(".kit-diff-tree");
      const hadFocus = Boolean(tree?.contains(document.activeElement));
      if (hadFocus) {
        void tick().then(() => {
          const active = document.activeElement;
          if (
            active === null ||
            active === document.body ||
            !active.isConnected ||
            tree?.contains(active)
          ) {
            rootEl
              ?.querySelector<HTMLButtonElement>(".kit-diff-toolbar .kit-sidebar-toggle")
              ?.focus({ preventScroll: true });
          }
        });
      }
    }
    wasSidebarCollapsed = collapsed;
  });

  $effect(() => {
    if (!narrowSidebar || sidebarCollapsed || resolvedHideSidebar) return;
    return escapeLayer(() => {
      sidebarCollapsed = true;
    }, rootEl);
  });

  const resolvedSelectedPath = $derived.by<string | null>(() => {
    if (selectedPath === null) return null;
    if (selectedPath !== undefined && files.some((file) => file.path === selectedPath)) {
      return selectedPath;
    }
    return defaultSelectedDiffPath(files);
  });

  const activeIndex = $derived(
    showCustomPane || !resolvedSelectedPath
      ? -1
      : files.findIndex((file) => file.path === resolvedSelectedPath),
  );
  const activeFile = $derived(activeIndex >= 0 ? files[activeIndex]! : null);
  const activeStatus = $derived(
    activeFile ? normalizeDiffFileStatus(activeFile.status) : "modified",
  );
  const activeDisplayPath = $derived(activeFile ? formatDiffFileDisplayPath(activeFile) : "");
  const selectedNavIndex = $derived(
    activeFile ? navFiles.findIndex((entry) => entry.file.path === activeFile.path) : -1,
  );

  const hasMarkdownPreview = $derived(
    Boolean(
      activeFile && (activeFile.markdownPreview != null || activeFile.markdownSource != null),
    ),
  );
  const hasSourceSurface = $derived(Boolean(sourceDiff || main));
  const canToggleActiveView = $derived(hasMarkdownPreview && hasSourceSurface);
  const activeFileView = $derived.by<DiffFileViewerMode>(() => {
    if (!activeFile || !hasMarkdownPreview) return "diff";
    if (!hasSourceSurface) return "rendered";
    return Object.hasOwn(fileViews, activeFile.path)
      ? fileViews[activeFile.path]!
      : (activeFile.defaultView ?? "rendered");
  });
  const resolvedMarkdownPreview = $derived.by<MarkdownRichPreview | null>(() => {
    if (!activeFile || activeFileView !== "rendered") return null;
    if (activeFile.markdownPreview) return activeFile.markdownPreview;
    if (!activeFile.markdownSource || typeof document === "undefined") return null;
    return buildMarkdownRichPreview(activeFile.markdownSource, activeFile.markdownOptions);
  });
  const isRendered = $derived(resolvedMarkdownPreview !== null);

  const resolvedLeadingChanges = $derived(
    !activeFile
      ? 0
      : typeof leadingChangeCount === "function"
        ? leadingChangeCount(activeFile)
        : leadingChangeCount,
  );
  const activeStepCount = $derived.by(() => {
    if (activeFileView === "rendered") {
      return (
        resolvedLeadingChanges +
        (resolvedMarkdownPreview?.blocks.filter((block) => block.hasChanges).length ?? 0)
      );
    }
    const hunks = onStepHunk ? diffFileHunkCount(activeFile) : 0;
    return hunks > 1 ? hunks : 0;
  });

  const layoutToggleVisible = $derived(
    showLayoutToggle &&
      !narrowLayout &&
      Boolean(
        main ||
        (!showCustomPane && activeFile && ((sourceDiff && !activeFile.isBinary) || isRendered)),
      ),
  );
  const wordWrapVisible = $derived(
    showWordWrap === "diff-only"
      ? Boolean(
          activeFile && activeFileView === "diff" && (main || (sourceDiff && !activeFile.isBinary)),
        )
      : Boolean(showWordWrap),
  );

  const activeSlotContext = $derived<DiffFileSlotContext | null>(
    activeFile
      ? {
          file: activeFile,
          index: activeIndex,
          status: activeStatus,
          view: activeFileView,
          viewMode: effectiveViewMode,
          wordWrap,
          activeChangeIndex: activeFileView === "rendered" ? activeStepIndex : null,
          activeHunkIndex: activeFileView === "diff" ? (activeStepIndex ?? -1) : -1,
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

  function scrollMainTop(): void {
    rootEl?.querySelector<HTMLElement>(".kit-sidebar-layout__main")?.scrollTo({ top: 0 });
  }

  let lastResetKey = "";
  let lastScrolledPane = "";
  $effect(() => {
    const filePath = activeFile?.path ?? "";
    const nextKey = filePath ? `${filePath}\0${activeFileView}` : "";
    if (nextKey !== lastResetKey) {
      lastResetKey = nextKey;
      activeStepIndex = null;
    }
    const paneKey = showCustomPane ? "\0custom" : filePath;
    if (paneKey !== lastScrolledPane) {
      lastScrolledPane = paneKey;
      scrollMainTop();
    }
  });

  function selectFile(path: string): void {
    selectedPath = path;
    activeStepIndex = null;
    if (narrowSidebar) sidebarCollapsed = true;
    scrollMainTop();
    onSelectFile?.(path);
  }

  function cycleIndex(current: number | null, length: number, delta: -1 | 1): number {
    if (current === null || current < 0) return delta > 0 ? 0 : length - 1;
    return (current + delta + length) % length;
  }

  function stepFile(delta: -1 | 1): void {
    if (navFiles.length > 0) {
      selectFile(navFiles[cycleIndex(selectedNavIndex, navFiles.length, delta)]!.file.path);
    }
  }

  function stepActive(delta: -1 | 1): void {
    if (!activeFile || activeStepCount <= 0) return;
    const next = cycleIndex(activeStepIndex, activeStepCount, delta);
    activeStepIndex = next;
    if (activeFileView === "rendered") {
      if (next < resolvedLeadingChanges) onStepLeadingChange?.(activeFile, next);
      else markdownDiffRef?.scrollToChange(next - resolvedLeadingChanges, "smooth");
    } else {
      onStepHunk?.(activeFile, next);
    }
  }

  function toggleViewed(path: string, next?: boolean): void {
    viewedPaths = { ...viewedPaths, [path]: next ?? !isPathViewed(path) };
  }

  function setFileView(path: string, next: DiffFileViewerMode): void {
    fileViews = { ...fileViews, [path]: next };
  }

  function hasForeignOpenModal(): boolean {
    return (
      typeof document !== "undefined" &&
      Array.from(document.querySelectorAll('[aria-modal="true"], dialog[open]')).some(
        (modal) => !rootEl || !modal.contains(rootEl),
      )
    );
  }

  /** Svelte makes content inert while it fades out, after its dialog closed. An
   * open native dialog works on an inert page. */
  function isInert(): boolean {
    return rootEl?.closest("[inert], dialog[open]")?.hasAttribute("inert") ?? false;
  }

  const shortcutScope = surroundingShortcutScope();
  const shortcuts = createShortcutManager();
  shortcuts.register(
    "/",
    () => {
      sidebarCollapsed = false;
      void tick().then(() => searchInputEl?.focus());
    },
    { enabled: () => searchVisible },
  );
  shortcuts.register("]", () => stepFile(1), { repeat: true, enabled: () => navFiles.length > 0 });
  shortcuts.register("[", () => stepFile(-1), { repeat: true, enabled: () => navFiles.length > 0 });
  shortcuts.register("v", () => activeFile && toggleViewed(activeFile.path), {
    enabled: () => Boolean(showViewedControls && activeFile),
  });
  shortcuts.register(
    "d",
    () =>
      activeFile &&
      setFileView(activeFile.path, activeFileView === "rendered" ? "diff" : "rendered"),
    { enabled: () => Boolean(activeFile && canToggleActiveView) },
  );
  shortcuts.register("s", () => (viewMode = viewMode === "unified" ? "split" : "unified"), {
    enabled: () => layoutToggleVisible,
  });
  shortcuts.register("w", () => (wordWrap = !wordWrap), { enabled: () => wordWrapVisible });
  shortcuts.register("n", () => stepActive(1), {
    repeat: true,
    enabled: () => activeStepCount > 0,
  });
  shortcuts.register("p", () => stepActive(-1), {
    repeat: true,
    enabled: () => activeStepCount > 0,
  });

  function handleWindowKeydown(event: KeyboardEvent): void {
    if (!enableShortcuts || appShortcuts.activeScope() !== shortcutScope()) return;
    if (hasForeignOpenModal() || isInert()) return;
    shortcuts.handleKeydown(event);
  }
</script>

<svelte:window onkeydown={handleWindowKeydown} />

<div
  bind:this={rootEl}
  class={["kit-diff-viewer", className]}
  data-kit-diff-effective-view={effectiveViewMode}
>
  <div class="kit-diff-toolbar">
    <div class="kit-diff-toolbar__meta">
      {#if !resolvedHideSidebar}
        <SidebarToggle
          state={sidebarCollapsed ? "collapsed" : "expanded"}
          label="file tree"
          onclick={() => (sidebarCollapsed = !sidebarCollapsed)}
        />
      {/if}
      {#if toolbarMeta}
        {@render toolbarMeta()}
      {/if}
    </div>
    <div class="kit-diff-toolbar__controls">
      {#if showViewedControls && files.length > 0}
        <span class="kit-diff-toolbar__progress" data-kit-diff-progress>
          {viewedCount} / {files.length} viewed
        </span>
      {/if}
      {#if layoutToggleVisible}
        <div class="kit-diff-toolbar__layout-toggle">
          <SegmentedControl
            ariaLabel="Diff layout"
            value={viewMode}
            onchange={(next) => (viewMode = next as DiffViewMode)}
            options={LAYOUT_OPTIONS}
          />
        </div>
      {/if}
      {#if wordWrapVisible}
        <Toggle checked={wordWrap} label="Wrap" onchange={(checked) => (wordWrap = checked)} />
      {/if}
      {#if toolbarActions}
        {@render toolbarActions()}
      {/if}
    </div>
  </div>

  <CollapsibleSidebar
    isCollapsed={sidebarCollapsed}
    hideSidebar={resolvedHideSidebar}
    {sidebarWidth}
    minSidebarWidth={200}
    maxSidebarWidth={460}
    {onSidebarResize}
    overlayOnNarrow
  >
    {#snippet sidebar()}
      {@const treeSelectedPath = showCustomPane ? null : resolvedSelectedPath}
      <nav class="kit-diff-tree" aria-label="Changed files">
        {#if sidebarTop || searchVisible || changeFilterVisible}
          <div class="kit-diff-tree__head">
            {#if sidebarTop}
              {@render sidebarTop()}
            {/if}
            {#if searchVisible}
              <SearchInput
                bind:inputEl={searchInputEl}
                bind:value={query}
                size="sm"
                block
                placeholder={searchPlaceholder}
                ariaLabel={searchPlaceholder}
              />
            {/if}
            {#if changeFilterVisible}
              <SegmentedControl
                ariaLabel="Filter files by change"
                value={filter}
                onchange={(value) => (filter = value as DiffFileChangeFilter)}
                options={filterOptions}
                block
              />
            {/if}
          </div>
        {/if}

        <div class="kit-diff-tree__groups" {@attach overlayScrollbars({ axis: "y" })}>
          {#if grouped.groups.length === 0}
            <p class="kit-diff-tree__empty">{noMatchingFilesLabel}</p>
          {:else}
            {#each grouped.groups as group (group.key)}
              {@const containsSelected =
                treeSelectedPath !== null &&
                group.files.some((entry) => entry.file.path === treeSelectedPath)}
              {@const showGroupHeader =
                grouped.groups.length > 1 || group.deleted || group.directory !== ""}
              {@const collapsed =
                showGroupHeader &&
                isGroupCollapsed(group.key, group.collapsedByDefault, containsSelected)}
              <div class="kit-diff-tree__group" data-kit-diff-group={group.key}>
                {#if showGroupHeader}
                  <button
                    type="button"
                    class={[
                      "kit-diff-tree__group-toggle",
                      "kit-control-states",
                      collapsed &&
                        containsSelected &&
                        "kit-diff-tree__group-toggle--contains-active",
                    ]}
                    aria-expanded={!collapsed}
                    onclick={() => toggleGroup(group.key, !collapsed)}
                  >
                    {#if collapsed}
                      <ChevronRightIcon size={13} aria-hidden="true" />
                    {:else}
                      <ChevronDownIcon size={13} aria-hidden="true" />
                    {/if}
                    <span class="kit-diff-tree__group-name" title={group.label}>{group.label}</span>
                    <span class="kit-diff-tree__group-meta">
                      {group.files.length}{#if group.deleted}&nbsp;deleted{/if}
                    </span>
                  </button>
                {/if}
                {#if !collapsed}
                  <ul class="kit-diff-tree__list">
                    {#each group.files as entry (entry.file.path)}
                      {@const isSelected = treeSelectedPath === entry.file.path}
                      {@const isViewed = isPathViewed(entry.file.path)}
                      <li>
                        <button
                          type="button"
                          class={[
                            "kit-diff-tree__row",
                            "kit-control-states",
                            isSelected && "kit-diff-tree__row--active",
                            isViewed && "kit-diff-tree__row--viewed",
                          ]}
                          data-kit-diff-file={entry.file.path}
                          aria-current={isSelected ? "page" : undefined}
                          title={entry.file.path}
                          onclick={() => selectFile(entry.file.path)}
                          {@attach revealSelectedRow(entry.file.path, isSelected)}
                        >
                          <span class="kit-sr-only">
                            {entry.status}, {showGroupHeader ? `${entry.file.path}, ` : ""}
                          </span>
                          <span
                            class={[
                              "kit-diff-tree__status",
                              `kit-diff-tree__status--${entry.status}`,
                            ]}
                            aria-hidden="true"
                          >
                            {entry.status[0]!.toUpperCase()}
                          </span>
                          <span
                            class={[
                              "kit-diff-tree__name",
                              entry.status === "deleted" && "kit-diff-tree__name--deleted",
                            ]}
                            aria-hidden={showGroupHeader ? "true" : undefined}
                          >
                            {showGroupHeader ? entry.name : entry.file.path}
                          </span>
                          {#if isViewed}
                            <span class="kit-diff-tree__viewed" role="img" aria-label="Viewed">
                              <CheckIcon size={13} aria-hidden="true" />
                            </span>
                          {/if}
                          {#if
                            entry.file.additions !== undefined || entry.file.deletions !== undefined
                          }
                            <DiffStats
                              additions={entry.file.additions ?? 0}
                              deletions={entry.file.deletions ?? 0}
                              dimZeros
                            />
                          {/if}
                        </button>
                      </li>
                    {/each}
                  </ul>
                {/if}
              </div>
            {/each}
          {/if}
        </div>
      </nav>
    {/snippet}

    {#if main}
      {@render main(mainSlotContext)}
    {:else if (showCustomPane || !activeFile) && customPane}
      {@render customPane()}
    {:else if activeFile && activeSlotContext}
      {@const stepUnit = activeFileView === "rendered" ? "change" : "hunk"}
      <div
        id={activeFile.anchorId}
        class="kit-diff-viewer__file-panel"
        data-kit-diff-active-file={activeFile.path}
      >
        <div class="kit-diff-file-header" data-kit-diff-file-header={activeFile.path}>
          <div class="kit-diff-file-header__identity">
            <code
              class={[
                "kit-diff-file-header__path",
                activeStatus === "deleted" && "kit-diff-file-header__path--deleted",
              ]}
              title={activeDisplayPath}
            >
              {activeDisplayPath}
            </code>
            <CopyButton
              text={activeFile.path}
              ariaLabel={`Copy file path ${activeFile.path}`}
              copiedAriaLabel={`Copied file path ${activeFile.path}`}
              title="Copy file path"
              copiedTitle="Copied"
            />
            {#if activeFile.statusLabel}
              <Chip size="xs" tone={activeFile.statusTone ?? "neutral"} uppercase={false}>
                {activeFile.statusLabel}
              </Chip>
            {/if}
            {#if activeFile.additions !== undefined || activeFile.deletions !== undefined}
              <DiffStats
                additions={activeFile.additions ?? 0}
                deletions={activeFile.deletions ?? 0}
                dimZeros
              />
            {/if}
          </div>

          <div class="kit-diff-file-header__controls">
            {#if activeStepCount > 0}
              <div
                class="kit-diff-file-header__group"
                role="group"
                aria-label={`${activeFileView === "rendered" ? "Changes" : "Hunks"} in ${activeFile.path}`}
              >
                <span class="kit-diff-file-header__count" aria-live="polite" aria-atomic="true">
                  {#if activeStepIndex !== null}
                    {activeStepIndex + 1} / {activeStepCount}
                  {:else}
                    {activeStepCount} {activeStepCount === 1 ? stepUnit : `${stepUnit}s`}
                  {/if}
                </span>
                <Button
                  size="sm"
                  ariaLabel={`Previous ${stepUnit} in ${activeFile.path}`}
                  onclick={() => stepActive(-1)}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  ariaLabel={`Next ${stepUnit} in ${activeFile.path}`}
                  onclick={() => stepActive(1)}
                >
                  Next
                </Button>
              </div>
            {/if}

            {#if fileHeaderControls}
              {@render fileHeaderControls(activeSlotContext)}
            {/if}

            {#if canToggleActiveView}
              <SegmentedControl
                ariaLabel={`View ${activeFile.path}`}
                value={activeFileView}
                onchange={(next) => setFileView(activeFile.path, next as DiffFileViewerMode)}
                options={FILE_VIEW_OPTIONS}
              />
            {/if}

            {#if showViewedControls}
              <Checkbox
                checked={isPathViewed(activeFile.path)}
                label="Viewed"
                ariaLabel={`Viewed ${activeFile.path}`}
                onchange={(checked) => toggleViewed(activeFile.path, checked)}
              />
            {/if}

            {#if navFiles.length > 1}
              <div class="kit-diff-file-header__group" role="group" aria-label="File navigation">
                <span class="kit-diff-file-header__count">
                  {selectedNavIndex >= 0
                    ? `${selectedNavIndex + 1} / ${navFiles.length}`
                    : navFiles.length}
                </span>
                <IconButton
                  size="sm"
                  ariaLabel="Previous file"
                  title="Previous file ([)"
                  onclick={() => stepFile(-1)}
                >
                  <ArrowUpIcon size={14} aria-hidden="true" />
                </IconButton>
                <IconButton
                  size="sm"
                  ariaLabel="Next file"
                  title="Next file (])"
                  onclick={() => stepFile(1)}
                >
                  <ArrowDownIcon size={14} aria-hidden="true" />
                </IconButton>
              </div>
            {/if}
          </div>
        </div>

        <div
          class={isRendered ? "kit-diff-viewer__rendered" : "kit-diff-viewer__source"}
          {@attach (node) => {
            if (!isRendered || !onRenderedRoot || !activeFile) return;
            void effectiveViewMode;
            void resolvedMarkdownPreview;
            return onRenderedRoot(node, activeFile);
          }}
        >
          {#if beforeFileContent}
            {@render beforeFileContent(activeSlotContext)}
          {/if}
          {#if resolvedMarkdownPreview}
            <MarkdownDiff
              bind:this={markdownDiffRef}
              preview={resolvedMarkdownPreview}
              viewMode={effectiveViewMode}
              stackBreakpoint={narrowLayoutBreakpoint}
              activeChangeIndex={
                activeStepIndex !== null && activeStepIndex >= resolvedLeadingChanges
                  ? activeStepIndex - resolvedLeadingChanges
                  : null
              }
              onChangeClick={(entry) =>
                (activeStepIndex = resolvedLeadingChanges + entry.changeIndex)
              }
            />
          {:else if activeFile.isBinary}
            <p class="kit-diff-viewer__empty">{binaryFileLabel}</p>
          {:else if sourceDiff}
            {@render sourceDiff(activeSlotContext)}
          {:else}
            <p class="kit-diff-viewer__empty">
              {activeFile.patch || activeFile.hunks?.length
                ? sourceUnavailableLabel
                : emptyDiffLabel}
            </p>
          {/if}
          {#if afterFileContent}
            {@render afterFileContent(activeSlotContext)}
          {/if}
        </div>
      </div>
    {:else}
      <p class="kit-diff-viewer__empty">
        {files.length > 0 ? noSelectionLabel : emptyFilesLabel}
      </p>
    {/if}
  </CollapsibleSidebar>
</div>

<style>
  .kit-diff-viewer,
  .kit-diff-tree {
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-height: 0;
    overflow: hidden;
  }

  .kit-diff-viewer,
  .kit-diff-viewer__file-panel,
  .kit-diff-viewer__rendered,
  .kit-diff-viewer__source,
  .kit-diff-toolbar__meta,
  .kit-diff-file-header__identity {
    min-width: 0;
  }

  .kit-diff-viewer,
  .kit-diff-viewer :global(.kit-sidebar-layout__main),
  .kit-diff-viewer__rendered {
    background: var(--bg-surface);
  }

  .kit-diff-viewer__source {
    background: var(--bg-inset);
  }

  .kit-diff-viewer__empty {
    margin: 0;
    padding: var(--space-6);
    color: var(--text-muted);
    font-size: var(--font-size-sm);
  }

  .kit-diff-toolbar,
  .kit-diff-file-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2) var(--space-3);
    padding: var(--space-2) var(--space-4);
    border-bottom: var(--border-width) solid var(--diff-border, var(--border-default));
    font-size: var(--font-size-xs);
    font-variant-numeric: tabular-nums;
  }

  .kit-diff-toolbar {
    background: var(--diff-toolbar-bg, var(--bg-inset));
  }

  .kit-diff-file-header {
    position: sticky;
    top: 0;
    z-index: 3;
    background: var(--diff-header-bg, var(--bg-inset));
  }

  .kit-diff-toolbar__meta,
  .kit-diff-toolbar__controls,
  .kit-diff-file-header__identity,
  .kit-diff-file-header__controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2) var(--space-3);
  }

  .kit-diff-file-header__identity {
    gap: var(--space-2);
  }

  .kit-diff-toolbar__controls,
  .kit-diff-file-header__controls,
  .kit-diff-tree__group-meta {
    margin-left: auto;
  }

  .kit-diff-toolbar__progress,
  .kit-diff-file-header__count {
    color: var(--text-muted);
    white-space: nowrap;
  }

  .kit-diff-file-header__count {
    margin-right: var(--space-1);
  }

  .kit-diff-file-header__group {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
  }

  .kit-diff-file-header__path {
    color: var(--diff-text, var(--text-primary));
    font-family: var(--font-mono);
    font-weight: var(--font-weight-semibold, 600);
    overflow-wrap: anywhere;
  }

  .kit-diff-file-header__path--deleted,
  .kit-diff-tree__name--deleted {
    text-decoration: line-through;
  }

  .kit-diff-file-header__path--deleted {
    color: var(--text-secondary);
  }

  .kit-diff-toolbar__layout-toggle :global(.kit-segmented),
  .kit-diff-file-header :global(.kit-segmented) {
    border: var(--border-width) solid var(--border-default);
    background: var(--bg-surface);
  }

  .kit-diff-tree__head {
    display: grid;
    gap: var(--space-2);
    padding: var(--space-3);
    border-bottom: var(--border-width) solid var(--border-muted);
  }

  .kit-diff-tree__head :global(.kit-segmented) {
    width: 100%;
    border: var(--border-width) solid var(--border-muted);
    background: var(--bg-inset);
  }

  .kit-diff-tree__groups {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    padding: var(--space-2);
    display: grid;
    align-content: start;
    gap: var(--space-1);
  }

  .kit-diff-tree__empty {
    margin: 0;
    padding: var(--space-4);
    color: var(--text-muted);
    font-size: var(--font-size-xs);
    text-align: center;
  }

  .kit-diff-tree__group,
  .kit-diff-tree__list {
    display: grid;
    gap: 1px;
    min-width: 0;
  }

  .kit-diff-tree__list {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .kit-diff-tree__group-toggle,
  .kit-diff-tree__row {
    display: flex;
    align-items: center;
    width: 100%;
    padding: var(--space-1) var(--space-2);
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    font: inherit;
    font-size: var(--font-size-xs);
    text-align: left;
    cursor: pointer;
    min-width: 0;
  }

  .kit-diff-tree__group-toggle {
    gap: var(--space-1);
    color: var(--text-muted);
    font-weight: var(--font-weight-medium, 500);
  }

  .kit-diff-tree__row {
    gap: var(--space-2);
    color: var(--text-secondary);
  }

  .kit-diff-tree__group-toggle:hover,
  .kit-diff-tree__row:hover {
    background: var(--bg-surface-hover);
    color: var(--text-primary);
  }

  .kit-diff-tree__group-toggle--contains-active,
  .kit-diff-tree__row--active {
    background: color-mix(in srgb, var(--accent-blue) 12%, var(--bg-inset));
    color: var(--text-primary);
    font-weight: var(--font-weight-medium, 500);
  }

  .kit-diff-tree__row--viewed {
    color: var(--text-muted);
  }

  .kit-diff-tree__group-name,
  .kit-diff-tree__name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: var(--font-mono);
  }

  .kit-diff-tree__name {
    flex: 1 1 auto;
    min-width: 0;
  }

  .kit-diff-toolbar,
  .kit-diff-tree__head,
  .kit-diff-tree__group-meta,
  .kit-diff-tree__status,
  .kit-diff-tree__viewed,
  .kit-diff-tree__row :global(.kit-diff-stats) {
    flex-shrink: 0;
  }

  .kit-diff-tree__group-meta {
    font-variant-numeric: tabular-nums;
  }

  .kit-diff-tree__status {
    width: 12px;
    font-family: var(--font-mono);
    font-size: var(--font-size-2xs);
    font-weight: var(--font-weight-semibold, 600);
    text-align: center;
  }

  .kit-diff-tree__status--added {
    color: var(--accent-green);
  }
  .kit-diff-tree__status--modified {
    color: var(--accent-blue);
  }
  .kit-diff-tree__status--deleted {
    color: var(--accent-red);
  }
  .kit-diff-tree__status--renamed,
  .kit-diff-tree__status--copied {
    color: var(--accent-amber);
  }

  .kit-diff-tree__viewed {
    display: inline-flex;
    align-items: center;
    color: var(--accent-green);
  }
</style>

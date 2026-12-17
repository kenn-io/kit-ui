<script lang="ts">
  import CheckIcon from "@lucide/svelte/icons/check";
  import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";
  import ChevronRightIcon from "@lucide/svelte/icons/chevron-right";
  import type { Snippet } from "svelte";
  import { overlayScrollbars } from "../utils/overlay-scrollbars.js";
  import DiffStats from "./DiffStats.svelte";
  import SearchInput from "./SearchInput.svelte";
  import SegmentedControl from "./SegmentedControl.svelte";
  import {
    DEFAULT_AUTO_COLLAPSE_DELETED_THRESHOLD,
    diffFileStatusLetter,
    groupDiffFiles,
    type DiffFileChangeFilter,
    type DiffFileEntry,
    type DiffViewerFile,
    type GroupedDiffFiles,
  } from "./diff-viewer.js";

  interface Props {
    files: readonly DiffViewerFile[];
    /** Precomputed grouped result; when omitted, `DiffFileTree` groups `files`
     * with `query`, `filter`, `separateDeleted`, and `autoCollapseDeletedThreshold`. */
    grouped?: GroupedDiffFiles<DiffViewerFile> | undefined;
    selectedPath?: string | null | undefined;
    onSelect?: ((path: string) => void) | undefined;
    /** Search filter text (bindable). */
    query?: string | undefined;
    /** Change-type filter (`"all"`, `"changed"`, `"deleted"`, bindable). */
    filter?: DiffFileChangeFilter | undefined;
    /** Map of file paths marked viewed. */
    viewedPaths?: Readonly<Record<string, boolean>> | undefined;
    /** Show the search box (`"auto"` shows when `files.length > 1`). */
    showSearch?: boolean | "auto" | undefined;
    /** Show the All / Changed / Deleted segmented control (`"auto"` shows when
     * both changed and deleted files exist). */
    showChangeFilter?: boolean | "auto" | undefined;
    /** Separate deleted files into their own directory groups after changed files. */
    separateDeleted?: boolean | undefined;
    /** Auto-collapse deleted directory groups with at least this many files
     * (default `5`; set `0` or `false` to disable). */
    autoCollapseDeletedThreshold?: number | false | undefined;
    rootLabel?: string | undefined;
    searchPlaceholder?: string | undefined;
    searchAriaLabel?: string | undefined;
    changeFilterAriaLabel?: string | undefined;
    emptyLabel?: string | undefined;
    viewedAriaLabel?: string | undefined;
    ariaLabel?: string | undefined;
    /** Bindable search input element for keyboard shortcuts (e.g. `/`). */
    searchInputEl?: HTMLInputElement | undefined;
    /** Custom content above the search input and file list (e.g. Overview & PR
     * entry or commit list). */
    top?: Snippet | undefined;
    /** Optional trailing content rendered inside each file row before stats. */
    fileTrailing?: Snippet<[DiffFileEntry<DiffViewerFile>]> | undefined;
    class?: string | undefined;
  }

  let {
    files,
    grouped: groupedProp = undefined,
    selectedPath = null,
    onSelect = undefined,
    query = $bindable(""),
    filter = $bindable<DiffFileChangeFilter>("all"),
    viewedPaths = undefined,
    showSearch = "auto",
    showChangeFilter = "auto",
    separateDeleted = true,
    autoCollapseDeletedThreshold = DEFAULT_AUTO_COLLAPSE_DELETED_THRESHOLD,
    rootLabel = "Repository root",
    searchPlaceholder = "Filter files",
    searchAriaLabel = "Filter files",
    changeFilterAriaLabel = "Filter files by change",
    emptyLabel = "No matching files",
    viewedAriaLabel = "Viewed",
    ariaLabel = "Changed files",
    searchInputEl = $bindable<HTMLInputElement | undefined>(undefined),
    top = undefined,
    fileTrailing = undefined,
    class: className = "",
  }: Props = $props();

  let collapsedGroups = $state<Record<string, boolean>>({});
  let searchCollapsedGroups = $state<Record<string, boolean>>({});
  let groupsEl = $state<HTMLDivElement>();
  let lastSearchQuery = "";
  let lastScrolledPath: string | null = null;

  $effect(() => {
    const trimmed = query.trim();
    if (trimmed !== lastSearchQuery) {
      lastSearchQuery = trimmed;
      searchCollapsedGroups = {};
    }
  });

  const resolvedGrouped = $derived.by(() => {
    if (groupedProp) return groupedProp;
    return groupDiffFiles(files, {
      query,
      filter,
      separateDeleted,
      autoCollapseDeletedThreshold,
      rootLabel,
    });
  });

  const searchVisible = $derived(showSearch === "auto" ? files.length > 1 : Boolean(showSearch));
  const changeFilterVisible = $derived(
    showChangeFilter === "auto"
      ? resolvedGrouped.counts.changed > 0 && resolvedGrouped.counts.deleted > 0
      : Boolean(showChangeFilter),
  );
  const headVisible = $derived(Boolean(top) || searchVisible || changeFilterVisible);

  const filterOptions = $derived([
    { value: "all", label: `All (${resolvedGrouped.counts.total})` },
    { value: "changed", label: `Changed (${resolvedGrouped.counts.changed})` },
    { value: "deleted", label: `Deleted (${resolvedGrouped.counts.deleted})` },
  ]);

  function isGroupCollapsed(
    groupKey: string,
    collapsedByDefault: boolean,
    containsSelected: boolean,
  ): boolean {
    if (query.trim()) {
      return searchCollapsedGroups[groupKey] ?? false;
    }
    const explicit = collapsedGroups[groupKey];
    if (explicit !== undefined) return explicit;
    if (collapsedByDefault && containsSelected) return false;
    return collapsedByDefault;
  }

  function toggleGroup(
    groupKey: string,
    collapsedByDefault: boolean,
    containsSelected: boolean,
  ): void {
    const current = isGroupCollapsed(groupKey, collapsedByDefault, containsSelected);
    if (query.trim()) {
      searchCollapsedGroups = { ...searchCollapsedGroups, [groupKey]: !current };
      return;
    }
    collapsedGroups = { ...collapsedGroups, [groupKey]: !current };
  }

  function revealSelectedRow(path: string, isSelected: boolean) {
    return (node: HTMLButtonElement) => {
      if (!isSelected) {
        if (lastScrolledPath === path) lastScrolledPath = null;
        return;
      }
      if (lastScrolledPath === path) return;
      lastScrolledPath = path;
      const container = groupsEl ?? node.closest<HTMLElement>(".kit-diff-tree__groups");
      if (container) {
        const row = node.getBoundingClientRect();
        const box = container.getBoundingClientRect();
        if (row.top < box.top) {
          container.scrollTop -= box.top - row.top;
        } else if (row.bottom > box.bottom) {
          container.scrollTop += row.bottom - box.bottom;
        }
      }
      return () => {
        if (lastScrolledPath === path) lastScrolledPath = null;
      };
    };
  }
</script>

<nav class={["kit-diff-tree", className]} aria-label={ariaLabel}>
  {#if headVisible}
    <div class="kit-diff-tree__head">
      {#if top}
        {@render top()}
      {/if}
      {#if searchVisible}
        <SearchInput
          bind:inputEl={searchInputEl}
          bind:value={query}
          size="sm"
          block
          placeholder={searchPlaceholder}
          ariaLabel={searchAriaLabel}
        />
      {/if}
      {#if changeFilterVisible}
        <div class="kit-diff-tree__filter-tabs">
          <SegmentedControl
            ariaLabel={changeFilterAriaLabel}
            value={filter}
            onchange={(value) => {
              filter = value as DiffFileChangeFilter;
            }}
            options={filterOptions}
            block
          />
        </div>
      {/if}
    </div>
  {/if}

  <div
    class="kit-diff-tree__groups"
    bind:this={groupsEl}
    {@attach overlayScrollbars({ axis: "y" })}
  >
    {#if resolvedGrouped.groups.length === 0}
      <p class="kit-diff-tree__empty">{emptyLabel}</p>
    {:else}
      {#each resolvedGrouped.groups as group (group.key)}
        {@const containsSelected =
          selectedPath !== null && group.files.some((entry) => entry.file.path === selectedPath)}
        {@const showGroupHeader =
          resolvedGrouped.groups.length > 1 || group.deleted || group.directory !== ""}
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
                collapsed && containsSelected && "kit-diff-tree__group-toggle--contains-active",
              ]}
              aria-expanded={!collapsed}
              onclick={() => toggleGroup(group.key, group.collapsedByDefault, containsSelected)}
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
                {@const isSelected = selectedPath === entry.file.path}
                {@const isViewed = Boolean(viewedPaths?.[entry.file.path])}
                {@const hasStats =
                  entry.file.additions !== undefined || entry.file.deletions !== undefined}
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
                    onclick={() => onSelect?.(entry.file.path)}
                    {@attach revealSelectedRow(entry.file.path, isSelected)}
                  >
                    <span class="kit-sr-only">
                      {entry.status}, {showGroupHeader ? `${entry.file.path}, ` : ""}
                    </span>
                    <span
                      class={["kit-diff-tree__status", `kit-diff-tree__status--${entry.status}`]}
                      aria-hidden="true"
                    >
                      {diffFileStatusLetter(entry.status)}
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
                    {#if fileTrailing}
                      {@render fileTrailing(entry)}
                    {/if}
                    {#if isViewed}
                      <span class="kit-diff-tree__viewed" role="img" aria-label={viewedAriaLabel}>
                        <CheckIcon size={13} aria-hidden="true" />
                      </span>
                    {/if}
                    {#if hasStats}
                      <span class="kit-diff-tree__stats">
                        <DiffStats
                          additions={entry.file.additions ?? 0}
                          deletions={entry.file.deletions ?? 0}
                          dimZeros
                        />
                      </span>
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

<style>
  .kit-diff-tree {
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-height: 0;
    overflow: hidden;
  }

  .kit-diff-tree__head {
    display: grid;
    gap: var(--space-2);
    padding: var(--space-3);
    border-bottom: var(--border-width) solid var(--border-muted);
    flex-shrink: 0;
  }

  .kit-diff-tree__filter-tabs :global(.kit-segmented) {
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

  .kit-diff-tree__group {
    display: grid;
    gap: 1px;
    min-width: 0;
  }

  .kit-diff-tree__group-toggle {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    width: 100%;
    padding: var(--space-1) var(--space-2);
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--text-muted);
    font: inherit;
    font-size: var(--font-size-xs);
    font-weight: var(--font-weight-medium, 500);
    text-align: left;
    cursor: pointer;
    min-width: 0;
  }

  .kit-diff-tree__group-toggle:hover {
    background: var(--bg-surface-hover);
    color: var(--text-primary);
  }

  .kit-diff-tree__group-toggle--contains-active {
    background: color-mix(in srgb, var(--accent-blue) 10%, var(--bg-inset));
    color: var(--text-primary);
  }

  .kit-diff-tree__group-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: var(--font-mono);
  }

  .kit-diff-tree__group-meta {
    margin-left: auto;
    flex-shrink: 0;
    font-variant-numeric: tabular-nums;
  }

  .kit-diff-tree__list {
    display: grid;
    gap: 1px;
    margin: 0;
    padding: 0;
    list-style: none;
    min-width: 0;
  }

  .kit-diff-tree__row {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    width: 100%;
    padding: var(--space-1) var(--space-2);
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--text-secondary);
    font: inherit;
    font-size: var(--font-size-xs);
    text-align: left;
    cursor: pointer;
    min-width: 0;
  }

  .kit-diff-tree__row:hover {
    background: var(--bg-surface-hover);
    color: var(--text-primary);
  }

  .kit-diff-tree__row--active {
    background: color-mix(in srgb, var(--accent-blue) 12%, var(--bg-inset));
    color: var(--text-primary);
    font-weight: var(--font-weight-medium, 500);
  }

  .kit-diff-tree__row--viewed {
    color: var(--text-muted);
  }

  .kit-diff-tree__status {
    flex-shrink: 0;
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

  .kit-diff-tree__name {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: var(--font-mono);
  }

  .kit-diff-tree__name--deleted {
    text-decoration: line-through;
  }

  .kit-diff-tree__viewed {
    display: inline-flex;
    align-items: center;
    flex-shrink: 0;
    color: var(--accent-green);
  }

  .kit-diff-tree__stats {
    flex-shrink: 0;
    font-size: var(--font-size-xs);
  }
</style>

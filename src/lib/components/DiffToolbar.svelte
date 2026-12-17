<script lang="ts">
  import type { Snippet } from "svelte";
  import type { DiffViewMode } from "../utils/diff.js";
  import type { DiffNarrowBreakpoint } from "./diff-viewer.js";
  import SegmentedControl from "./SegmentedControl.svelte";
  import SidebarToggle from "./SidebarToggle.svelte";
  import Toggle from "./Toggle.svelte";

  interface Props {
    /** Show the sidebar collapse/expand toggle button. */
    showSidebarToggle?: boolean | undefined;
    sidebarCollapsed?: boolean | undefined;
    sidebarToggleLabel?: string | undefined;
    onToggleSidebar?: (() => void) | undefined;
    /** Number of files marked viewed (for the progress counter). */
    viewedCount?: number | undefined;
    /** Total file count (for the progress counter). */
    totalCount?: number | undefined;
    /** Show the `{viewedCount} / {totalCount} viewed` progress indicator. */
    showViewedProgress?: boolean | undefined;
    /** Current Unified / Split layout preference. */
    viewMode?: DiffViewMode | undefined;
    /** Show the Unified / Split segmented control. */
    showLayoutToggle?: boolean | undefined;
    onViewModeChange?: ((mode: DiffViewMode) => void) | undefined;
    /** Viewport breakpoint at which the Unified/Split toggle hides and callers
     * fall back to Unified (`"compact"` = 640px, `"medium"` = 760px). */
    narrowLayoutBreakpoint?: DiffNarrowBreakpoint | undefined;
    /** Current word-wrap state (bindable). */
    wordWrap?: boolean | undefined;
    /** Show the Word Wrap toggle switch. */
    showWordWrap?: boolean | undefined;
    onWordWrapChange?: ((wrap: boolean) => void) | undefined;
    wordWrapLabel?: string | undefined;
    unifiedLabel?: string | undefined;
    splitLabel?: string | undefined;
    layoutAriaLabel?: string | undefined;
    viewedProgressLabel?: ((viewed: number, total: number) => string) | undefined;
    /** Left-side customizable metadata (chips, base SHA, diff stats, scope pickers). */
    meta?: Snippet | undefined;
    /** Right-side trailing actions after the built-in diff controls. */
    actions?: Snippet | undefined;
    class?: string | undefined;
  }

  let {
    showSidebarToggle = false,
    sidebarCollapsed = false,
    sidebarToggleLabel = "file tree",
    onToggleSidebar = undefined,
    viewedCount = 0,
    totalCount = 0,
    showViewedProgress = false,
    viewMode = $bindable<DiffViewMode>("unified"),
    showLayoutToggle = true,
    onViewModeChange = undefined,
    narrowLayoutBreakpoint = "compact",
    wordWrap = $bindable(false),
    showWordWrap = false,
    onWordWrapChange = undefined,
    wordWrapLabel = "Wrap",
    unifiedLabel = "Unified",
    splitLabel = "Split",
    layoutAriaLabel = "Diff layout",
    viewedProgressLabel = (viewed: number, total: number) => `${viewed} / ${total} viewed`,
    meta = undefined,
    actions = undefined,
    class: className = "",
  }: Props = $props();

  const layoutOptions = $derived([
    { value: "unified", label: unifiedLabel },
    { value: "split", label: splitLabel },
  ]);

  function handleLayoutChange(next: string): void {
    const mode = next as DiffViewMode;
    viewMode = mode;
    onViewModeChange?.(mode);
  }

  function handleWordWrapChange(checked: boolean): void {
    wordWrap = checked;
    onWordWrapChange?.(checked);
  }
</script>

<div
  class={[
    "kit-diff-toolbar",
    narrowLayoutBreakpoint === "medium"
      ? "kit-diff-toolbar--hide-layout-medium"
      : "kit-diff-toolbar--hide-layout-compact",
    className,
  ]}
>
  <div class="kit-diff-toolbar__meta">
    {#if showSidebarToggle && onToggleSidebar}
      <SidebarToggle
        state={sidebarCollapsed ? "collapsed" : "expanded"}
        label={sidebarToggleLabel}
        onclick={onToggleSidebar}
      />
    {/if}
    {#if meta}
      {@render meta()}
    {/if}
  </div>

  <div class="kit-diff-toolbar__controls">
    {#if showViewedProgress && totalCount > 0}
      <span class="kit-diff-toolbar__progress" data-kit-diff-progress>
        {viewedProgressLabel(viewedCount, totalCount)}
      </span>
    {/if}
    {#if showLayoutToggle}
      <div class="kit-diff-toolbar__layout-toggle">
        <SegmentedControl
          ariaLabel={layoutAriaLabel}
          value={viewMode}
          onchange={handleLayoutChange}
          options={layoutOptions}
        />
      </div>
    {/if}
    {#if showWordWrap}
      <Toggle checked={wordWrap} label={wordWrapLabel} onchange={handleWordWrapChange} />
    {/if}
    {#if actions}
      {@render actions()}
    {/if}
  </div>
</div>

<style>
  .kit-diff-toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2) var(--space-4);
    padding: var(--space-2) var(--space-4);
    border-bottom: var(--border-width) solid var(--diff-border, var(--border-default));
    background: var(--diff-toolbar-bg, var(--bg-inset));
    font-size: var(--font-size-xs);
    font-variant-numeric: tabular-nums;
    flex-shrink: 0;
  }

  .kit-diff-toolbar__meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2) var(--space-3);
    min-width: 0;
  }

  .kit-diff-toolbar__controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
    margin-left: auto;
  }

  .kit-diff-toolbar__progress {
    color: var(--text-muted);
    font-size: var(--font-size-xs);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .kit-diff-toolbar__layout-toggle :global(.kit-segmented) {
    border: var(--border-width) solid var(--border-default);
    background: var(--bg-surface);
  }

  @media (max-width: 640px) {
    .kit-diff-toolbar--hide-layout-compact .kit-diff-toolbar__layout-toggle {
      display: none;
    }
  }

  @media (max-width: 760px) {
    .kit-diff-toolbar--hide-layout-medium .kit-diff-toolbar__layout-toggle {
      display: none;
    }
  }
</style>

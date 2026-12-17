<script lang="ts">
  import ArrowDownIcon from "@lucide/svelte/icons/arrow-down";
  import ArrowUpIcon from "@lucide/svelte/icons/arrow-up";
  import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";
  import ChevronRightIcon from "@lucide/svelte/icons/chevron-right";
  import type { Snippet } from "svelte";
  import Button from "./Button.svelte";
  import Checkbox from "./Checkbox.svelte";
  import Chip from "./Chip.svelte";
  import CopyButton from "./CopyButton.svelte";
  import DiffStats from "./DiffStats.svelte";
  import IconButton from "./IconButton.svelte";
  import SegmentedControl from "./SegmentedControl.svelte";
  import {
    formatDiffFileDisplayPath,
    normalizeDiffFileStatus,
    type DiffFileViewerMode,
    type DiffViewerFile,
  } from "./diff-viewer.js";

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

  const {
    file,
    collapsible = false,
    collapsed = false,
    onToggleCollapse = undefined,
    showCopyPath = true,
    showStats = true,
    showStatusBadge = true,
    view = "diff",
    canToggleView = false,
    onViewChange = undefined,
    renderedLabel = "Rendered",
    diffLabel = "Diff",
    stepCount = 0,
    activeStepIndex = null,
    stepSingular = "change",
    stepPlural = "changes",
    stepGroupAriaLabel = undefined,
    showStepper = undefined,
    onStepPrev = undefined,
    onStepNext = undefined,
    previousStepLabel = "Previous",
    nextStepLabel = "Next",
    showViewed = false,
    viewed = false,
    viewedLabel = "Viewed",
    onViewedChange = undefined,
    fileIndex = -1,
    fileCount = 0,
    showFileNav = undefined,
    prevFileDisabled = false,
    nextFileDisabled = false,
    onPrevFile = undefined,
    onNextFile = undefined,
    prevFileTitle = "Previous file",
    nextFileTitle = "Next file",
    identityExtra = undefined,
    controlsExtra = undefined,
    class: className = "",
  }: Props = $props();

  const status = $derived(normalizeDiffFileStatus(file.status));
  const displayPath = $derived(formatDiffFileDisplayPath(file));
  const hasStats = $derived(
    showStats && (file.additions !== undefined || file.deletions !== undefined),
  );
  const resolvedStepIndex = $derived(
    activeStepIndex !== null && activeStepIndex >= 0 ? activeStepIndex : null,
  );
  const stepperVisible = $derived(
    showStepper ?? (stepCount > 0 && Boolean(onStepPrev || onStepNext)),
  );
  const fileNavVisible = $derived(
    showFileNav ?? (fileCount > 1 && Boolean(onPrevFile || onNextFile)),
  );
  const viewOptions = $derived([
    { value: "rendered", label: renderedLabel },
    { value: "diff", label: diffLabel },
  ]);
  const resolvedStepGroupAria = $derived(
    stepGroupAriaLabel ??
      `${stepPlural[0]?.toUpperCase() ?? ""}${stepPlural.slice(1)} in ${file.path}`,
  );
</script>

<div class={["kit-diff-file-header", className]} data-kit-diff-file-header={file.path}>
  <div class="kit-diff-file-header__identity">
    {#if collapsible && onToggleCollapse}
      <button
        type="button"
        class="kit-diff-file-header__collapse kit-control-states"
        onclick={onToggleCollapse}
        aria-label={collapsed ? "Expand file" : "Collapse file"}
        aria-expanded={!collapsed}
        title={collapsed ? "Expand file" : "Collapse file"}
      >
        {#if collapsed}
          <ChevronRightIcon size={14} aria-hidden="true" />
        {:else}
          <ChevronDownIcon size={14} aria-hidden="true" />
        {/if}
      </button>
    {/if}
    <code
      class={[
        "kit-diff-file-header__path",
        status === "deleted" && "kit-diff-file-header__path--deleted",
      ]}
      title={displayPath}
    >
      {displayPath}
    </code>
    {#if showCopyPath}
      <CopyButton
        text={file.path}
        ariaLabel={`Copy file path ${file.path}`}
        copiedAriaLabel={`Copied file path ${file.path}`}
        title="Copy file path"
        copiedTitle="Copied"
      />
    {/if}
    {#if showStatusBadge && file.statusLabel}
      <Chip size="xs" tone={file.statusTone ?? "neutral"} uppercase={false}>
        {file.statusLabel}
      </Chip>
    {/if}
    {#if hasStats}
      <DiffStats additions={file.additions ?? 0} deletions={file.deletions ?? 0} dimZeros />
    {/if}
    {#if identityExtra}
      {@render identityExtra()}
    {/if}
  </div>

  <div class="kit-diff-file-header__controls">
    {#if stepperVisible}
      <div class="kit-diff-file-header__stepper" role="group" aria-label={resolvedStepGroupAria}>
        <span class="kit-diff-file-header__count" aria-live="polite" aria-atomic="true">
          {#if resolvedStepIndex !== null}
            {resolvedStepIndex + 1} / {stepCount}
          {:else}
            {stepCount === 1 ? `1 ${stepSingular}` : `${stepCount} ${stepPlural}`}
          {/if}
        </span>
        {#if onStepPrev}
          <Button
            size="sm"
            ariaLabel={`${previousStepLabel} ${stepSingular} in ${file.path}`}
            onclick={onStepPrev}
          >
            {previousStepLabel}
          </Button>
        {/if}
        {#if onStepNext}
          <Button
            size="sm"
            ariaLabel={`${nextStepLabel} ${stepSingular} in ${file.path}`}
            onclick={onStepNext}
          >
            {nextStepLabel}
          </Button>
        {/if}
      </div>
    {/if}

    {#if controlsExtra}
      {@render controlsExtra()}
    {/if}

    {#if canToggleView && onViewChange}
      <div class="kit-diff-file-header__view-toggle">
        <SegmentedControl
          ariaLabel={`View ${file.path}`}
          value={view}
          onchange={(next) => onViewChange(next as DiffFileViewerMode)}
          options={viewOptions}
        />
      </div>
    {/if}

    {#if showViewed}
      <Checkbox
        checked={viewed}
        label={viewedLabel}
        ariaLabel={`${viewedLabel} ${file.path}`}
        onchange={(checked) => onViewedChange?.(checked)}
      />
    {/if}

    {#if fileNavVisible}
      <div class="kit-diff-file-header__file-nav" role="group" aria-label="File navigation">
        {#if fileCount > 0}
          <span class="kit-diff-file-header__count">
            {fileIndex >= 0 ? `${fileIndex + 1} / ${fileCount}` : `${fileCount}`}
          </span>
        {/if}
        {#if onPrevFile}
          <IconButton
            size="sm"
            ariaLabel="Previous file"
            title={prevFileTitle}
            disabled={prevFileDisabled}
            onclick={onPrevFile}
          >
            <ArrowUpIcon size={14} aria-hidden="true" />
          </IconButton>
        {/if}
        {#if onNextFile}
          <IconButton
            size="sm"
            ariaLabel="Next file"
            title={nextFileTitle}
            disabled={nextFileDisabled}
            onclick={onNextFile}
          >
            <ArrowDownIcon size={14} aria-hidden="true" />
          </IconButton>
        {/if}
      </div>
    {/if}
  </div>
</div>

<style>
  .kit-diff-file-header {
    position: sticky;
    top: 0;
    z-index: 3;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2) var(--space-3);
    padding: var(--space-2) var(--space-4);
    border-bottom: var(--border-width) solid var(--diff-border, var(--border-default));
    background: var(--diff-header-bg, var(--bg-inset));
  }

  .kit-diff-file-header__identity {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    min-width: 0;
  }

  .kit-diff-file-header__collapse {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--text-muted);
    cursor: pointer;
    flex-shrink: 0;
  }

  .kit-diff-file-header__collapse:hover {
    background: var(--bg-surface-hover);
    color: var(--text-primary);
  }

  .kit-diff-file-header__path {
    color: var(--diff-text, var(--text-primary));
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    font-weight: var(--font-weight-semibold, 600);
    overflow-wrap: anywhere;
    background: none;
    border: 0;
    padding: 0;
  }

  .kit-diff-file-header__path--deleted {
    text-decoration: line-through;
    color: var(--text-secondary);
  }

  .kit-diff-file-header__controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2) var(--space-3);
    margin-left: auto;
  }

  .kit-diff-file-header__stepper,
  .kit-diff-file-header__file-nav {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
  }

  .kit-diff-file-header__count {
    color: var(--text-muted);
    font-size: var(--font-size-xs);
    font-variant-numeric: tabular-nums;
    margin-right: var(--space-1);
    white-space: nowrap;
  }

  .kit-diff-file-header__view-toggle :global(.kit-segmented) {
    border: var(--border-width) solid var(--border-default);
    background: var(--bg-surface);
  }
</style>

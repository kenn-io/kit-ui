<script module lang="ts">
  export type * from "./pierre-diff-viewer.js";
</script>

<script lang="ts">
  import type { ComponentProps } from "svelte";
  import type { DiffViewMode } from "../utils/diff.js";
  import DiffViewer from "./DiffViewer.svelte";
  import PierreFileDiff from "./PierreFileDiff.svelte";
  import type { DiffFileChangeFilter, DiffFileViewerMode, DiffViewerFile } from "./diff-viewer.js";
  import type { PierreDiffViewerOptions } from "./pierre-diff-viewer.js";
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
    emptyDiffLabel = "No textual diff",
    onStepHunk = undefined,
    sourceDiff: customSourceDiff = undefined,
    pierreProps = undefined,
    ...rest
  }: Props = $props();

  let pierreRef = $state<PierreFileDiffHandle>();

  function handleStepHunk(file: DiffViewerFile, hunkIndex: number): void {
    pierreRef?.scrollToHunk(hunkIndex, "smooth");
    onStepHunk?.(file, hunkIndex);
  }
</script>

<DiffViewer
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
    {#key ctx.file.path}
      {#if customSourceDiff}
        {@render customSourceDiff(ctx)}
      {:else}
        <PierreFileDiff
          bind:this={pierreRef}
          contextPrefetchIdentity={ctx.file.path}
          {...typeof pierreProps === "function" ? pierreProps(ctx.file) : pierreProps}
          file={ctx.file}
          viewMode={ctx.viewMode}
          wordWrap={ctx.wordWrap}
          emptyLabel={emptyDiffLabel}
        />
      {/if}
    {/key}
  {/snippet}
</DiffViewer>

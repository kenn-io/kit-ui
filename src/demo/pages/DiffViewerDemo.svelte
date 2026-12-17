<script lang="ts">
  import FileTextIcon from "@lucide/svelte/icons/file-text";
  import type { SelectedLineRange } from "@pierre/diffs";
  import {
    Button,
    Chip,
    DiffStats,
    type DiffFileSlotContext,
    type DiffViewerFile,
    type DiffViewerHandle,
  } from "../../lib/index.js";
  import { PierreDiffViewer } from "../../lib/pierre-diff.js";
  import DemoSection from "../DemoSection.svelte";

  const beforeReleaseMd = `# Release 2.5

The runner executes **pre-release checks** sequentially on the default queue.

## Upgrade notes

- Update the CLI binary to \`2.5.0\`
- Keep the legacy config path at \`./config.toml\`
`;

  const afterReleaseMd = `# Release 2.6

The runner executes **pre-release checks** in parallel across worker pools.

## Upgrade notes

- Update the CLI binary to \`2.6.0\`
- Move config to \`./kit.toml\`
- Enable structured logs for faster triage

> [!TIP]
> Run \`kit verify\` before promoting the release.
`;

  const releaseMdPatch = [
    "diff --git a/docs/release-notes.md b/docs/release-notes.md",
    "--- a/docs/release-notes.md",
    "+++ b/docs/release-notes.md",
    "@@ -1,8 +1,12 @@",
    "-# Release 2.5",
    "+# Release 2.6",
    " ",
    "-The runner executes **pre-release checks** sequentially on the default queue.",
    "+The runner executes **pre-release checks** in parallel across worker pools.",
    " ",
    " ## Upgrade notes",
    " ",
    "-- Update the CLI binary to `2.5.0`",
    "-- Keep the legacy config path at `./config.toml`",
    "+- Update the CLI binary to `2.6.0`",
    "+- Move config to `./kit.toml`",
    "+- Enable structured logs for faster triage",
    "+",
    "+> [!TIP]",
    "+> Run `kit verify` before promoting the release.",
    "",
  ].join("\n");

  const schedulerPatch = `diff --git a/src/scheduler.ts b/src/scheduler.ts
--- a/src/scheduler.ts
+++ b/src/scheduler.ts
@@ -7,7 +7,9 @@ export interface Task {
 export function runQueue(tasks: Task[]): number {
   let completed = 0;
   for (const task of tasks) {
-    task.run();
+    if (task.enabled) {
+      task.run();
+    }
     completed += 1;
   }
   return completed;
@@ -20,3 +22,3 @@ export function resetQueue(): void {
 export function queueStatus(count: number): string {
-  return \`\${count} pending\`;
+  return count === 0 ? "idle" : \`\${count} pending\`;
 }
`;

  const schedulerOldFull = [
    "export interface Task {",
    "  id: string;",
    "  enabled: boolean;",
    "  run(): void;",
    "}",
    "",
    "export function runQueue(tasks: Task[]): number {",
    "  let completed = 0;",
    "  for (const task of tasks) {",
    "    task.run();",
    "    completed += 1;",
    "  }",
    "  return completed;",
    "}",
    "",
    "export function resetQueue(): void {",
    "  // clear pending timers",
    "  // notify listeners",
    "}",
    "",
    "export function queueStatus(count: number): string {",
    "  return `${count} pending`;",
    "}",
    "",
  ].join("\n");

  const schedulerNewFull = [
    "export interface Task {",
    "  id: string;",
    "  enabled: boolean;",
    "  run(): void;",
    "}",
    "",
    "export function runQueue(tasks: Task[]): number {",
    "  let completed = 0;",
    "  for (const task of tasks) {",
    "    if (task.enabled) {",
    "      task.run();",
    "    }",
    "    completed += 1;",
    "  }",
    "  return completed;",
    "}",
    "",
    "export function resetQueue(): void {",
    "  // clear pending timers",
    "  // notify listeners",
    "}",
    "",
    "export function queueStatus(count: number): string {",
    '  return count === 0 ? "idle" : `${count} pending`;',
    "}",
    "",
  ].join("\n");

  const workerPatch = `diff --git a/src/worker.ts b/src/worker.ts
new file mode 100644
--- /dev/null
+++ b/src/worker.ts
@@ -0,0 +1,5 @@
+export interface WorkerPool {
+  size: number;
+  drain(): Promise<void>;
+}
+
`;

  function deletedFragment(index: number): DiffViewerFile {
    const path = `changelog.d/00${index}-note.md`;
    return {
      path,
      old_path: path,
      status: "deleted",
      statusLabel: "Deleted",
      statusTone: "danger",
      additions: 0,
      deletions: 2,
      patch: `diff --git a/${path} b/${path}\n--- a/${path}\n+++ /dev/null\n@@ -1,2 +0,0 @@\n-- Folded changelog fragment ${index}\n`,
    };
  }

  const demoFiles: DiffViewerFile[] = [
    {
      path: "docs/release-notes.md",
      old_path: "docs/release-notes.md",
      status: "modified",
      statusLabel: "Modified",
      statusTone: "info",
      additions: 7,
      deletions: 4,
      patch: releaseMdPatch,
      markdownSource: { before: beforeReleaseMd, after: afterReleaseMd },
      defaultView: "rendered",
    },
    {
      path: "src/scheduler.ts",
      old_path: "src/scheduler.ts",
      status: "modified",
      statusLabel: "Modified",
      statusTone: "info",
      additions: 4,
      deletions: 2,
      patch: schedulerPatch,
    },
    {
      path: "src/worker.ts",
      old_path: "src/worker.ts",
      status: "added",
      statusLabel: "Added",
      statusTone: "success",
      additions: 5,
      deletions: 0,
      patch: workerPatch,
    },
    deletedFragment(1),
    deletedFragment(2),
    deletedFragment(3),
    deletedFragment(4),
    deletedFragment(5),
  ];

  let viewerRef = $state<DiffViewerHandle>();
  let showOverview = $state(false);
  let selectedPath = $state<string | null | undefined>(undefined);
  let selectedRanges = $state<Record<string, SelectedLineRange | null>>({});

  const totalAdditions = $derived(demoFiles.reduce((sum, f) => sum + (f.additions ?? 0), 0));
  const totalDeletions = $derived(demoFiles.reduce((sum, f) => sum + (f.deletions ?? 0), 0));

  function loadFileContext(file: DiffViewerFile) {
    if (file.path !== "src/scheduler.ts") return undefined;
    return async () => ({ oldText: schedulerOldFull, newText: schedulerNewFull });
  }

  function stepFrontmatter(file: DiffViewerFile, index: number): void {
    if (file.path !== "docs/release-notes.md" || index !== 0) return;
    document
      .getElementById("demo-frontmatter-row")
      ?.scrollIntoView({ block: "center", behavior: "smooth" });
  }
</script>

<DemoSection
  title="DiffViewer & PierreDiffViewer"
  description="Multi-file diff viewer shell combining DiffToolbar, CollapsibleSidebar, DiffFileTree, DiffFileHeader, MarkdownDiff, and optional PierreFileDiff (via @kenn-io/kit-ui/pierre-diff)."
  code={`import { PierreDiffViewer } from "@kenn-io/kit-ui/pierre-diff";

<PierreDiffViewer
  {files}
  {loadFileContext}
  showViewedControls
  enableLineSelection
/>`}
>
  <div class="demo-frame" data-testid="diff-viewer-demo">
    <PierreDiffViewer
      bind:this={viewerRef}
      files={demoFiles}
      bind:selectedPath
      showCustomPane={showOverview}
      onSelectFile={() => {
        showOverview = false;
      }}
      leadingChangeCount={(file) => (file.path === "docs/release-notes.md" ? 1 : 0)}
      onStepLeadingChange={stepFrontmatter}
      {loadFileContext}
      enableLineSelection={(file) => file.path === "src/scheduler.ts"}
      selectedRange={(file) => selectedRanges[file.path] ?? null}
      onLineSelected={(file, range) => {
        selectedRanges = { ...selectedRanges, [file.path]: range };
      }}
    >
      {#snippet toolbarMeta()}
        <Chip size="sm" uppercase={false} tone="info">Ready</Chip>
        <span class="demo-meta-text">{demoFiles.length} files</span>
        <DiffStats additions={totalAdditions} deletions={totalDeletions} dimZeros />
      {/snippet}

      {#snippet sidebarTop()}
        <button
          type="button"
          class={["demo-overview-btn", "kit-control-states", showOverview && "active"]}
          aria-current={showOverview ? "page" : undefined}
          onclick={() => {
            showOverview = true;
          }}
        >
          <FileTextIcon size={14} aria-hidden="true" />
          <span>Overview &amp; PR</span>
        </button>
      {/snippet}

      {#snippet customPane()}
        <div class="demo-overview-pane" data-testid="diff-viewer-overview">
          <h3>Release 2.6 summary</h3>
          <p>
            Updates the release notes, enables task filtering in the scheduler, and folds 5
            changelog fragments.
          </p>
          <div>
            <Button
              size="sm"
              tone="info"
              surface="soft"
              onclick={() => {
                showOverview = false;
                viewerRef?.selectFile("docs/release-notes.md");
              }}
            >
              Review files ({demoFiles.length})
            </Button>
          </div>
        </div>
      {/snippet}

      {#snippet beforeFileContent(ctx: DiffFileSlotContext)}
        {#if ctx.file.path === "docs/release-notes.md" && ctx.view === "rendered"}
          <div class="demo-frontmatter" role="region" aria-label="Frontmatter changes">
            <span class="demo-frontmatter__label">Frontmatter</span>
            <pre
              id="demo-frontmatter-row"
              class={[
                "demo-frontmatter__line",
                ctx.activeChangeIndex === 0 && "demo-frontmatter__line--active",
              ]}
              data-kit-diff-frontmatter-active={ctx.activeChangeIndex === 0
                ? "true"
                : undefined}>version: <del class="demo-fm-del">2.5.0</del><ins class="demo-fm-ins"
                >2.6.0</ins
              ></pre>
          </div>
        {/if}
      {/snippet}
    </PierreDiffViewer>
  </div>
</DemoSection>

<style>
  .demo-frame {
    display: flex;
    flex-direction: column;
    height: 620px;
    border: var(--border-width) solid var(--border-default);
    border-radius: var(--radius-md);
    overflow: hidden;
  }

  .demo-meta-text {
    color: var(--text-secondary);
    white-space: nowrap;
  }

  .demo-overview-btn {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    width: 100%;
    padding: var(--space-2) var(--space-3);
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--text-secondary);
    font: inherit;
    font-size: var(--font-size-xs);
    font-weight: var(--font-weight-medium, 500);
    text-align: left;
    cursor: pointer;
  }

  .demo-overview-btn:hover {
    background: var(--bg-surface-hover);
    color: var(--text-primary);
  }

  .demo-overview-btn.active {
    background: var(--bg-inset);
    color: var(--text-primary);
    font-weight: var(--font-weight-semibold, 600);
  }

  .demo-overview-pane {
    display: grid;
    gap: var(--space-4);
    max-width: 48rem;
    padding: var(--space-6);
  }

  .demo-overview-pane h3,
  .demo-overview-pane p {
    margin: 0;
  }

  .demo-overview-pane h3 {
    font-size: var(--font-size-lg);
    color: var(--text-primary);
  }

  .demo-overview-pane p {
    font-size: var(--font-size-sm);
    color: var(--text-secondary);
    line-height: 1.55;
  }

  .demo-frontmatter {
    display: grid;
    gap: var(--space-2);
    padding: var(--space-3) var(--space-6);
    border-bottom: var(--border-width) solid var(--border-default);
    background: var(--bg-inset);
  }

  .demo-frontmatter__label {
    color: var(--text-muted);
    font-size: var(--font-size-xs);
    font-weight: var(--font-weight-semibold, 600);
  }

  .demo-frontmatter__line {
    margin: 0;
    padding: var(--space-1) var(--space-2);
    border-radius: var(--radius-sm);
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    line-height: 1.5;
  }

  .demo-frontmatter__line--active {
    outline: 2px solid var(--accent-blue);
    outline-offset: 1px;
  }

  .demo-fm-ins {
    padding: 0 0.15em;
    border-radius: 2px;
    background: color-mix(in srgb, var(--accent-green) 22%, transparent);
    color: var(--text-primary);
    text-decoration: none;
  }

  .demo-fm-del {
    padding: 0 0.15em;
    border-radius: 2px;
    background: color-mix(in srgb, var(--accent-red) 20%, transparent);
    color: var(--text-secondary);
    text-decoration: line-through;
  }
</style>

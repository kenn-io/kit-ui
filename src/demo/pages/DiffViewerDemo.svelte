<script lang="ts">
  import FileTextIcon from "@lucide/svelte/icons/file-text";
  import {
    Button,
    Chip,
    DiffStats,
    type DiffFileSlotContext,
    type DiffViewerFile,
  } from "../../lib/index.js";
  import { PierreDiffViewer } from "../../lib/pierre-diff.js";
  import DemoSection from "../DemoSection.svelte";

  const releaseMdPatch = `diff --git a/docs/release-notes.md b/docs/release-notes.md
--- a/docs/release-notes.md
+++ b/docs/release-notes.md
@@ -1,3 +1,6 @@
-# Release 2.5
+# Release 2.6
${" "}
-Runs **pre-release checks** sequentially.
+Runs **pre-release checks** across worker pools.
+
+> [!TIP]
+> Run \`kit verify\` before release.
`;

  const schedulerOldFull = `export interface Task { id: string; enabled: boolean; run(): void; }
export function runQueue(tasks: Task[]): number {
  let done = 0;
  for (const t of tasks) {
    t.run();
    done += 1;
  }
  return done;
}
export function queueStatus(n: number): string {
  return \`\${n} pending\`;
}
`;
  const schedulerNewFull = schedulerOldFull
    .replace("    t.run();", "    if (t.enabled) t.run();")
    .replace("return `${n} pending`;", 'return n === 0 ? "idle" : `${n} pending`;');
  const schedulerPatch = `diff --git a/src/scheduler.ts b/src/scheduler.ts
--- a/src/scheduler.ts
+++ b/src/scheduler.ts
@@ -4,3 +4,3 @@ export function runQueue(tasks: Task[]): number {
   for (const t of tasks) {
-    t.run();
+    if (t.enabled) t.run();
     done += 1;
@@ -10,3 +10,3 @@ export function runQueue(tasks: Task[]): number {
 export function queueStatus(n: number): string {
-  return \`\${n} pending\`;
+  return n === 0 ? "idle" : \`\${n} pending\`;
 }
`;

  const demoFiles: DiffViewerFile[] = [
    {
      path: "docs/release-notes.md",
      status: "modified",
      statusLabel: "Modified",
      statusTone: "info",
      additions: 5,
      deletions: 2,
      patch: releaseMdPatch,
      markdownSource: {
        before: "# Release 2.5\n\nRuns **pre-release checks** sequentially.\n",
        after:
          "# Release 2.6\n\nRuns **pre-release checks** across worker pools.\n\n> [!TIP]\n> Run `kit verify` before release.\n",
      },
      defaultView: "rendered",
    },
    {
      path: "src/scheduler.ts",
      status: "modified",
      statusLabel: "Modified",
      statusTone: "info",
      additions: 2,
      deletions: 2,
      patch: schedulerPatch,
    },
    {
      path: "src/worker.ts",
      status: "added",
      statusLabel: "Added",
      statusTone: "success",
      additions: 3,
      deletions: 0,
      patch:
        "diff --git a/src/worker.ts b/src/worker.ts\nnew file mode 100644\n--- /dev/null\n+++ b/src/worker.ts\n@@ -0,0 +1,3 @@\n+export interface WorkerPool {\n+  size: number;\n+}\n",
    },
    ...Array.from({ length: 5 }, (_, i): DiffViewerFile => {
      const path = `changelog.d/00${i + 1}-note.md`;
      return {
        path,
        status: "deleted",
        statusLabel: "Deleted",
        statusTone: "danger",
        additions: 0,
        deletions: 1,
        patch: `diff --git a/${path} b/${path}\n--- a/${path}\n+++ /dev/null\n@@ -1,1 +0,0 @@\n-- Fragment ${i + 1}\n`,
      };
    }),
  ];

  let showOverview = $state(false);
  let selectedPath = $state<string | null | undefined>(undefined);

  const totalAdditions = demoFiles.reduce((sum, f) => sum + (f.additions ?? 0), 0);
  const totalDeletions = demoFiles.reduce((sum, f) => sum + (f.deletions ?? 0), 0);
</script>

<DemoSection
  title="DiffViewer & PierreDiffViewer"
  description="Multi-file diff viewer shell combining CollapsibleSidebar, MarkdownDiff, and optional PierreFileDiff (via @kenn-io/kit-ui/pierre-diff)."
  code={`import { PierreDiffViewer } from "@kenn-io/kit-ui/pierre-diff";\n\n<PierreDiffViewer {files} pierreProps={(file) => ({ loadFileContext: loaderFor(file) })} />`}
>
  <div class="demo-frame" data-testid="diff-viewer-demo">
    <PierreDiffViewer
      files={demoFiles}
      bind:selectedPath
      showCustomPane={showOverview}
      onSelectFile={() => (showOverview = false)}
      leadingChangeCount={(file) => (file.path === "docs/release-notes.md" ? 1 : 0)}
      onStepLeadingChange={() =>
        document.getElementById("demo-frontmatter-row")?.scrollIntoView({ block: "center" })}
      pierreProps={(file) =>
        file.path === "src/scheduler.ts"
          ? {
              loadFileContext: async () => ({
                oldText: schedulerOldFull,
                newText: schedulerNewFull,
              }),
              enableLineSelection: true,
            }
          : undefined}
    >
      {#snippet toolbarMeta()}
        <Chip size="sm" uppercase={false} tone="info">Ready</Chip>
        <span class="demo-meta-text">{demoFiles.length} files</span>
        <DiffStats additions={totalAdditions} deletions={totalDeletions} dimZeros />
      {/snippet}

      {#snippet sidebarTop()}
        <Button
          size="sm"
          tone={showOverview ? "info" : "neutral"}
          surface={showOverview ? "soft" : "outline"}
          ariaCurrent={showOverview ? "page" : undefined}
          onclick={() => (showOverview = true)}
        >
          <FileTextIcon size={14} aria-hidden="true" />
          Overview &amp; PR
        </Button>
      {/snippet}

      {#snippet customPane()}
        <div class="demo-overview-pane" data-testid="diff-viewer-overview">
          <h3>Release 2.6 summary</h3>
          <p>Updates release notes, filters tasks in the scheduler, and folds 5 changelog notes.</p>
          <Button
            size="sm"
            tone="info"
            surface="soft"
            onclick={() => {
              showOverview = false;
              selectedPath = "docs/release-notes.md";
            }}
          >
            Review files ({demoFiles.length})
          </Button>
        </div>
      {/snippet}

      {#snippet beforeFileContent(ctx: DiffFileSlotContext)}
        {#if ctx.file.path === "docs/release-notes.md" && ctx.view === "rendered"}
          <div class="demo-frontmatter" role="region" aria-label="Frontmatter changes">
            <span class="demo-frontmatter__label">Frontmatter</span>
            <pre
              id="demo-frontmatter-row"
              class={["demo-fm-line", ctx.activeChangeIndex === 0 && "demo-fm-line--active"]}
              data-kit-diff-frontmatter-active={ctx.activeChangeIndex === 0
                ? "true"
                : undefined}>version: <del>2.5.0</del><ins>2.6.0</ins></pre>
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

  .demo-overview-pane,
  .demo-frontmatter {
    display: grid;
  }

  .demo-overview-pane {
    justify-items: start;
    gap: var(--space-4);
    max-width: 48rem;
    padding: var(--space-6);
  }

  .demo-overview-pane :is(h3, p),
  .demo-fm-line {
    margin: 0;
  }

  .demo-frontmatter {
    gap: var(--space-2);
    padding: var(--space-3) var(--space-6);
    border-bottom: var(--border-width) solid var(--border-default);
    background: var(--bg-inset);
    font-size: var(--font-size-xs);
  }

  .demo-frontmatter__label {
    color: var(--text-muted);
    font-weight: var(--font-weight-semibold, 600);
  }

  .demo-fm-line {
    padding: var(--space-1) var(--space-2);
    border-radius: var(--radius-sm);
    font-family: var(--font-mono);
  }

  .demo-fm-line--active {
    outline: 2px solid var(--accent-blue);
    outline-offset: 1px;
  }

  .demo-frontmatter ins {
    background: color-mix(in srgb, var(--accent-green) 22%, transparent);
    text-decoration: none;
  }

  .demo-frontmatter del {
    background: color-mix(in srgb, var(--accent-red) 20%, transparent);
    color: var(--text-secondary);
  }
</style>

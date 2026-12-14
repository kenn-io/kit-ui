<script lang="ts">
  import type { SelectedLineRange } from "@pierre/diffs";
  import { Button, Card, Chip, SegmentedControl, Toggle } from "../../lib/index.js";
  import {
    PierreFileDiff,
    type DiffFileInput,
    type DiffViewMode,
    type PierreFileDiffHandle,
  } from "../../lib/pierre-diff.js";
  import DemoSection from "../DemoSection.svelte";

  let viewMode = $state<DiffViewMode>("unified");
  let wordWrap = $state(false);
  let enableLineSelection = $state(true);
  let selectedRange = $state<SelectedLineRange | null>(null);
  let diffRef = $state<PierreFileDiffHandle>();

  const sampleFile: DiffFileInput = {
    path: "src/scheduler.ts",
    old_path: "src/scheduler.ts",
    status: "modified",
    patch: `diff --git a/src/scheduler.ts b/src/scheduler.ts
--- a/src/scheduler.ts
+++ b/src/scheduler.ts
@@ -7,8 +7,10 @@ export interface Task {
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
 }
@@ -22,3 +24,3 @@ export function resetQueue(): void {
 export function queueStatus(count: number): string {
-  return \`\${count} pending\`;
+  return count === 0 ? "idle" : \`\${count} pending\`;
 }
`,
  };

  const fullOldText = [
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
    "  // reset internal counters",
    "  // clear pending timers",
    "  // notify listeners",
    "}",
    "",
    "export function queueStatus(count: number): string {",
    "  return `${count} pending`;",
    "}",
    "",
  ].join("\n");

  const fullNewText = [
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
    "  // reset internal counters",
    "  // clear pending timers",
    "  // notify listeners",
    "}",
    "",
    "export function queueStatus(count: number): string {",
    '  return count === 0 ? "idle" : `${count} pending`;',
    "}",
    "",
  ].join("\n");

  async function loadFileContext(): Promise<{ oldText: string; newText: string }> {
    return { oldText: fullOldText, newText: fullNewText };
  }
</script>

<DemoSection
  title="PierreFileDiff"
  description="Source/code diff viewer backed by @pierre/diffs (opt-in subpath @kenn-io/kit-ui/pierre-diff). Supports unified and split views, demand hunk expansion, line selection, inline annotations, and hunk/line navigation."
  code={`import { PierreFileDiff } from "@kenn-io/kit-ui/pierre-diff";

<PierreFileDiff
  file={{ path: "src/scheduler.ts", patch }}
  viewMode="unified"
  enableLineSelection
  onLineSelected={(range) => (selectedRange = range)}
/>`}
>
  <div class="demo-stack">
    <div class="demo-controls">
      <SegmentedControl
        value={viewMode}
        onchange={(next) => {
          viewMode = next as DiffViewMode;
        }}
        options={[
          { value: "unified", label: "Unified" },
          { value: "split", label: "Split" },
        ]}
        ariaLabel="Code diff view mode"
      />
      <div class="demo-toggles">
        <Toggle bind:checked={wordWrap} label="Wrap" />
        <Toggle bind:checked={enableLineSelection} label="Line selection" />
        <Button size="sm" onclick={() => diffRef?.scrollToHunk(1, "smooth")}>Jump to hunk 2</Button>
        {#if selectedRange}
          <Chip size="sm" tone="info">
            Lines {selectedRange.start}–{selectedRange.end}
          </Chip>
        {/if}
      </div>
    </div>

    <Card padding="none">
      <div class="demo-diff-frame" data-testid="pierre-file-diff-demo">
        <PierreFileDiff
          bind:this={diffRef}
          file={sampleFile}
          {viewMode}
          {wordWrap}
          {enableLineSelection}
          {selectedRange}
          {loadFileContext}
          onLineSelected={(range) => {
            selectedRange = range;
          }}
        />
      </div>
    </Card>
  </div>
</DemoSection>

<style>
  .demo-stack {
    width: 100%;
    min-width: 0;
  }

  .demo-controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
    margin-bottom: var(--space-5);
  }

  .demo-toggles {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-4);
  }

  .demo-diff-frame {
    overflow: hidden;
    border-radius: var(--radius-md);
  }
</style>

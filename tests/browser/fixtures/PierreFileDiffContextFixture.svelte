<script lang="ts">
  import PierreFileDiff from "../../../src/lib/components/PierreFileDiff.svelte";
  import type { DiffFileInput } from "../../../src/lib/utils/diff.js";

  let identity = $state("commit-a");
  let disableSyntaxHighlighting = $state(true);
  let shouldFail = $state(false);
  let loadCalls = $state(0);

  const file: DiffFileInput = {
    path: "src/template.ts",
    old_path: "src/template.ts",
    status: "modified",
    patch: [
      "diff --git a/src/template.ts b/src/template.ts",
      "--- a/src/template.ts",
      "+++ b/src/template.ts",
      "@@ -4,3 +4,3 @@",
      " export function template(): string {",
      "-  return `before",
      "+  return `after",
      " middle-start",
      "@@ -10,3 +10,3 @@",
      " middle-end`;",
      "-  // old end",
      "+  // new end",
      " }",
      "",
    ].join("\n"),
  };

  function fullText(commit: string, bodyLine: string, endLine: string): string {
    return [
      `// ${commit}-line-1`,
      `export const version = "${commit}";`,
      "// leading context",
      "export function template(): string {",
      bodyLine,
      "middle-start",
      "gap-line-7",
      "gap-line-8",
      "gap-line-9",
      "middle-end`;",
      endLine,
      "}",
      "",
    ].join("\n");
  }

  async function loadFileContext(): Promise<{ oldText: string; newText: string }> {
    loadCalls += 1;
    if (shouldFail) {
      throw new Error("context fetch failed");
    }
    const commit = identity;
    return {
      oldText: fullText(commit, "  return `before", "  // old end"),
      newText: fullText(commit, "  return `after", "  // new end"),
    };
  }
</script>

<div data-testid="context-fixture">
  <div data-testid="load-calls">{loadCalls}</div>
  <button
    onclick={() => {
      shouldFail = false;
      identity = "commit-b";
    }}
  >
    Switch to commit-b
  </button>
  <button
    onclick={() => {
      shouldFail = true;
      identity = "commit-err";
    }}
  >
    Switch to failing commit
  </button>
  <PierreFileDiff
    {file}
    contextPrefetchIdentity={identity}
    {disableSyntaxHighlighting}
    {loadFileContext}
  />
</div>

<script lang="ts">
  import { Virtualizer } from "@pierre/diffs";
  import { onMount } from "svelte";
  import PierreFileDiff from "../../../src/lib/components/PierreFileDiff.svelte";
  import type { DiffFileInput } from "../../../src/lib/utils/diff.js";

  interface Props {
    initialActive?: boolean | undefined;
    initialDisableSyntaxHighlighting?: boolean | undefined;
    initialHasLoader?: boolean | undefined;
    failFirstLoadOnly?: boolean | undefined;
    useVirtualizer?: boolean | undefined;
    withSyntaxGap?: boolean | undefined;
  }

  const {
    initialActive = true,
    initialDisableSyntaxHighlighting = true,
    initialHasLoader = true,
    failFirstLoadOnly = false,
    useVirtualizer = false,
    withSyntaxGap = false,
  }: Props = $props();

  let identity = $state("commit-a");
  let active = $state(initialActive);
  let disableSyntaxHighlighting = $state(initialDisableSyntaxHighlighting);
  let hasLoader = $state(initialHasLoader);
  let shouldFail = $state(false);
  let loadCalls = $state(0);
  let scrollRoot = $state<HTMLDivElement>();
  let virtualizer = $state<Virtualizer | undefined>();

  onMount(() => {
    if (!useVirtualizer || !scrollRoot) return;
    const instance = new Virtualizer();
    instance.setup(scrollRoot);
    virtualizer = instance;
    return () => {
      instance.cleanUp();
      virtualizer = undefined;
    };
  });

  const bodyBefore = withSyntaxGap ? "  return `before" : '  return "before";';
  const bodyAfter = withSyntaxGap ? "  return `after" : '  return "after";';
  const middleEnd = withSyntaxGap ? "middle-end`;" : "// middle-end";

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
      `-${bodyBefore}`,
      `+${bodyAfter}`,
      " middle-start",
      "@@ -10,3 +10,3 @@",
      ` ${middleEnd}`,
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
      middleEnd,
      endLine,
      "}",
      ...Array.from({ length: 12 }, (_, i) => `// trailing line ${i + 1}`),
      "",
    ].join("\n");
  }

  async function loadFileContext(): Promise<{ oldText: string; newText: string }> {
    loadCalls += 1;
    if (shouldFail) {
      shouldFail = false;
      throw new Error("context fetch failed");
    }
    if (failFirstLoadOnly && loadCalls === 1) {
      throw new Error("context fetch failed");
    }
    const commit = identity;
    return {
      oldText: fullText(commit, bodyBefore, "  // old end"),
      newText: fullText(commit, bodyAfter, "  // new end"),
    };
  }
</script>

<div bind:this={scrollRoot} data-testid="context-fixture" style="height: 400px; overflow: auto;">
  <div data-testid="load-calls">{loadCalls}</div>
  <button
    onclick={() => {
      active = true;
    }}
  >
    Activate viewer
  </button>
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
  <button
    onclick={() => {
      hasLoader = !hasLoader;
    }}
  >
    Toggle loader
  </button>
  <button
    onclick={() => {
      disableSyntaxHighlighting = !disableSyntaxHighlighting;
    }}
  >
    Toggle syntax highlighting
  </button>
  <PierreFileDiff
    {file}
    {active}
    contextPrefetchIdentity={identity}
    {disableSyntaxHighlighting}
    workerPool={useVirtualizer ? null : undefined}
    {virtualizer}
    scrollViewportSelector={'[data-testid="context-fixture"]'}
    loadFileContext={hasLoader ? loadFileContext : undefined}
  />
</div>

<!-- Forge's changed files view with large files: PierreFileDiffs sharing one
     virtualizer inside a ScrollBox. -->
<script lang="ts">
  import { Virtualizer } from "@pierre/diffs";
  import { overlayScrollbars, ScrollBox } from "@kenn-io/kit-ui";
  import { PierreFileDiff } from "@kenn-io/kit-ui/pierre-diff";
  import { pseudo, words } from "../data.js";

  let { files = 3, lines = 5000 }: { files?: number; lines?: number } = $props();

  let area = $state<HTMLDivElement>();
  let content = $state<HTMLDivElement>();
  let virtualizer = $state.raw<Virtualizer>();

  $effect(() => {
    if (!area || !content) return;
    const next = new Virtualizer();
    next.setup(area, content);
    virtualizer = next;
    return () => next.cleanUp();
  });

  function patch(file: number): string {
    const body = Array.from({ length: lines }, (_, i) => {
      const kind = pseudo(file * lines + i);
      return `${kind < 0.1 ? "-" : kind < 0.25 ? "+" : " "}  const ${words(6, i).replaceAll(" ", "_")} = ${i};`;
    });
    const old = body.filter((line) => !line.startsWith("+")).length;
    const now = body.filter((line) => !line.startsWith("-")).length;
    const path = `src/file-${file}.ts`;
    return [
      `diff --git a/${path} b/${path}`,
      `--- a/${path}`,
      `+++ b/${path}`,
      `@@ -1,${old} +1,${now} @@`,
      ...body,
      "",
    ].join("\n");
  }
  const changed = $derived(
    Array.from({ length: files }, (_, i) => ({ path: `src/file-${i}.ts`, patch: patch(i) })),
  );
</script>

<div class="shell">
  <ScrollBox label="Changed file diffs" bind:viewport={area} style="overscroll-behavior: contain">
    <div bind:this={content}>
      {#if virtualizer}
        {#each changed as file (file.path)}
          <div class="file" {@attach overlayScrollbars({ axis: "x" })}>
            <PierreFileDiff
              {file}
              {virtualizer}
              workerPool={null}
              disableSyntaxHighlighting
              scrollViewportSelector=".kit-scrollbox__viewport"
            />
          </div>
        {/each}
      {/if}
    </div>
  </ScrollBox>
</div>

<style>
  .shell {
    display: flex;
    height: 100%;
  }

  .file {
    margin: var(--space-4);
    overflow-x: auto;
  }
</style>

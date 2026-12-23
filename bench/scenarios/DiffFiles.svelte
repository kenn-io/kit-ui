<!-- Forge's changed files view: one page-tall ScrollBox of files, each file's
     lines in a box that scrolls sideways. -->
<script lang="ts">
  import { CopyButton, DiffStats, IconButton, overlayScrollbars, ScrollBox } from "@kenn-io/kit-ui";
  import { words } from "../data.js";

  let { files = 300, lines = 12 }: { files?: number; lines?: number } = $props();

  const code = (file: number) =>
    Array.from({ length: lines }, (_, line) => words(28, file * 100 + line)).join("\n");
</script>

<div class="shell">
  <ScrollBox label="Changed file diffs" dataTest="scroller">
    {#each { length: files } as _, i}
      <div class="file">
        <header>
          <span class="path">src/{words(2, i).replace(" ", "/")}.ts</span>
          <IconButton ariaLabel="Previous file" size="sm">↑</IconButton>
          <IconButton ariaLabel="Next file" size="sm">↓</IconButton>
          <CopyButton text="path" ariaLabel="Copy file path" />
          <DiffStats additions={i} deletions={i % 7} dimZeros />
        </header>
        <div class="content" {@attach overlayScrollbars({ axis: "x" })}><pre>{code(i)}</pre></div>
      </div>
    {/each}
  </ScrollBox>
</div>

<style>
  .shell {
    display: flex;
    height: 100%;
  }

  .file {
    margin: var(--space-4);
    border: 1px solid var(--border-default);
    border-radius: var(--radius-md);
  }

  header {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-2) var(--space-4);
  }

  .path {
    flex: 1;
  }

  .content {
    overflow-x: auto;
  }

  pre {
    margin: 0;
    padding: var(--space-4);
    width: max-content;
  }
</style>

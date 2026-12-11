<script lang="ts">
  import {
    Button,
    Card,
    Chip,
    MarkdownDiff,
    SegmentedControl,
    type DiffViewMode,
    type MarkdownDiffHandle,
    type MarkdownRichPreviewOptions,
  } from "../../lib/index.js";
  import DemoSection from "../DemoSection.svelte";

  let viewMode = $state<DiffViewMode>("unified");
  let activeChange = $state<number | null>(null);
  let diffRef = $state<MarkdownDiffHandle>();

  const beforeMarkdown = `# Release 2.4

The runner executes **pre-release checks** sequentially on the default queue.

## Upgrade notes

- Update the CLI binary to \`2.4.0\`
- Keep the legacy config path at \`./config.toml\`
- See [migration guide](./migrate.md) for details

| Setting | Default |
| --- | --- |
| timeout | 30s |
| retries | 2 |
`;

  const afterMarkdown = `# Release 2.5

The runner executes **pre-release checks** in parallel across worker pools.

## Upgrade notes

- Update the CLI binary to \`2.5.0\`
- Move config to \`./kit.toml\`
- See [migration guide](./migrate-v25.md) for details
- Enable structured logs for faster triage

| Setting | Default |
| --- | --- |
| timeout | 45s |
| retries | 3 |
| concurrency | 4 |

> [!TIP]
> Run \`kit verify\` before promoting the release.
`;

  const diffOptions: MarkdownRichPreviewOptions = {
    rewriteLinkHref: (href) =>
      href.startsWith("./") ? `https://docs.example.com/releases/${href.slice(2)}` : href,
  };

  function stepChange(delta: number): void {
    const count = diffRef?.getChangeCount() ?? 0;
    if (count === 0) return;
    const next =
      activeChange === null ? (delta > 0 ? 0 : count - 1) : (activeChange + delta + count) % count;
    activeChange = next;
    diffRef?.scrollToChange(next, "smooth");
  }
</script>

<DemoSection
  title="MarkdownDiff"
  description="DOM-level Markdown rich diff supporting unified and side-by-side split views, link/image rewriting, change navigation, and snippet slots for inline annotations."
  code={`import { MarkdownDiff } from "@kenn-io/kit-ui";

<MarkdownDiff
  source={{ before, after }}
  viewMode="unified"
  options={{ rewriteLinkHref: (href) => resolveDocHref(href) }}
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
        ariaLabel="Markdown diff view mode"
      />
      <div class="demo-nav">
        <Button size="sm" onclick={() => stepChange(-1)}>Previous change</Button>
        <Button size="sm" onclick={() => stepChange(1)}>Next change</Button>
        {#if activeChange !== null}
          <Chip size="sm" tone="info">Change {activeChange + 1}</Chip>
        {/if}
      </div>
    </div>

    <Card padding="none">
      <div data-testid="markdown-diff-demo">
        <MarkdownDiff
          bind:this={diffRef}
          source={{ before: beforeMarkdown, after: afterMarkdown }}
          options={diffOptions}
          {viewMode}
          activeChangeIndex={activeChange}
          onChangeClick={(entry) => {
            activeChange = entry.changeIndex;
          }}
        >
          {#snippet afterBlock(entry)}
            {#if entry.changeIndex === 0}
              <div class="demo-thread" data-testid="markdown-diff-inline-slot">
                Inline annotation slot anchored after change #{entry.changeIndex + 1} (lines
                {entry.block.newStart}–{entry.block.newEnd}).
              </div>
            {/if}
          {/snippet}
        </MarkdownDiff>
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

  .demo-nav {
    display: flex;
    align-items: center;
    gap: var(--space-3);
  }

  .demo-thread {
    margin: var(--space-3) 0 var(--space-5);
    padding: var(--space-3) var(--space-5);
    border: var(--border-width) solid var(--border-default);
    border-radius: var(--radius-md);
    background: var(--bg-inset);
    color: var(--text-secondary);
    font-size: var(--font-size-sm);
  }
</style>

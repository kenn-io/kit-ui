<script module lang="ts">
  import type {
    MarkdownDiffBlockContext,
    MarkdownDiffHandle,
    MarkdownDiffViewMode,
  } from "./markdown-diff.js";

  export type { MarkdownDiffBlockContext, MarkdownDiffHandle, MarkdownDiffViewMode };
</script>

<script lang="ts">
  import type { Snippet } from "svelte";
  import { applyShikiStyles } from "../utils/markdown.js";
  import { sectionLinks, type SectionDocument } from "../utils/markdown-section-links.js";
  import {
    buildMarkdownRichPreview,
    type MarkdownRichPreview,
    type MarkdownRichPreviewOptions,
    type MarkdownRichPreviewSource,
  } from "../utils/markdown-rich-preview.js";

  interface Props {
    /** Diff input (structured hunks, unified patch, or `{ before, after }` markdown strings).
     * Ignored when `preview` is provided directly. */
    source?: MarkdownRichPreviewSource | null | undefined;
    /** Precomputed preview from `buildMarkdownRichPreview()` (useful when the caller
     * derives block anchors or review-thread placements from the same preview). */
    preview?: MarkdownRichPreview | null | undefined;
    /** Options forwarded to `buildMarkdownRichPreview()` when `source` is used. */
    options?: MarkdownRichPreviewOptions | undefined;
    /** Unified inline diff or side-by-side split panes. */
    viewMode?: MarkdownDiffViewMode | undefined;
    /** Viewport breakpoint at which Split mode stacks vertically (`"medium"` = 760px, `"compact"` = 640px). */
    stackBreakpoint?: "compact" | "medium" | undefined;
    beforeLabel?: string | undefined;
    afterLabel?: string | undefined;
    beforeAriaLabel?: string | undefined;
    afterAriaLabel?: string | undefined;
    emptyLabel?: string | undefined;
    /** 0-based index among changed blocks to highlight during change navigation. */
    activeChangeIndex?: number | null | undefined;
    /** Called when the user clicks a changed block. */
    onChangeClick?: ((context: MarkdownDiffBlockContext, event: MouseEvent) => void) | undefined;
    /** Rendered above the diff surface (e.g. file-level review threads or toolbar). */
    header?: Snippet | undefined;
    /** Rendered below the diff surface (e.g. detached or outdated review threads). */
    footer?: Snippet | undefined;
    /** Rendered after each block in unified mode (e.g. anchored inline review threads). */
    afterBlock?: Snippet<[MarkdownDiffBlockContext]> | undefined;
    /** Rendered after each block in the split left ("before") pane. */
    afterBeforeBlock?: Snippet<[MarkdownDiffBlockContext]> | undefined;
    /** Rendered after each block in the split right ("after") pane. */
    afterAfterBlock?: Snippet<[MarkdownDiffBlockContext]> | undefined;
    /** Rendered when there are no preview blocks. */
    empty?: Snippet | undefined;
    class?: string | undefined;
  }

  const {
    source = null,
    preview = null,
    options = undefined,
    viewMode = "unified",
    stackBreakpoint = "medium",
    beforeLabel = "Before",
    afterLabel = "After",
    beforeAriaLabel = "Before markdown preview",
    afterAriaLabel = "After markdown preview",
    emptyLabel = "No previewable markdown changes",
    activeChangeIndex = null,
    onChangeClick = undefined,
    header = undefined,
    footer = undefined,
    afterBlock = undefined,
    afterBeforeBlock = undefined,
    afterAfterBlock = undefined,
    empty = undefined,
    class: className = "",
  }: Props = $props();

  let root = $state<HTMLDivElement>();

  const resolvedPreview = $derived.by<MarkdownRichPreview | null>(() => {
    if (preview) return preview;
    if (!source || typeof document === "undefined") return null;
    return buildMarkdownRichPreview(source, options);
  });

  const blockEntries = $derived.by<MarkdownDiffBlockContext[]>(() => {
    const blocks = resolvedPreview?.blocks ?? [];
    let nextChangeIndex = 0;
    return blocks.map((block, index) => ({
      block,
      index,
      changeIndex: block.hasChanges ? nextChangeIndex++ : -1,
    }));
  });

  const changeCount = $derived(blockEntries.filter((entry) => entry.changeIndex >= 0).length);

  $effect(() => {
    void blockEntries;
    void viewMode;
    if (root) applyShikiStyles(root);
  });

  export function getChangeCount(): number {
    return changeCount;
  }

  export function scrollToChange(
    changeIndex: number,
    behavior: ScrollBehavior = "smooth",
  ): boolean {
    if (!root || changeIndex < 0 || changeIndex >= changeCount) return false;
    const target = root.querySelector<HTMLElement>(`[data-kit-diff-change-index="${changeIndex}"]`);
    if (!target) return false;
    target.scrollIntoView({ block: "center", behavior });
    return true;
  }

  // Each split side is one document, and so is the unified view.
  function documentOf(link: Element, diff: HTMLElement): SectionDocument | null {
    // Snippet content, such as a review thread, is outside the blocks.
    if (!link.closest(".kit-markdown-diff__anchored-block")) return null;
    const surface = ":scope > .kit-markdown-diff__surface";
    // Found from the diff down, so a side the document writes doesn't count.
    for (const side of ["before", "after"]) {
      const parts = diff.querySelectorAll(
        `${surface} > .kit-markdown-diff__split-rows > * > [data-markdown-rich-side="${side}"] > .kit-markdown-diff__anchored-block`,
      );
      if (Array.from(parts).some((part) => part.contains(link))) return { parts };
    }
    return {
      parts: diff.querySelectorAll(`${surface} > .kit-markdown-diff__anchored-block`),
      omit: link.closest("del.kit-markdown-diff__mark") ? "ins" : "del",
    };
  }

  function handleBlockClick(entry: MarkdownDiffBlockContext, event: MouseEvent): void {
    if (entry.changeIndex < 0 || !onChangeClick) return;
    onChangeClick(entry, event);
  }
</script>

<div
  bind:this={root}
  class={[
    "kit-markdown-diff",
    stackBreakpoint === "compact"
      ? "kit-markdown-diff--stack-compact"
      : "kit-markdown-diff--stack-medium",
    className,
  ]}
  {@attach sectionLinks(documentOf)}
>
  {#if header}
    <div class="kit-markdown-diff__header">
      {@render header()}
    </div>
  {/if}

  {#if blockEntries.length === 0}
    {#if empty}
      {@render empty()}
    {:else}
      <div class="kit-markdown-diff__empty">{emptyLabel}</div>
    {/if}
  {:else if viewMode === "split"}
    <div class="kit-markdown-diff__surface kit-markdown-diff__surface--split">
      <div class="kit-markdown-diff__split-header" aria-hidden="true">
        <div class="kit-markdown-diff__split-label">
          {beforeLabel}
        </div>
        <div class="kit-markdown-diff__split-label">
          {afterLabel}
        </div>
      </div>
      <div class="kit-markdown-diff__split-rows">
        {#each blockEntries as entry (entry.block.key)}
          {@const isActive =
            entry.changeIndex >= 0 &&
            activeChangeIndex !== null &&
            entry.changeIndex === activeChangeIndex}
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <!-- svelte-ignore a11y_click_events_have_key_events -->
          <div
            class={[
              "kit-markdown-diff__split-row",
              entry.changeIndex >= 0 && "kit-markdown-diff__row--changed",
              isActive && "kit-markdown-diff__row--active",
            ]}
            data-kit-diff-changed={entry.changeIndex >= 0 ? "true" : undefined}
            data-kit-diff-change-index={entry.changeIndex >= 0 ? entry.changeIndex : undefined}
            data-kit-diff-active-change={isActive ? "true" : undefined}
            onclick={(event) => handleBlockClick(entry, event)}
          >
            <div
              class="kit-markdown-diff__pane kit-markdown-diff__pane--delete kit-markdown-diff__prose"
              role="group"
              aria-label={beforeAriaLabel}
              data-markdown-rich-side="before"
            >
              <div class="kit-markdown-diff__pane-label" aria-hidden="true">{beforeLabel}</div>
              <div class="kit-markdown-diff__anchored-block">
                {@html entry.block.beforeHtml}
              </div>
              {#if afterBeforeBlock}
                {@render afterBeforeBlock(entry)}
              {/if}
            </div>
            <div
              class="kit-markdown-diff__pane kit-markdown-diff__pane--add kit-markdown-diff__prose"
              role="group"
              aria-label={afterAriaLabel}
              data-markdown-rich-side="after"
            >
              <div class="kit-markdown-diff__pane-label" aria-hidden="true">{afterLabel}</div>
              <div class="kit-markdown-diff__anchored-block">
                {@html entry.block.afterHtml}
              </div>
              {#if afterAfterBlock}
                {@render afterAfterBlock(entry)}
              {/if}
            </div>
          </div>
        {/each}
      </div>
    </div>
  {:else}
    <div
      class="kit-markdown-diff__surface kit-markdown-diff__surface--unified kit-markdown-diff__prose"
    >
      {#each blockEntries as entry (entry.block.key)}
        {@const isActive =
          entry.changeIndex >= 0 &&
          activeChangeIndex !== null &&
          entry.changeIndex === activeChangeIndex}
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <div
          class={[
            "kit-markdown-diff__anchored-block",
            entry.changeIndex >= 0 && "kit-markdown-diff__anchored-block--changed",
            isActive && "kit-markdown-diff__anchored-block--active",
          ]}
          data-kit-diff-changed={entry.changeIndex >= 0 ? "true" : undefined}
          data-kit-diff-change-index={entry.changeIndex >= 0 ? entry.changeIndex : undefined}
          data-kit-diff-active-change={isActive ? "true" : undefined}
          onclick={(event) => handleBlockClick(entry, event)}
        >
          {@html entry.block.unifiedHtml}
        </div>
        {#if afterBlock}
          {@render afterBlock(entry)}
        {/if}
      {/each}
    </div>
  {/if}

  {#if footer}
    <div class="kit-markdown-diff__footer">
      {@render footer()}
    </div>
  {/if}
</div>

<style>
  .kit-markdown-diff {
    --_diff-border: var(--diff-border, var(--border-default));
    --_diff-add-bg: var(--diff-add-bg, color-mix(in srgb, var(--accent-green) 14%, transparent));
    --_diff-add-text: var(--diff-add-text, var(--accent-green));
    --_diff-del-bg: var(--diff-del-bg, color-mix(in srgb, var(--accent-red) 14%, transparent));
    --_diff-del-text: var(--diff-del-text, var(--accent-red));

    background: var(--bg-surface);
    color: var(--text-primary);
  }

  .kit-markdown-diff__empty {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 120px;
    padding: var(--space-6);
    color: var(--text-muted);
    font-size: var(--font-size-md);
  }

  .kit-markdown-diff__surface {
    box-sizing: border-box;
    color: var(--text-primary);
  }

  .kit-markdown-diff__surface--unified {
    max-width: 920px;
    padding: var(--space-5) var(--space-6);
  }

  .kit-markdown-diff__surface--split,
  .kit-markdown-diff__split-rows {
    display: flex;
    flex-direction: column;
  }

  .kit-markdown-diff__surface--split {
    width: 100%;
    max-width: none;
  }

  .kit-markdown-diff__split-header,
  .kit-markdown-diff__split-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }

  .kit-markdown-diff__split-header {
    border-bottom: var(--border-width) solid var(--_diff-border);
    background: var(--bg-inset);
  }

  .kit-markdown-diff__split-row {
    border-bottom: var(--border-width) solid var(--border-muted);
  }

  .kit-markdown-diff__split-row:last-child {
    border-bottom: 0;
  }

  .kit-markdown-diff__pane {
    min-width: 0;
    padding: var(--space-3) var(--space-5);
  }

  .kit-markdown-diff__pane + .kit-markdown-diff__pane,
  .kit-markdown-diff__split-label + .kit-markdown-diff__split-label {
    border-left: var(--border-width) solid var(--_diff-border);
  }

  .kit-markdown-diff__split-label,
  .kit-markdown-diff__pane-label {
    color: var(--text-muted);
    font-size: var(--font-size-xs);
    font-weight: var(--font-weight-semibold, 600);
    text-transform: var(--label-transform, none);
  }

  .kit-markdown-diff__split-label {
    margin: 0;
    padding: var(--space-2) var(--space-5);
  }

  .kit-markdown-diff__pane-label {
    display: none;
    margin: 0 0 var(--space-2);
  }

  .kit-markdown-diff__row--changed .kit-markdown-diff__pane--delete {
    background: color-mix(in srgb, var(--_diff-del-bg) 65%, transparent);
  }

  .kit-markdown-diff__row--changed .kit-markdown-diff__pane--add {
    background: color-mix(in srgb, var(--_diff-add-bg) 65%, transparent);
  }

  /* Active change highlight for next/prev change navigation. */
  .kit-markdown-diff__anchored-block--active {
    border-radius: var(--radius-sm);
    outline: 2px solid color-mix(in srgb, var(--accent-blue) 60%, transparent);
    outline-offset: 2px;
  }

  .kit-markdown-diff__row--active {
    outline: 2px solid color-mix(in srgb, var(--accent-blue) 60%, transparent);
    outline-offset: -2px;
  }

  /* Prose styling (mirrors Markdown.svelte so diffs render cleanly standalone). */
  .kit-markdown-diff__prose {
    font-size: var(--font-size-md);
    line-height: var(--line-height-prose, 1.6);
    overflow-wrap: break-word;
  }

  .kit-markdown-diff__prose :global(h1),
  .kit-markdown-diff__prose :global(h2),
  .kit-markdown-diff__prose :global(h3),
  .kit-markdown-diff__prose :global(h4),
  .kit-markdown-diff__prose :global(h5),
  .kit-markdown-diff__prose :global(h6) {
    margin: 1.1em 0 0.45em;
    font-weight: var(--font-weight-semibold, 600);
    line-height: 1.3;
  }

  .kit-markdown-diff__prose :global(h1) {
    font-size: var(--font-size-2xl);
  }

  .kit-markdown-diff__prose :global(h2) {
    font-size: var(--font-size-xl);
  }

  .kit-markdown-diff__prose :global(h3) {
    font-size: var(--font-size-lg);
  }

  .kit-markdown-diff__prose :global(h4),
  .kit-markdown-diff__prose :global(h5),
  .kit-markdown-diff__prose :global(h6) {
    font-size: var(--font-size-md);
  }

  .kit-markdown-diff__prose :global(p),
  .kit-markdown-diff__prose :global(ul),
  .kit-markdown-diff__prose :global(ol),
  .kit-markdown-diff__prose :global(blockquote),
  .kit-markdown-diff__prose :global(table),
  .kit-markdown-diff__prose :global(pre) {
    margin: 0.5em 0;
  }

  .kit-markdown-diff__prose :global(ul),
  .kit-markdown-diff__prose :global(ol) {
    padding-left: 1.6em;
  }

  .kit-markdown-diff__prose :global(li + li) {
    margin-top: 0.2em;
  }

  .kit-markdown-diff__prose :global(a) {
    color: var(--accent-blue);
    text-decoration: none;
  }

  .kit-markdown-diff__prose :global(a:hover) {
    text-decoration: underline;
  }

  .kit-markdown-diff__prose :global(blockquote) {
    padding: 0 0 0 var(--space-5);
    border-left: 3px solid var(--border-default);
    color: var(--text-secondary);
  }

  .kit-markdown-diff__prose :global(hr) {
    margin: 1em 0;
    border: 0;
    border-top: var(--border-width) solid var(--border-muted);
  }

  .kit-markdown-diff__prose :global(img) {
    max-width: 100%;
  }

  .kit-markdown-diff__prose :global(table) {
    border-collapse: collapse;
    display: block;
    max-width: 100%;
    overflow-x: auto;
  }

  .kit-markdown-diff__prose :global(th),
  .kit-markdown-diff__prose :global(td) {
    padding: var(--space-2) var(--space-4);
    border: var(--border-width) solid var(--border-muted);
    text-align: left;
  }

  .kit-markdown-diff__prose :global(th[align="center"]),
  .kit-markdown-diff__prose :global(td[align="center"]) {
    text-align: center;
  }

  .kit-markdown-diff__prose :global(th[align="right"]),
  .kit-markdown-diff__prose :global(td[align="right"]) {
    text-align: right;
  }

  .kit-markdown-diff__prose :global(th) {
    font-weight: var(--font-weight-semibold, 600);
    background: var(--bg-inset);
  }

  .kit-markdown-diff__prose :global(code) {
    font-family: var(--font-mono);
    font-size: 0.92em;
  }

  .kit-markdown-diff__prose :global(:not(pre) > code) {
    padding: 1px var(--space-2);
    background: var(--bg-inset);
    border-radius: var(--radius-sm);
  }

  .kit-markdown-diff__prose :global(pre) {
    padding: var(--space-5) var(--space-6);
    background: var(--bg-inset);
    border: var(--border-width) solid var(--border-muted);
    border-radius: var(--radius-md);
    font-size: var(--font-size-sm);
    line-height: 1.55;
    overflow-x: auto;
  }

  .kit-markdown-diff__anchored-block {
    margin-bottom: var(--space-5);
  }

  .kit-markdown-diff__anchored-block:last-child {
    margin-bottom: 0;
  }

  .kit-markdown-diff :global(.kit-markdown-diff__anchored-block > :first-child),
  .kit-markdown-diff :global(.kit-markdown-diff__block > :first-child) {
    margin-top: 0;
  }

  .kit-markdown-diff :global(.kit-markdown-diff__anchored-block > :last-child),
  .kit-markdown-diff :global(.kit-markdown-diff__block > :last-child) {
    margin-bottom: 0;
  }

  .kit-markdown-diff__anchored-block:has(:global(.kit-markdown-diff__split-list)) {
    margin: 0;
  }

  /* Split diff projection styles */
  .kit-markdown-diff__surface--split :global(.kit-markdown-diff__placeholder) {
    visibility: hidden;
    pointer-events: none;
  }

  .kit-markdown-diff__surface--split :global(ins),
  .kit-markdown-diff__surface--split :global(del) {
    color: var(--text-primary);
    text-decoration: none;
  }

  .kit-markdown-diff__surface--split :global(.kit-markdown-diff__block) {
    display: block;
  }

  .kit-markdown-diff__surface--split :global(.kit-markdown-diff__block),
  .kit-markdown-diff__surface--split :global(.kit-markdown-diff__block *) {
    text-decoration: none;
  }

  .kit-markdown-diff__surface--split :global(ins:not(.kit-markdown-diff__block)),
  .kit-markdown-diff__surface--split :global(del:not(.kit-markdown-diff__block)) {
    padding: 0 0.16em;
    border-radius: var(--radius-sm);
  }

  .kit-markdown-diff__surface--split :global(ins:not(.kit-markdown-diff__block)) {
    background: color-mix(in srgb, var(--_diff-add-bg) 78%, transparent);
  }

  .kit-markdown-diff__surface--split :global(del:not(.kit-markdown-diff__block)) {
    background: color-mix(in srgb, var(--_diff-del-bg) 80%, transparent);
  }

  .kit-markdown-diff__surface--split :global(ins.kit-markdown-diff__block),
  .kit-markdown-diff__surface--split :global(del.kit-markdown-diff__block) {
    background: transparent;
  }

  /* Unified diff styles */
  .kit-markdown-diff__surface--unified :global(ins:not(.kit-markdown-diff__block)),
  .kit-markdown-diff__surface--unified :global(del:not(.kit-markdown-diff__block)) {
    padding: 0 0.16em;
    border-radius: var(--radius-sm);
    text-decoration-thickness: 1px;
    text-underline-offset: 0.12em;
  }

  .kit-markdown-diff__surface--unified :global(ins:not(.kit-markdown-diff__block)) {
    color: var(--text-primary);
    background: color-mix(in srgb, var(--_diff-add-bg) 80%, transparent);
    text-decoration-color: color-mix(in srgb, var(--_diff-add-text) 65%, transparent);
  }

  .kit-markdown-diff__surface--unified :global(del:not(.kit-markdown-diff__block)) {
    color: var(--text-primary);
    background: color-mix(in srgb, var(--_diff-del-bg) 82%, transparent);
    text-decoration-color: color-mix(in srgb, var(--_diff-del-text) 70%, transparent);
  }

  .kit-markdown-diff__surface--unified :global(.kit-markdown-diff__block) {
    position: relative;
    display: block;
    margin: var(--space-2) 0;
    padding: var(--space-2) var(--space-4) var(--space-2) var(--space-7);
    border-left: 3px solid transparent;
    border-radius: 0;
    text-decoration: none;
  }

  .kit-markdown-diff__surface--unified :global(ins.kit-markdown-diff__block::before),
  .kit-markdown-diff__surface--unified :global(del.kit-markdown-diff__block::before) {
    position: absolute;
    top: var(--space-2);
    left: var(--space-2);
    width: var(--space-5);
    font-family: var(--font-mono);
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-semibold, 600);
    line-height: var(--line-height-prose, 1.6);
    text-align: center;
    user-select: none;
    pointer-events: none;
  }

  .kit-markdown-diff__surface--unified :global(ins.kit-markdown-diff__block) {
    background: var(--_diff-add-bg);
    border-left-color: var(--_diff-add-text);
  }

  .kit-markdown-diff__surface--unified :global(ins.kit-markdown-diff__block::before) {
    content: "+";
    content: "+" / "";
    color: var(--_diff-add-text);
  }

  .kit-markdown-diff__surface--unified :global(del.kit-markdown-diff__block) {
    background: var(--_diff-del-bg);
    border-left-color: var(--_diff-del-text);
  }

  .kit-markdown-diff__surface--unified :global(del.kit-markdown-diff__block::before) {
    content: "\2212";
    content: "\2212" / "";
    color: var(--_diff-del-text);
  }

  .kit-markdown-diff__surface--unified
    :global(.kit-markdown-diff__structural[data-diff-kind="insert"]) {
    background: var(--_diff-add-bg);
  }

  .kit-markdown-diff__surface--unified
    :global(.kit-markdown-diff__structural[data-diff-kind="delete"]) {
    background: var(--_diff-del-bg);
  }

  .kit-markdown-diff :global(.kit-markdown-diff__structural > ins:not(.kit-markdown-diff__block)),
  .kit-markdown-diff :global(.kit-markdown-diff__structural > del:not(.kit-markdown-diff__block)) {
    padding: 0;
    background: transparent;
    text-decoration: none;
  }

  .kit-markdown-diff :global(.kit-markdown-diff__split-list) {
    margin: 0;
  }

  .kit-markdown-diff__surface--unified
    :global(.kit-markdown-diff__block:has(.kit-markdown-diff__split-list)) {
    margin: 0;
    padding-block: 0;
  }

  .kit-markdown-diff__surface--unified
    :global(.kit-markdown-diff__block:has(.kit-markdown-diff__split-list)::before) {
    top: 0;
  }

  .kit-markdown-diff :global(.kit-markdown-diff__split-list > li) {
    margin-block: 0;
  }

  @media (max-width: 760px) {
    .kit-markdown-diff--stack-medium .kit-markdown-diff__surface--unified {
      padding: var(--space-4) var(--space-5);
    }

    .kit-markdown-diff--stack-medium .kit-markdown-diff__split-header {
      display: none;
    }

    .kit-markdown-diff--stack-medium .kit-markdown-diff__pane-label {
      display: block;
    }

    .kit-markdown-diff--stack-medium .kit-markdown-diff__split-row {
      grid-template-columns: minmax(0, 1fr);
    }

    .kit-markdown-diff--stack-medium .kit-markdown-diff__pane {
      padding: var(--space-3) var(--space-4);
    }

    .kit-markdown-diff--stack-medium .kit-markdown-diff__pane + .kit-markdown-diff__pane {
      border-left: 0;
      border-top: var(--border-width) solid var(--border-muted);
    }
  }

  @media (max-width: 640px) {
    .kit-markdown-diff--stack-compact .kit-markdown-diff__surface--unified {
      padding: var(--space-4) var(--space-5);
    }

    .kit-markdown-diff--stack-compact .kit-markdown-diff__split-header {
      display: none;
    }

    .kit-markdown-diff--stack-compact .kit-markdown-diff__pane-label {
      display: block;
    }

    .kit-markdown-diff--stack-compact .kit-markdown-diff__split-row {
      grid-template-columns: minmax(0, 1fr);
    }

    .kit-markdown-diff--stack-compact .kit-markdown-diff__pane {
      padding: var(--space-3) var(--space-4);
    }

    .kit-markdown-diff--stack-compact .kit-markdown-diff__pane + .kit-markdown-diff__pane {
      border-left: 0;
      border-top: var(--border-width) solid var(--border-muted);
    }
  }
</style>

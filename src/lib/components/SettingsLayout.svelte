<script module lang="ts">
  import type { SettingsCategory } from "./settings-layout.js";

  export type { SettingsCategory };
</script>

<script lang="ts">
  import type { Component, Snippet } from "svelte";
  import { overlayScrollbars } from "../utils/overlay-scrollbars.js";

  interface Props {
    categories: SettingsCategory[];
    /** Id of the selected category (bindable). Defaults to the first category. */
    active?: string;
    /** Content for the active category; receives the active category id. */
    panel: Snippet<[string]>;
    /** Sidebar heading. Pass "" to hide it. */
    title?: string;
    /** Rendered above the category nav — e.g. a settings search box or a
     * back-to-app button. */
    sidebarHeader?: Snippet;
    /** Pinned below the scrollable content, e.g. save/cancel actions. */
    footer?: Snippet;
    /** Where the categories sit. "left" is a list beside the content that
     * becomes a row above it on narrow screens; "top" is always a row of
     * pills above the content, for apps whose own sidebar leaves no room for
     * a second left column. */
    categoriesPlacement?: "left" | "top";
  }

  let {
    categories,
    active = $bindable(categories[0]?.id ?? ""),
    panel,
    title = "Settings",
    sidebarHeader = undefined,
    footer = undefined,
    categoriesPlacement = "left",
  }: Props = $props();

  type SizedIcon = Component<{ size?: number; "aria-hidden"?: "true" }>;

  // The public type is a plain Component; lucide icons take a size.
  function iconOf(category: SettingsCategory): SizedIcon | undefined {
    return category.icon;
  }

  // Group headings sit between runs of the same `group` value, so the
  // categories array order stays the display order.
  interface CategoryRun {
    /** First category's id — stable key for the run. */
    key: string;
    group: string | undefined;
    items: SettingsCategory[];
  }

  // Display-level fallback: if the bound `active` id is absent from
  // `categories` (e.g. a transient host-side filter), show the first category
  // instead of a stale panel. `active` itself is left untouched so clearing
  // the filter restores the selection; clicking commits a new one.
  const resolvedActive = $derived(
    categories.some((category) => category.id === active) ? active : (categories[0]?.id ?? ""),
  );

  const runs = $derived.by(() => {
    const result: CategoryRun[] = [];
    for (const category of categories) {
      const last = result.at(-1);
      if (last && last.group === category.group) {
        last.items.push(category);
      } else {
        result.push({ key: category.id, group: category.group, items: [category] });
      }
    }
    return result;
  });

  let contentEl = $state<HTMLDivElement>();
</script>

<div class={["kit-settings", categoriesPlacement === "top" && "kit-settings--top"]}>
  <aside class="kit-settings__sidebar" {@attach overlayScrollbars({ axis: "both" })}>
    {#if title}
      <h2 class="kit-settings__title">{title}</h2>
    {/if}
    {#if sidebarHeader}
      <div class="kit-settings__sidebar-header">
        {@render sidebarHeader()}
      </div>
    {/if}
    <nav class="kit-settings__nav" aria-label={title || "Settings"}>
      {#each runs as run (run.key)}
        {#if run.group}
          <div class="kit-settings__group-title">{run.group}</div>
        {/if}
        {#each run.items as category (category.id)}
          {@const Icon = iconOf(category)}
          <button
            class={[
              "kit-settings__nav-item",
              "kit-control-states",
              resolvedActive === category.id && "kit-settings__nav-item--active",
            ]}
            type="button"
            aria-current={resolvedActive === category.id ? "true" : undefined}
            onclick={() => (active = category.id)}
          >
            {#if Icon}
              <span class="kit-settings__nav-icon"><Icon size={16} aria-hidden="true" /></span>
            {/if}
            <span class="kit-settings__nav-text">
              <span
                class="kit-settings__nav-label"
                data-label={categoriesPlacement === "top" ? category.label : undefined}
                >{category.label}</span
              >
              {#if category.summary}
                <span class="kit-settings__nav-summary">{category.summary}</span>
              {/if}
            </span>
          </button>
        {/each}
      {/each}
    </nav>
  </aside>

  <div class="kit-settings__content" bind:this={contentEl}>
    <div
      class="kit-settings__scroll"
      {@attach overlayScrollbars({ axis: "both", host: contentEl })}
    >
      {#if resolvedActive}
        <div class="kit-settings__panel">
          {@render panel(resolvedActive)}
        </div>
      {/if}
    </div>
    {#if footer}
      <div class="kit-settings__footer">
        {@render footer()}
      </div>
    {/if}
  </div>
</div>

<style>
  .kit-settings {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
    width: 100%;
    background: var(--bg-primary);
  }

  /* The base layout is the strip: categories in a row above the content. */
  .kit-settings__sidebar {
    display: flex;
    flex-direction: row;
    align-items: center;
    gap: var(--space-5);
    width: 100%;
    flex-shrink: 0;
    padding: var(--space-4) var(--space-5);
    background: var(--bg-surface);
    border-bottom: 1px solid var(--border-default);
    overflow-y: visible;
    overflow-x: auto;
  }

  .kit-settings__title {
    margin: 0;
    padding: 0;
    color: var(--text-primary);
    font-size: var(--font-size-lg);
    font-weight: 650;
  }

  .kit-settings__sidebar-header {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .kit-settings__nav {
    display: flex;
    flex-direction: row;
    gap: var(--space-2);
  }

  /* The strip keeps only the labels: group headings, icons and per-item
   * summaries don't fit a single scrolling row. */
  .kit-settings__group-title,
  .kit-settings__nav-icon,
  .kit-settings__nav-summary {
    display: none;
  }

  .kit-settings__group-title {
    padding: 0 var(--space-4);
    color: var(--text-muted);
    font-size: var(--font-size-2xs);
    font-weight: var(--font-weight-semibold, 600);
    text-transform: var(--label-transform, uppercase);
    letter-spacing: var(--letter-spacing-label, 0.04em);
  }

  .kit-settings__group-title:not(:first-child) {
    margin-top: var(--space-4);
  }

  .kit-settings__nav-item {
    display: flex;
    align-items: flex-start;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-4);
    border: 0;
    background: transparent;
    border-radius: var(--radius-md);
    color: var(--text-secondary);
    font-family: inherit;
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-medium, 500);
    text-align: left;
    cursor: pointer;
    white-space: nowrap;
  }

  /* One label line tall, so the icon centers on the label, not the summary. */
  .kit-settings__nav-icon {
    flex: none;
    align-items: center;
    height: 1lh;
    color: var(--text-muted);
  }

  .kit-settings__nav-item:hover .kit-settings__nav-icon,
  .kit-settings__nav-item--active .kit-settings__nav-icon {
    color: currentColor;
  }

  .kit-settings__nav-text {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    min-width: 0;
  }

  .kit-settings__nav-summary {
    color: var(--text-muted);
    font-size: var(--font-size-2xs);
    font-weight: 400;
    white-space: normal;
  }

  .kit-settings__nav-item:hover {
    background: var(--bg-surface-hover);
    color: var(--text-primary);
  }

  .kit-settings__nav-item--active {
    background: var(--selected-list-bg, var(--bg-inset));
    color: var(--text-primary);
    font-weight: 650;
  }

  .kit-settings__nav-item--active:hover {
    background: var(--selected-list-bg, var(--bg-inset));
    color: var(--text-primary);
  }

  :global(:root.dark) .kit-settings__nav-item--active {
    background: var(--selected-list-bg, var(--bg-surface-hover));
  }

  .kit-settings__content {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-width: 0;
    min-height: 0;
  }

  .kit-settings__scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }

  .kit-settings__panel {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
    max-width: 760px;
    margin: 0 auto;
    padding: var(--space-7) var(--space-6) var(--space-8);
  }

  .kit-settings__footer {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: var(--space-4);
    flex-shrink: 0;
    padding: var(--space-5) var(--space-6);
    background: var(--bg-surface);
    border-top: 1px solid var(--border-default);
  }

  /* Wide, left placement: the strip becomes a list beside the content. */
  @media not all and (max-width: 760px) {
    .kit-settings:not(.kit-settings--top) {
      flex-direction: row;
    }

    .kit-settings:not(.kit-settings--top) .kit-settings__sidebar {
      flex-direction: column;
      align-items: normal;
      width: 200px;
      padding: var(--space-6) var(--space-4);
      border-bottom: 0;
      border-right: 1px solid var(--border-default);
      overflow-x: visible;
      overflow-y: auto;
    }

    .kit-settings:not(.kit-settings--top) .kit-settings__title {
      padding: 0 var(--space-4);
    }

    .kit-settings:not(.kit-settings--top) .kit-settings__nav {
      flex-direction: column;
    }

    .kit-settings:not(.kit-settings--top) .kit-settings__group-title {
      display: block;
    }

    .kit-settings:not(.kit-settings--top) .kit-settings__nav-icon {
      display: flex;
    }

    .kit-settings:not(.kit-settings--top) .kit-settings__nav-summary {
      display: block;
    }
  }

  /* Categories across the top, at every width: the strip with the categories
   * as the top bar's tab pills — a filled pill for the selected one inside a
   * darker track. Edges line up with the panel and footer, and a fade at
   * either end of the row shows that more categories scroll in. */
  .kit-settings--top .kit-settings__sidebar {
    padding-inline: var(--space-6);
  }

  .kit-settings--top .kit-settings__panel {
    max-width: none;
    margin: 0;
  }

  .kit-settings--top .kit-settings__nav {
    gap: 2px;
    padding: 2px;
    background: var(--bg-inset);
    border-radius: var(--radius-md);
  }

  .kit-settings--top .kit-settings__nav-item {
    align-items: center;
    padding: 4px 14px;
    border-radius: calc(var(--radius-md) - 2px);
    font-size: var(--font-size-md);
    line-height: 1.4;
    transition:
      background var(--transition-fast) var(--transition-ease, ease),
      color var(--transition-fast) var(--transition-ease, ease);
  }

  .kit-settings--top .kit-settings__nav-item.kit-settings__nav-item--active,
  .kit-settings--top .kit-settings__nav-item.kit-settings__nav-item--active:hover {
    background: var(--selected-strong-bg);
    font-weight: var(--selected-strong-weight);
    box-shadow: var(--shadow-raised, var(--selected-strong-edge));
  }

  /* Inside the pill, so the ring never reaches the neighboring one. */
  .kit-settings--top .kit-settings__nav-item:focus-visible {
    outline-offset: -2px;
  }

  /* A hidden copy at the selected weight reserves the pill's width, so no
   * pill moves when the selection changes. */
  .kit-settings--top .kit-settings__nav-label {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
  }

  .kit-settings--top .kit-settings__nav-label::after {
    content: attr(data-label);
    content: attr(data-label) / "";
    height: 0;
    overflow: hidden;
    visibility: hidden;
    font-weight: var(--selected-strong-weight);
    user-select: none;
    pointer-events: none;
  }

  @property --kit-settings-fade-start {
    syntax: "<length>";
    inherits: false;
    initial-value: 0px;
  }

  @property --kit-settings-fade-end {
    syntax: "<length>";
    inherits: false;
    initial-value: 0px;
  }

  @keyframes kit-settings-fade-start {
    to {
      --kit-settings-fade-start: var(--space-6);
    }
  }

  @keyframes kit-settings-fade-end {
    from {
      --kit-settings-fade-end: var(--space-6);
    }
  }

  /* The fades follow the scroll position: none at an end, full away from it,
   * and none at all when the row fits. */
  @supports (animation-timeline: scroll()) {
    .kit-settings--top .kit-settings__sidebar {
      animation:
        kit-settings-fade-start linear both,
        kit-settings-fade-end linear both;
      animation-timeline: scroll(self inline), scroll(self inline);
      animation-range:
        0 var(--space-6),
        calc(100% - var(--space-6)) 100%;
      mask-image: linear-gradient(
        to right,
        transparent,
        #000 var(--kit-settings-fade-start),
        #000 calc(100% - var(--kit-settings-fade-end)),
        transparent
      );
    }
  }

  /* Normalized keyboard focus (gyp8): one ring token, :focus-visible only. */
  .kit-settings__nav-item:focus-visible {
    outline: var(--focus-ring);
    outline-offset: -2px;
  }
</style>

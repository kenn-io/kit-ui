<script module lang="ts">
  import type { TopBarTabIndicator, TopBarTabIndicatorTone, TopBarTab } from "./top-bar.js";

  export type { TopBarTabIndicator, TopBarTabIndicatorTone, TopBarTab };
</script>

<script lang="ts">
  import type { SelectDropdownOption } from "./select-dropdown.js";
  import { untrack, type Snippet } from "svelte";
  import SelectDropdown from "./SelectDropdown.svelte";

  interface Props {
    /** Primary navigation tabs. Omit (or pass []) for a bar with no tabs. */
    tabs?: TopBarTab[];
    /** Active tab id (bindable). Leave it unset to start on the first
     * enabled tab. Any set value that names no enabled tab, including "",
     * means no tab is current, e.g. on a settings page that has no tab. */
    active?: string;
    onchange?: (id: string) => void;
    /** True while the tabs are collapsed into the dropdown (bindable,
     * read-only in spirit) — lets the app hide labels etc. in its snippets. */
    collapsed?: boolean;
    /** Center the tab group between the side regions (Forge style)
     * instead of packing it after the left region. */
    centerTabs?: boolean;
    /** Quieter, tighter tabs for a bar with many destinations: smaller
     * regular-weight labels in muted ink, so the tabs sit below the page
     * content and leave the search region its width. */
    compact?: boolean;
    /** aria-label for the tab nav / collapsed dropdown. */
    ariaLabel?: string;
    /** Collapsed dropdown text while no tab is current. */
    noCurrentLabel?: string;
    /** Reserved leading region: brand, sidebar toggle, context pickers. */
    left?: Snippet;
    /** Optional search slot, centered in the remaining space. */
    search?: Snippet;
    /** Opt the search region into the flexible middle: it grows to absorb
     * all slack (so its content can span, e.g. a FitStages search field)
     * and this value — not its grown width — is what tab-collapse
     * measurement charges it. Set it to the narrowest width the search
     * content can take; lower it via `bind:collapsed` for staged
     * degradation. Omit for a shrink-wrapped centered slot. */
    searchMinWidth?: number;
    /** Reserved trailing region: actions, theme toggle, settings. */
    right?: Snippet;
    class?: string;
  }

  let {
    tabs = [],
    active = $bindable(),
    onchange = undefined,
    collapsed = $bindable(false),
    centerTabs = false,
    compact = false,
    ariaLabel = "Primary",
    noCurrentLabel = "—",
    left = undefined,
    search = undefined,
    searchMinWidth = undefined,
    right = undefined,
    class: className = "",
  }: Props = $props();

  // Garbage-in guard: non-finite or negative minimums behave like the
  // default shrink-wrapped slot instead of poisoning the collapse math.
  const searchMin = $derived(
    searchMinWidth != null && Number.isFinite(searchMinWidth) && searchMinWidth >= 0
      ? searchMinWidth
      : undefined,
  );

  let barEl = $state<HTMLElement>();
  let leftEl = $state<HTMLDivElement>();
  let rightEl = $state<HTMLDivElement>();
  let searchEl = $state<HTMLDivElement>();
  let probeEl = $state<HTMLDivElement>();

  const allDisabled = $derived(tabs.length > 0 && tabs.every((tab) => tab.disabled));

  // Rendered active id, "" when no tab is current. A disabled tab is never
  // presented as current. Only an unset `active` falls back to the first
  // enabled tab; a set value that names no enabled tab (a page outside the
  // tab set) leaves every tab inactive in both modes.
  const effectiveActive = $derived.by(() => {
    if (active === undefined) return tabs.find((tab) => !tab.disabled)?.id ?? "";
    return tabs.some((tab) => tab.id === active && !tab.disabled) ? active : "";
  });

  // With no current tab the collapsed dropdown gets a synthetic disabled
  // option: SelectDropdown displays options[0] for unmatched values, which
  // would otherwise present the first tab as the current page.
  const options = $derived.by(() => {
    const opts: SelectDropdownOption[] = tabs.map((tab) => ({
      value: tab.id,
      label: tab.label,
      disabled: tab.disabled,
      indicator: tab.indicator,
    }));
    if (effectiveActive === "") opts.unshift({ value: "", label: noCurrentLabel, disabled: true });
    return opts;
  });

  function select(id: string): void {
    active = id;
    onchange?.(id);
  }

  // Auto-collapse by measurement, not by breakpoint: a hidden probe always
  // renders the full tab row, and the tabs collapse into a SelectDropdown
  // whenever that row would not fit next to the side regions.
  //
  // Snippets are allowed to shrink when `collapsed` flips (the documented
  // bind:collapsed pattern), which could otherwise oscillate: collapsing
  // frees width, the shrunken bar measures as fitting, re-expands, and so
  // on. `expandUsed` breaks the loop — it freezes the side-region footprint
  // the *expanded* content needed at the moment of collapse, and
  // re-expansion requires the bar to fit that plus the CURRENT probe width.
  // The probe never changes with collapse state, so tab/label changes made
  // while collapsed still raise or lower the requirement correctly.
  let expandUsed = 0;

  function measure(): void {
    if (!barEl || !probeEl || tabs.length === 0) return;
    const styles = getComputedStyle(barEl);
    const gap = Number.parseFloat(styles.columnGap) || 0;
    let used = Number.parseFloat(styles.paddingLeft) + Number.parseFloat(styles.paddingRight);
    let regions = 1;
    for (const el of [leftEl, rightEl]) {
      if (el) {
        used += el.offsetWidth;
        regions += 1;
      }
    }
    if (searchEl) {
      // A flexible search region's rendered width is whatever slack it
      // absorbed — charging that would collapse the tabs unconditionally.
      // Charge its declared minimum instead: the width it must keep.
      used += searchMin ?? searchEl.offsetWidth;
      // The flexible region keeps a fixed gap from the tabs; charge it too.
      if (searchMin != null) {
        used += Number.parseFloat(getComputedStyle(searchEl).marginInlineStart) || 0;
      }
      regions += 1;
    }
    used += gap * (regions - 1);
    if (!collapsed) {
      if (used + probeEl.offsetWidth > barEl.clientWidth) {
        expandUsed = used;
        collapsed = true;
      }
    } else if (barEl.clientWidth >= expandUsed + probeEl.offsetWidth) {
      collapsed = false;
    }
  }

  // A searchMinWidth change (e.g. lowered on collapse) shifts the collapse
  // math without necessarily resizing anything the observer watches.
  $effect(() => {
    void searchMin;
    untrack(() => measure());
  });

  $effect(() => {
    if (!barEl || tabs.length === 0) return;
    const observer = new ResizeObserver(() => measure());
    observer.observe(barEl);
    for (const el of [probeEl, leftEl, searchEl, rightEl]) {
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  });
</script>

<!-- Tab status dot. With a title it's role="img" so the label joins the tab
     button's accessible name; without one it's decorative and hidden. -->
{#snippet indicatorDot(indicator: TopBarTabIndicator)}
  <span
    class="kit-top-bar__tab-dot"
    data-kit-tone={indicator.tone && indicator.tone !== "neutral" ? indicator.tone : undefined}
    title={indicator.title}
    role={indicator.title ? "img" : undefined}
    aria-label={indicator.title}
    aria-hidden={indicator.title ? undefined : true}
  ></span>
{/snippet}

<!-- Tab label. The current tab is set at the selected weight, which is
     wider. The ::after copy of the label, from data-label, is laid out at
     that weight with no height, so every tab is already as wide as it
     would be when current and no tab moves when the current one changes.
     The probe renders the same label, so it measures the same widths. -->
{#snippet tabLabel(label: string)}
  <span class="kit-top-bar__tab-label" data-label={label}>{label}</span>
{/snippet}

<header class={["kit-top-bar", compact && "kit-top-bar--compact", className]} bind:this={barEl}>
  {#if left}
    <div class="kit-top-bar__left" bind:this={leftEl}>
      {@render left()}
    </div>
  {/if}

  {#if tabs.length > 0}
    <!-- Centering only applies to the expanded tab group, and only when the
         search slot isn't the flexible middle (search owns the slack when
         present). The collapsed dropdown packs next to the left region — a
         lone centered select floats oddly in the empty middle. -->
    <nav
      class="kit-top-bar__nav"
      class:kit-top-bar__nav--center={centerTabs && !collapsed && !search}
      aria-label={ariaLabel}
    >
      {#if collapsed}
        <SelectDropdown
          class="kit-top-bar__nav-select"
          value={effectiveActive}
          {options}
          onchange={select}
          title={ariaLabel}
          disabled={allDisabled}
        />
      {:else}
        <div class="kit-top-bar__tabs">
          {#each tabs as tab (tab.id)}
            <button
              type="button"
              class="kit-top-bar__tab kit-control-states"
              class:active={tab.id === effectiveActive}
              disabled={tab.disabled}
              aria-current={tab.id === effectiveActive ? "page" : undefined}
              onclick={() => select(tab.id)}
            >
              {@render tabLabel(tab.label)}
              {#if tab.indicator}
                {@render indicatorDot(tab.indicator)}
              {/if}
            </button>
          {/each}
        </div>
      {/if}
      <!-- Measurement probe: the full tab row, never collapsed. Indicators
           render here too so they count toward the collapse math. The
           clipping frame keeps the probe, which is wider than the bar
           whenever the tabs collapse, out of every ancestor's scrollable
           overflow. -->
      <div class="kit-top-bar__probe-frame" aria-hidden="true">
        <div class="kit-top-bar__probe" bind:this={probeEl}>
          {#each tabs as tab (tab.id)}
            <span class="kit-top-bar__tab">
              {@render tabLabel(tab.label)}
              {#if tab.indicator}
                {@render indicatorDot(tab.indicator)}
              {/if}
            </span>
          {/each}
        </div>
      </div>
    </nav>
  {/if}

  {#if search}
    <div
      class="kit-top-bar__search"
      class:kit-top-bar__search--flexible={searchMin != null}
      style:min-width={searchMin != null ? `${searchMin}px` : undefined}
      bind:this={searchEl}
    >
      {@render search()}
    </div>
  {/if}

  {#if right}
    <div
      class="kit-top-bar__right"
      class:kit-top-bar__right--after-search={search != null}
      bind:this={rightEl}
    >
      {@render right()}
    </div>
  {/if}
</header>

<style>
  .kit-top-bar {
    box-sizing: border-box;
    position: relative;
    height: var(--header-height, 44px);
    display: flex;
    align-items: center;
    gap: var(--space-4);
    padding: 0 var(--space-5);
    background: var(--bg-surface);
    border-bottom: 1px solid var(--border-default);
    flex-shrink: 0;
    min-width: 0;
  }

  /* Side regions never shrink — tabs collapse first, so whatever the app
   * puts left/right keeps its space. */
  .kit-top-bar__left {
    display: flex;
    align-items: center;
    gap: var(--space-4);
    flex-shrink: 0;
    min-width: 0;
  }

  .kit-top-bar__right {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    margin-left: auto;
    flex-shrink: 0;
  }

  /* With a search region present its own auto margins center it; right's
   * auto margin would otherwise compete for the same slack and pull the
   * search off-center. (Class toggle rather than :has() so the rule works
   * in older embedded WebViews too.) */
  .kit-top-bar__right--after-search {
    margin-left: 0;
  }

  .kit-top-bar__nav {
    display: flex;
    align-items: center;
    min-width: 0;
  }

  /* The collapsed dropdown shrinks with its slot and ellipsizes; with
   * SelectDropdown's 150px floor it would paint over the search and right
   * regions and take their taps. Its automatic minimum keeps the chevron,
   * so the dropdown stays visible and tappable in the tightest bar. */
  .kit-top-bar__nav :global(.kit-top-bar__nav-select) {
    min-width: auto;
  }

  /* On phones the collapsed dropdown is as wide as its current label, not
   * its longest option. It has no minimum label width: in a short bar that
   * would push it over its neighbours. */
  @media (max-width: 640px) {
    .kit-top-bar__nav :global(.kit-top-bar__nav-select .kit-select-dropdown__value-box::after) {
      content: none;
    }
  }

  /* "Centered" means centered in the free space between the reserved
   * regions: the nav takes all remaining width and centers its content.
   * (Competing auto margins would split the space unevenly instead.) */
  .kit-top-bar__nav--center {
    flex: 1 1 0;
    justify-content: center;
  }

  /* Centered search slot; wins the flexible space when present. */
  .kit-top-bar__search {
    display: flex;
    justify-content: center;
    flex: 0 1 auto;
    margin-inline: auto;
    min-width: 0;
  }

  /* searchMinWidth mode: the region itself is the flexible middle, so
   * full-width search content (FitStages etc.) has a definite width to
   * fill. min-width comes from the prop via inline style. */
  .kit-top-bar__search--flexible {
    flex: 1 1 0;
    margin-inline: 0;
  }

  /* The bar's 8px gap made the tab strip and a search field beside it read
   * as one control; the flexible search keeps a wider gap from the tabs. */
  .kit-top-bar__nav + .kit-top-bar__search--flexible {
    margin-inline-start: var(--space-6);
  }

  .kit-top-bar__tabs {
    display: flex;
    align-items: center;
    gap: 2px;
    background: var(--bg-inset);
    border-radius: var(--radius-md);
    padding: 2px;
  }

  .kit-top-bar__tab {
    display: inline-flex;
    align-items: center;
    gap: var(--space-3);
    padding: 4px 14px;
    border: 0;
    background: transparent;
    border-radius: calc(var(--radius-md) - 2px);
    font-family: inherit;
    font-size: var(--font-size-md);
    font-weight: var(--font-weight-medium, 500);
    line-height: 1.4;
    color: var(--text-secondary);
    cursor: pointer;
    white-space: nowrap;
    transition:
      background var(--transition-fast) var(--transition-ease, ease),
      color var(--transition-fast) var(--transition-ease, ease);
  }

  .kit-top-bar__tab:hover:not(:disabled) {
    color: var(--text-primary);
    background: var(--bg-surface-hover);
  }

  .kit-top-bar__tab.active {
    background: var(--selected-strong-bg);
    color: var(--text-primary);
    font-weight: var(--selected-strong-weight);
    box-shadow: var(--shadow-raised, var(--selected-strong-edge));
  }

  .kit-top-bar__tab-label {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
  }

  /* The hidden copy that reserves the selected-weight width. The second
   * content declaration gives it empty alternative text, so it never
   * joins the tab's accessible name; a browser without that syntax keeps
   * the first, where visibility: hidden does the same job. */
  .kit-top-bar__tab-label::after {
    content: attr(data-label);
    content: attr(data-label) / "";
    height: 0;
    overflow: hidden;
    visibility: hidden;
    font-weight: var(--selected-strong-weight);
    user-select: none;
    pointer-events: none;
  }

  .kit-top-bar--compact .kit-top-bar__tab {
    padding: 3px 9px;
    font-size: var(--font-size-sm);
    font-weight: 400;
    color: var(--text-muted);
  }

  .kit-top-bar--compact .kit-top-bar__tab:hover:not(:disabled),
  .kit-top-bar--compact .kit-top-bar__tab.active {
    color: var(--text-primary);
  }

  .kit-top-bar--compact .kit-top-bar__tab.active {
    font-weight: var(--selected-strong-weight);
  }

  .kit-top-bar__tab:disabled {
    opacity: var(--opacity-disabled);
    cursor: default;
  }

  /* Neutral (tone-less) dots fall back to muted; data-kit-tone resolves
   * --kit-tone for the semantic tones via the shared theme map. */
  .kit-top-bar__tab-dot {
    width: 6px;
    height: 6px;
    border-radius: var(--radius-dot, 50%);
    background: var(--kit-tone, var(--text-muted));
    flex-shrink: 0;
  }

  /* Covers the bar and clips: hidden content still counts toward an
   * ancestor's scrollable overflow, so an unclipped probe would give a
   * phone-width page sideways scroll whenever the tabs collapse. */
  .kit-top-bar__probe-frame {
    position: absolute;
    inset: 0;
    overflow: hidden;
    visibility: hidden;
    pointer-events: none;
  }

  /* max-content so the frame never narrows the row the collapse math
   * measures. */
  .kit-top-bar__probe {
    position: absolute;
    top: 0;
    left: 0;
    width: max-content;
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 2px;
  }

  @media (forced-colors: active) {
    .kit-top-bar__tabs {
      border: 1px solid ButtonBorder;
    }

    .kit-top-bar__tab.active,
    .kit-top-bar__tab.active:hover:not(:disabled),
    .kit-top-bar--compact .kit-top-bar__tab.active {
      forced-color-adjust: none;
      background: SelectedItem;
      color: SelectedItemText;
      box-shadow: none;
    }

    .kit-top-bar__tab:disabled {
      opacity: 1;
      color: GrayText;
    }

    .kit-top-bar__tab-dot {
      forced-color-adjust: none;
      background: CanvasText;
      border: 1px solid CanvasText;
    }

    .kit-top-bar__tab.active .kit-top-bar__tab-dot {
      background: SelectedItemText;
      border-color: SelectedItemText;
    }
  }
</style>

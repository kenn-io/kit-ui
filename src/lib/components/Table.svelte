<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLTableAttributes } from "svelte/elements";
  import { overlayScrollbars } from "../utils/overlay-scrollbars.js";
  import { scrollerOf } from "./virtual.js";

  /** Other attributes, such as `id`, `role`, `aria-*`, and event handlers, go
   * to the <table>. */
  interface BaseProps extends Omit<HTMLTableAttributes, "class" | "children"> {
    /** Body rows — <tr> elements. With `bare`, everything inside the <table>. */
    children: Snippet;
    ariaLabel?: string;
    /** Opts this table out of sorting. Every other table must sort:
     * kit-ui-check's `unsorted-table-header` rule requires sortable headers
     * unless this is set. */
    unsorted?: boolean;
    class?: string;
  }

  type Props = BaseProps &
    (
      | {
          /** Header cells — <TableHeaderCell> (or <th>) elements. */
          header: Snippet;
          /** What scrolls the rows: the table's own wrapper (give it a bounded
           * height), or the page or panel the table sits in. */
          scroll?: "self" | "page";
          /** Keep the header visible while the body scrolls. */
          stickyHeader?: boolean;
          /** Stripe even rows. */
          zebra?: boolean;
          bare?: false;
        }
      | {
          /** Render only a plain <table> carrying `class` and `ariaLabel`, so
           * `children` can hold its own <thead>, several <tbody> groups or a
           * <colgroup>. kit-ui's table styles do not apply. */
          bare: true;
          header?: undefined;
          scroll?: undefined;
          stickyHeader?: undefined;
          zebra?: undefined;
        }
    );

  let {
    header = undefined,
    children,
    scroll = "self",
    stickyHeader = true,
    zebra = true,
    ariaLabel = undefined,
    bare = false,
    class: className = "",
    unsorted: _unsorted = false,
    ...rest
  }: Props = $props();

  let wrapperEl = $state<HTMLDivElement>();
  let tableEl = $state<HTMLTableElement>();
  let scrolled = $state(false);
  let wide = $state(false);

  // Rows pass under the header once it leaves the table's top edge,
  // whichever container scrolled it there.
  function watchHeader(viewport: HTMLDivElement) {
    const table = viewport.firstElementChild as HTMLTableElement;
    const head = table.tHead;
    const scroller = scroll === "self" ? viewport : scrollerOf(viewport);
    const target: HTMLElement | Window = scroller === document.scrollingElement ? window : scroller;
    const stuck = () => {
      if (head)
        scrolled = head.getBoundingClientRect().top > table.getBoundingClientRect().top + 0.5;
    };
    stuck();
    target.addEventListener("scroll", stuck, { passive: true });
    return () => target.removeEventListener("scroll", stuck);
  }

  // A page-scrolled wrapper clips without scrolling, so it does not capture
  // the sticky header. Only a table wider than the wrapper (a narrow screen)
  // makes the inner viewport scroll sideways, which gives up sticking to the
  // page while keeping border-radius and box-shadow on the outer frame.
  function fitWidth(viewport: HTMLDivElement) {
    // Environments without layout (jsdom) have no ResizeObserver.
    if (scroll === "self" || typeof ResizeObserver === "undefined") return;
    const table = viewport.firstElementChild as HTMLTableElement;
    // The clip edge is the padding box, and the table starts after the left
    // padding, so it is clipped once it reaches past the right edge.
    const check = () => {
      const left = parseFloat(getComputedStyle(viewport).paddingLeft) || 0;
      wide = left + table.offsetWidth > viewport.clientWidth + 1;
    };
    check();
    // Switching overflow resizes what is observed, so the check waits a
    // frame instead of looping inside the observer callback.
    let frame = 0;
    const observer = new ResizeObserver(() => {
      if (frame === 0)
        frame = requestAnimationFrame(() => {
          frame = 0;
          check();
        });
    });
    observer.observe(viewport);
    observer.observe(table);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }
</script>

{#if bare}
  <table {...rest} class={className || undefined} aria-label={ariaLabel}>
    {@render children()}
  </table>
{:else}
  <div
    bind:this={wrapperEl}
    class={["kit-table-wrapper", className]}
    class:kit-table-wrapper--page={scroll === "page"}
    class:kit-table-wrapper--wide={scroll === "page" && wide}
  >
    <div
      class="kit-table-viewport"
      {@attach watchHeader}
      {@attach fitWidth}
      {@attach scroll === "self"
        ? overlayScrollbars({
            axis: "both",
            host: wrapperEl,
            insetTop: stickyHeader ? (tableEl?.tHead ?? null) : 0,
          })
        : wide
          ? overlayScrollbars({
              axis: "x",
              host: wrapperEl,
            })
          : undefined}
    >
      <table
        {...rest}
        bind:this={tableEl}
        class="kit-table"
        class:kit-table--zebra={zebra}
        class:kit-table--sticky={stickyHeader}
        class:kit-table--scrolled={scrolled}
        aria-label={ariaLabel}
      >
        <thead>
          <tr>
            {@render header?.()}
          </tr>
        </thead>
        <tbody>
          {@render children()}
        </tbody>
      </table>
    </div>
  </div>
{/if}

<style>
  /* Outer non-scrolling frame owns border-radius, box-shadow, and clipping;
   * the inner viewport scrolls with zero scrollbar gutter so the table spans
   * 100% of the frame width edge to edge. min-width: 0 lets the frame shrink
   * in a flex row so a wide table overflows and scrolls inside it. */
  .kit-table-wrapper {
    position: relative;
    display: flex;
    flex-direction: column;
    flex: 1;
    min-width: 0;
    min-height: 0;
    overflow: clip;
    box-shadow: var(--shadow-panel, none);
  }

  /* Zero specificity, so a caller's own border replaces the theme edge. */
  :where(.kit-table-wrapper) {
    border: var(--table-outline, 0);
  }

  .kit-table-viewport {
    flex: 1 1 auto;
    width: 100%;
    min-width: 0;
    min-height: 0;
    overflow: auto;
  }

  /* A list end sizes its status to the part in view. Only tables with one
   * become inline-size containers, so other tables keep their own width
   * in boxes that fit their content. */
  .kit-table-wrapper:not(.kit-table-wrapper--page)
    > .kit-table-viewport:has(:global(.kit-list-end)),
  .kit-table-wrapper--wide > .kit-table-viewport:has(:global(.kit-list-end)) {
    container-type: inline-size;
  }

  /* A page-scrolled wrapper keeps the table's full height: in a bounded
   * flex column it would otherwise shrink and hide the rows below. An
   * explicit max-content holds even while a wide table makes the inner
   * viewport scroll sideways, where an automatic minimum would drop to zero. */
  .kit-table-wrapper--page {
    min-height: max-content;
  }

  .kit-table-wrapper--page > .kit-table-viewport {
    overflow: clip;
  }

  .kit-table-wrapper--wide > .kit-table-viewport {
    overflow: auto;
  }

  .kit-table {
    width: 100%;
    border-collapse: collapse;
    table-layout: auto;
  }

  /* A table that takes focus, as a keyboard grid does, draws its ring inside
   * the wrapper, which clips anything past its edge. */
  .kit-table:focus-visible {
    outline-offset: -2px;
  }

  .kit-table--sticky thead {
    position: sticky;
    top: 0;
    z-index: 1;
  }

  /* A sticky header creates a z-index: 1 stacking context that would trap an
   * open header tooltip or popover behind tbody layers and overlay scrollbars
   * (z-index: 3). Lift the header while an overlay is open inside it. */
  .kit-table--sticky thead:has(:global(.kit-tooltip), :global(.kit-popover-card)) {
    z-index: var(--z-tooltip);
  }

  /* A header stuck to a padded page scroller would stop below the padding,
   * with rows showing above it; the app offsets that padding. */
  .kit-table-wrapper--page > .kit-table-viewport > .kit-table--sticky thead {
    top: var(--kit-table-sticky-top, 0);
  }

  /* Rows scrolled beneath the stuck header pass under its shadow. */
  .kit-table--sticky.kit-table--scrolled thead {
    box-shadow: var(--shadow-raised, none);
  }

  /* A text cell drops by --row-text-offset, which centers its first
   * line on a control in the same row; a cell that starts with a control
   * takes the plain row padding, and a small control drops by half the
   * difference to center on the full-height ones. A text cell's bottom
   * padding matches its top, so a wrapped cell isn't bottom-heavy and a
   * one-line row stays the control's height plus two row pads. The offset
   * resolves in the cell, so it follows a --control-height set anywhere
   * above the table, and a row with a large control centers on that one. A
   * row with no control sets it to 0, so it keeps the plain row padding. A
   * cell that holds an app's own control marks its wrapper `kit-row-control`
   * to count as one. */
  .kit-table :global(tbody td) {
    padding: calc(
        var(--row-pad-block) +
          var(
            --row-text-offset,
            max(0px, (var(--kit-control-height, var(--control-height)) - 1lh) / 2)
          )
      )
      var(--row-pad-inline);
    font-size: var(--font-size-sm);
    color: var(--text-secondary);
    border-bottom: 1px solid var(--edge-divider, var(--border-muted));
  }

  .kit-table
    :global(
      tbody
        td:has(
          > :first-child:is(
              .kit-button,
              .kit-icon-button,
              .kit-select-dropdown,
              .kit-text-input,
              .kit-menu__trigger,
              .kit-filter-dropdown,
              .kit-typeahead,
              .kit-copy-btn,
              .kit-date-range-picker,
              .kit-date-picker,
              .kit-row-control
            ),
          > :first-child:not(.kit-button, .kit-icon-button)
            > :first-child:is(
              .kit-button,
              .kit-icon-button,
              .kit-select-dropdown,
              .kit-text-input,
              .kit-menu__trigger,
              .kit-filter-dropdown,
              .kit-typeahead,
              .kit-copy-btn,
              .kit-date-range-picker,
              .kit-date-picker,
              .kit-row-control
            ),
          > :first-child:not(.kit-button, .kit-icon-button)
            > :first-child:not(.kit-button, .kit-icon-button)
            > :first-child:is(
              .kit-button,
              .kit-icon-button,
              .kit-select-dropdown,
              .kit-text-input,
              .kit-menu__trigger,
              .kit-filter-dropdown,
              .kit-typeahead,
              .kit-copy-btn,
              .kit-date-range-picker,
              .kit-date-picker,
              .kit-row-control
            )
        )
    ) {
    /* A full-height control drops by however far the row's text offset
     * exceeds its own, so it centers on the text of a large-control row. */
    padding-block: calc(
      var(--row-pad-block) +
        max(
          0px,
          var(
              --row-text-offset,
              max(0px, (var(--kit-control-height, var(--control-height)) - 1lh) / 2)
            ) -
            max(0px, (var(--kit-control-height, var(--control-height)) - 1lh) / 2)
        )
    );
  }

  .kit-table
    :global(
      tbody
        td:has(
          > :nth-child(n):is(.kit-button--lg, .kit-text-input--lg),
          > :first-child:not(.kit-button, .kit-icon-button)
            > :nth-child(n):is(.kit-button--lg, .kit-text-input--lg),
          > :first-child:not(.kit-button, .kit-icon-button)
            > :first-child:not(.kit-button, .kit-icon-button)
            > :nth-child(n):is(.kit-button--lg, .kit-text-input--lg)
        )
    ) {
    /* A large control anywhere in the cell's group sets its padding. */
    padding-block: var(--row-pad-block);
  }

  .kit-table
    :global(
      tbody
        td:has(
          > :first-child:is(.kit-button--sm, .kit-icon-button--sm, .kit-text-input--sm),
          > :first-child:not(.kit-button, .kit-icon-button)
            > :first-child:is(.kit-button--sm, .kit-icon-button--sm, .kit-text-input--sm),
          > :first-child:not(.kit-button, .kit-icon-button)
            > :first-child:not(.kit-button, .kit-icon-button)
            > :first-child:is(.kit-button--sm, .kit-icon-button--sm, .kit-text-input--sm)
        ):not(
          :has(
            .kit-row-control,
            :is(.kit-button, .kit-icon-button, .kit-text-input):not(
              .kit-button--sm,
              .kit-icon-button--sm,
              .kit-text-input--sm
            ),
            .kit-select-dropdown,
            .kit-typeahead,
            .kit-copy-btn,
            .kit-menu__trigger,
            .kit-date-range-picker,
            .kit-date-picker
          )
        )
    ) {
    /* A small control drops by the row's text offset plus half the gap
     * between one line and its own height, so it centers on the row's text
     * in a large-control row or under a scoped control height too. A cell
     * that also holds a taller control, or a full-height row control
     * (kit-row-control) around the small one, pads for that one instead. */
    padding-block: calc(
      var(--row-pad-block) +
        max(
          0px,
          var(
              --row-text-offset,
              max(0px, (var(--kit-control-height, var(--control-height)) - 1lh) / 2)
            ) +
            (1lh - var(--control-height-sm)) / 2
        )
    );
  }

  .kit-table
    :global(
      tbody
        td:has(
          > :first-child.kit-filter-dropdown,
          > :first-child:not(.kit-button, .kit-icon-button) > :first-child.kit-filter-dropdown,
          > :first-child:not(.kit-button, .kit-icon-button)
            > :first-child:not(.kit-button, .kit-icon-button)
            > :first-child.kit-filter-dropdown
        ):not(
          :has(
            .kit-row-control,
            :is(.kit-button, .kit-icon-button, .kit-text-input):not(
              .kit-button--sm,
              .kit-icon-button--sm,
              .kit-text-input--sm
            ),
            .kit-select-dropdown,
            .kit-typeahead,
            .kit-copy-btn,
            .kit-menu__trigger,
            .kit-date-range-picker,
            .kit-date-picker
          )
        )
    ) {
    /* A FilterDropdown is small by default but follows a group's
     * --kit-control-height, so it drops by the row's text offset plus half
     * the gap between one line and its own height. */
    padding-block: calc(
      var(--row-pad-block) +
        max(
          0px,
          var(
              --row-text-offset,
              max(0px, (var(--kit-control-height, var(--control-height)) - 1lh) / 2)
            ) +
            (1lh - var(--kit-control-height, var(--control-height-sm))) / 2
        )
    );
  }

  .kit-table
    :global(
      tbody
        > tr:not(
          :has(
            .kit-button,
            .kit-icon-button,
            .kit-select-dropdown,
            .kit-text-input,
            .kit-menu__trigger,
            .kit-filter-dropdown,
            .kit-typeahead,
            .kit-copy-btn,
            .kit-date-range-picker,
            .kit-date-picker,
            .kit-row-control
          )
        )
    ) {
    --row-text-offset: 0px;
  }

  /* A copy button in a row takes the control height, so it centers on the
   * row's text like the other controls. */
  .kit-table :global(tbody .kit-copy-btn) {
    width: var(--kit-control-height, var(--control-height));
    height: var(--kit-control-height, var(--control-height));
  }

  /* In a row with controls, cells read from the top, so a cell that wraps
   * starts on the row's first line, level with the controls. Rows without
   * one keep the table's own alignment. */
  .kit-table
    :global(
      tbody
        > tr:where(
          :has(
            .kit-button,
            .kit-icon-button,
            .kit-select-dropdown,
            .kit-text-input,
            .kit-menu__trigger,
            .kit-filter-dropdown,
            .kit-typeahead,
            .kit-copy-btn,
            .kit-date-range-picker,
            .kit-date-picker,
            .kit-row-control
          )
        )
        > td
    ) {
    vertical-align: top;
  }

  .kit-table :global(tbody > tr:has(.kit-button--lg, .kit-text-input--lg)) {
    --row-text-offset: max(0px, (var(--control-height-lg) - 1lh) / 2);
  }

  /* A lone checkbox centers its 16px box on the cell's first text line
   * instead of riding the line's baseline. */
  .kit-table :global(tbody td > .kit-checkbox:only-child) {
    display: flex;
    width: max-content;
    margin-block: calc((1lh - 16px) / 2);
  }

  /* Stripes tint toward the text color, so they read as a faint band in
   * every theme. The inset surface would match a neutral chip's fill and,
   * in dark themes, sink striped rows below the card. */
  .kit-table--zebra :global(tbody tr:nth-child(even):not(:where([data-kit-active]))) {
    background: color-mix(in srgb, var(--text-primary) 3%, transparent);
  }

  .kit-table :global(tbody tr:hover:not(:where([data-kit-active]))) {
    background: var(--bg-surface-hover);
  }
</style>

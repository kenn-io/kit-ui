# VirtualTable

A [Table](table.md) for long row sets. Only the rows on screen, plus
`overscan` rows on each side, are in the DOM; spacer rows stand in for the
rest, so the scrollbar still measures the whole table. Use it when a table
can grow past a few hundred rows; below that, a plain `Table` is simpler.

It stays a real `<table>`: sortable headers, zebra stripes, hover, sticky
header, and links or buttons inside cells behave as they do in `Table`.
Use [VirtualList](virtual-list.md) instead for a keyboard-navigated list
whose rows are options, not cells.

```svelte
<script lang="ts">
  import { TableHeaderCell, TableSort, VirtualTable } from "@kenn-io/kit-ui";

  let { reviews }: { reviews: Review[] } = $props();

  const sorter = new TableSort<Review>(
    { project: (r) => r.project, completed: (r) => r.completedAt },
    { key: "completed", direction: "desc" },
  );
</script>

<VirtualTable items={sorter.sort(reviews)} rowKey={(r) => r.id} aria-label="Reviews">
  {#snippet header()}
    <TableHeaderCell label="Project" sort={sorter} column="project" />
    <TableHeaderCell label="Completed" sort={sorter} column="completed" />
  {/snippet}
  {#snippet row(review)}
    <tr>
      <td><a href="#/reviews/{review.id}">{review.project}</a></td>
      <td>{review.completedAt}</td>
    </tr>
  {/snippet}
</VirtualTable>
```

## Props

| Prop                | Type                                      | Default                    | Notes                                                                                                                                                                                                                                                                         |
| ------------------- | ----------------------------------------- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `items`             | `T[]`                                     | required                   | Every row's data, in display order                                                                                                                                                                                                                                            |
| `header`            | `Snippet`                                 | required                   | `<TableHeaderCell>` elements, as in `Table`                                                                                                                                                                                                                                   |
| `row`               | `Snippet<[T, number, boolean]>`           | required                   | `(item, index, active)`; renders exactly one `<tr>`. `active` is true for a [grid](#keyboard-grid)'s active row                                                                                                                                                               |
| `rowKey`            | `(item: T, index: number) => unknown`     | index                      | Stable row identity: keys the rendered rows and the measured heights, so heights survive inserts, removals, reorders, and appends                                                                                                                                             |
| `empty`             | `Snippet`                                 | —                          | A `<tr>` shown when `items` is empty; a window scrolled out of view shows no rows instead                                                                                                                                                                                     |
| `scroll`            | `"self" \| "page"`                        | `"self"`                   | What scrolls the rows, as on `Table`                                                                                                                                                                                                                                          |
| `scrollElement`     | `() => HTMLElement \| null`               | nearest scrolling ancestor | With `scroll="page"`, the element that scrolls the table                                                                                                                                                                                                                      |
| `estimateRowHeight` | `number`                                  | `36`                       | Height in px of rows not yet rendered. Set it near the real row height: it sizes the scrollbar and places unmeasured rows. The window follows measured heights one frame later, so an estimate far above the real height, with little overscan, can show a gap for that frame |
| `overscan`          | `number`                                  | `8`                        | Rows rendered beyond each edge of the visible area. They also cover the frame before the window follows newly measured heights. With `ListEnd`, more overscan rows let loading start earlier; zero starts loading when the end enters view                                    |
| `stickyHeader`      | `boolean`                                 | `true`                     | As on `Table`                                                                                                                                                                                                                                                                 |
| `zebra`             | `boolean`                                 | `true`                     | As on `Table`; stripes follow the row index, not the rendered position                                                                                                                                                                                                        |
| `unsorted`          | `boolean`                                 | `false`                    | As on `Table`; kit-ui-check reads it on `VirtualTable` too                                                                                                                                                                                                                    |
| `fitColumn`         | `(column: number) => number \| undefined` | —                          | Content width in px for fitting a column; undefined measures sampled rows                                                                                                                                                                                                     |
| `oncolumnresize`    | `(change: ColumnResize) => void`          | —                          | A person set a column's width (drag or arrow key that changed it, or a fit): `{ column, index, width }`. Automatic sizing never calls it                                                                                                                                      |
| `grid`              | `boolean`                                 | `false`                    | Make the table an ARIA grid with an active row ([Keyboard grid](#keyboard-grid))                                                                                                                                                                                              |
| `activeIndex`       | `number` (bindable)                       | `-1`                       | With `grid`, the active row's index; -1 for none. Setting it does not scroll; `moveTo` does                                                                                                                                                                                   |
| `onactivate`        | `(item: T, index: number) => void`        | —                          | With `grid`, Enter on the active row                                                                                                                                                                                                                                          |
| `onkeydown`         | `KeyboardEventHandler<HTMLTableElement>`  | —                          | Runs before the grid's own keys while the table itself has focus; call `preventDefault()` to handle a key yourself. Controls in the header and rows keep their own keys                                                                                                       |
| `onrangechange`     | `(start: number, end: number) => void`    | —                          | The rendered rows changed: rows `start` up to, not including, `end`, overscan included. Use it to load the next page as the end nears, or to fetch details for the rows on screen                                                                                             |
| `rowHeight`         | `number`                                  | —                          | Every row's height in px, when the app fixes it (one-line rows). Rows are not measured, and the window is exact. Style the rows to that height                                                                                                                                |
| `rowCount`          | `number`                                  | `items.length`             | How many rows the whole list has when `items` holds only those loaded so far; -1 when unknown. Sets `aria-rowcount`                                                                                                                                                           |
| `scroller`          | `HTMLElement` (bindable, read only)       | —                          | The element that scrolls the rows: the table's own wrapper, or with `scroll="page"` the page's scroller. Bind it to read and restore a scroll position of your own                                                                                                            |
| `class`             | `string`                                  | `""`                       | Applied to the scroll wrapper                                                                                                                                                                                                                                                 |

Use `class` for styling so the visible table and its measuring copy share
the same styles. `VirtualTable` rejects the `style` prop and ignores it at
runtime. Other attributes, such as `aria-label` (the table's name), `id`,
`aria-busy`, and event handlers, go to the `<table>`.

## Keyboard grid

A table of rows people move through and open, such as a message list, sets
`grid`. The table becomes an ARIA grid that is a single Tab stop and keeps an
active row, which `aria-activedescendant` names:

| Key                     | Rows                                                                  | Header                                                                |
| ----------------------- | --------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Down, Up                | Next or previous row; Up from the first row moves focus to the header | Down returns focus to the active row                                  |
| Page Down, Page Up      | By the rows that fit in view                                          | —                                                                     |
| Home, End               | First or last row                                                     | First or last column                                                  |
| Left, Right             | —                                                                     | Previous or next column                                               |
| Enter                   | `onactivate` for the active row                                       | Activates the column's control (Space too); Shift+Enter fits a column |
| Shift+Left, Shift+Right | —                                                                     | Resizes the column by 24px                                            |

A key moves the active row and scrolls it into view below the sticky header.
Pressing a row makes it active and focuses the table without scrolling, so
the row stays under the pointer for the click; controls in the row keep their
own pointer. Header sort buttons and resize handles leave the Tab order,
since the arrow keys reach them.

For a custom header with a text field, textarea, or select, arrow to the
header cell and press Enter to focus the control, or click it directly.
The control keeps its editing and selection keys. Escape returns focus to
the header for navigation and resizing without changing the value. Set
`tabindex="-1"` on the control to keep the grid a single Tab stop.

```svelte
<VirtualTable
  bind:this={table}
  items={messages}
  rowKey={(m) => m.id}
  grid
  bind:activeIndex
  rowHeight={36}
  rowCount={total}
  aria-label="Messages"
  onactivate={(message) => open(message)}
  onkeydown={(event) => {
    if (event.key === "j") {
      event.preventDefault();
      table.moveTo(activeIndex + 1);
    }
  }}
  onrangechange={(start, end) => {
    if (end >= messages.length - 20) loadMore();
  }}
>
  {#snippet header()}…{/snippet}
  {#snippet row(message, index, active)}
    <tr class:unread={!message.read}>
      …
    </tr>
  {/snippet}
</VirtualTable>
```

- While the table itself has focus, `onkeydown` runs before the grid's row
  keys. Call `preventDefault()` to replace a key, as an app does to load the
  next page before moving past its last loaded row, or to add keys such as j
  and k with `moveTo`. Interactive controls in the header and rows keep their
  own focus and keys, so Space on a header sort button sorts rather than
  acting on a row.
- Bind `scroller` to the element that scrolls the rows to read or restore a
  scroll position of your own.
- `activeIndex` is bindable. Setting it marks a row without scrolling, so an
  app restoring a scroll position keeps it; call `moveTo(index)` to also bring
  the row into view, and `focus()` to focus the table.
- `aria-activedescendant` names the active row only while it is rendered. A
  row scrolled out of the window is named again once a key or `moveTo` brings
  it back. Rows without an `id` get one.
- The active row carries `data-kit-active`; kit-ui tints it like a
  [VirtualList](virtual-list.md)'s active option. The `row` snippet's `active`
  argument styles the row in the app's own way. Header cells and controls use
  real focus and keep their native focus ring.
- A list that shrinks past the active row makes its last row active.
- Selecting several rows, and keys such as Space for selection, belong to
  the app's `onkeydown`.

## Scrolling

Like [TanStack Virtual](https://tanstack.com/virtual), VirtualTable follows
one scroll container you name and does not try to track every layout change
around it:

- **`scroll="self"` (default).** The table's wrapper scrolls; give it a
  bounded height. The header sticks to the wrapper.
- **`scroll="page"`.** The table grows to its full height and the page or
  panel around it scrolls: the nearest scrolling ancestor, the document, or
  the element `scrollElement` returns. The header sticks to the page; see
  [Table](table.md#scrolling-and-the-sticky-header) for the padding offset.

The visible rows are recomputed when that container scrolls or changes
size, when the window resizes, and when a rendered row changes height. The
table's position in the container is read each time, so content above it
that moved is picked up on the next scroll. After a layout change with no
scroll and no resize, such as content above the table collapsing, call
`refresh()` on the instance:

```svelte
<VirtualTable bind:this={table} scroll="page" …>…</VirtualTable>

<!-- after a card above the table closes -->
table.refresh();
```

Rows that resize above the view keep the content in place through the
browser's scroll anchoring, which current Chrome provides.

## Rows

- Each `row` renders exactly one `<tr>`. Every rendered row is observed and
  measured when it changes height, so rows may wrap or vary in height.
- With `rowKey`, measurements are kept by row key, so a row keeps its
  height when rows are inserted, removed, reordered, or appended around it.
  Opening a detail row below a row, or loading the next page, leaves every
  measured row where it was; only rows never rendered count at
  `estimateRowHeight`. Without `rowKey` they are kept per index for the
  current `items` array, and a new array re-measures rows as they render.
- Rows are numbered for assistive technology: the table gets
  `aria-rowcount` (all rows plus the header) and each rendered row its
  `aria-rowindex`.

## Column widths

Columns work as in [gpui-kit](https://github.com/longbridge/gpui-kit)'s
table: each column has a width, kept while the rows scroll and change, and
people resize it or fit it to its content.

- **Starting width.** A `TableHeaderCell` with `width` starts at that width.
  The others are measured in a hidden copy of the table holding the rows on
  screen and up to 50 rows sampled evenly across the list (first and last
  included). The copy sits in its own `<form>` and is removed before paint,
  so its copied form fields never join the app's form or radio groups.
- **Following the table's width.** When the table's box changes width (the
  window or a panel resizing), every column nobody resized or fitted is
  sized again for the new width: a header's `width` is read again, and the
  others are measured again. Columns a person resized or fitted keep their
  widths. Nothing is rebuilt, so measured row heights and the scroll
  position stay. A column nobody resized also follows its header's `width`
  when the app changes it. A table with no rows has nothing to measure: it
  shows the widths it has in the new box, the filling or last column taking
  the spare width, and sizes its columns for that box when rows return.
  Loaded fonts also remeasure automatic columns, keeping widths a person chose.
- **Resizing.** Each header cell's right edge has a 1px resize handle
  ([SplitResizeHandle](split-resize-handle.md) with `variant="column"`):
  drag it, or focus it and press the arrow keys. `resizable={false}` removes
  it. A column narrower than its label clips the label with an ellipsis.
  The handle's accessible name defaults to English "Resize the {label}
  column"; pass a translated `resizeLabel` on the header cell.
- **Fitting.** Double-click a handle, or press Enter on it, to fit the column
  to its content. VirtualTable measures the widest value in the copy's
  rows; `fitColumn(column)` can return the content width instead,
  from what the app knows about its data. The header cell's padding is added.
- **Limits.** `minWidth` (default 20) and `maxWidth` (default 1200) bound
  resizing and fitting, and a measured starting width.
- **Saving.** When a person sets a column's width, `oncolumnresize` reports
  `{ column, index, width }`: `column` is the header's `column` (or its
  label), `width` the new border-box width in px. It fires for a drag or
  arrow key that changed the width and for a fit; a click or drag that ends
  where it started, an arrow key at a limit, and automatic sizing report
  nothing. Keep just that column and pass it back as `width` to restore it:

  ```svelte
  <VirtualTable oncolumnresize={({ column, width }) => (kept[column] = width)} …>
    {#snippet header()}
      <TableHeaderCell label="File" column="file" width={kept.file} />
    {/snippet}
  </VirtualTable>
  ```

- **Filling.** When the widths add up to less than the table's box, the last
  column takes the rest. When they add up to more, the table scrolls
  sideways. To give the spare width to another column, such as a leading
  Name column, set `fill` on its `TableHeaderCell`; see
  [Filling column](#filling-column).

### Filling column

A `TableHeaderCell` with `fill` takes whatever width the other columns leave
in the table's box; several filling columns share it:

```svelte
<VirtualTable items={sorter.sort(files)} rowKey={(f) => f.id} aria-label="Files">
  {#snippet header()}
    <TableHeaderCell label="Name" sort={sorter} column="name" fill minWidth={160} />
    <TableHeaderCell label="Size" numeric sort={sorter} column="size" />
    <TableHeaderCell label="Modified" sort={sorter} column="modified" />
  {/snippet}
  {#snippet row(file)}
    <tr>
      <td>{file.name}</td>
      <td>{file.size}</td>
      <td>{file.modified}</td>
    </tr>
  {/snippet}
</VirtualTable>
```

- **Width.** The filling columns are as wide as the box minus the other
  columns, and each never narrower than its `minWidth`. Its `width` and `maxWidth`
  do not apply. When the other columns leave less than `minWidth`, the table
  is wider than its box and scrolls sideways.
- **The other columns.** They start at their content's width, measured as
  above, so the spare width goes to the filling column instead of being
  spread over every column. When those widths, each within the column's
  `minWidth` and `maxWidth`, are too wide for the box with the filling
  column at its `minWidth`, every column takes its share of the box
  instead, as without `fill`. A `width` on them still sets their
  starting width.
- **Resizing.** The filling column has no resize handle, so it cannot be
  resized or fitted. Resizing another column gives width to it or takes
  width from it, and a resize of the box widens or narrows it.
- **Changing it.** Setting `fill` on another column moves the spare width to
  that column right away. The column that gave it up starts at its content's
  width.
- **Saving.** `oncolumnresize` never names the filling column, since nobody
  resizes it. Keep the other columns' widths; the filling column follows.
- **Several columns.** Give each filling column a number, its share of the
  spare width, as `fr` tracks share a CSS grid (`fill` alone counts as 1).
  A column whose share would fall under its `minWidth` takes its
  `minWidth`, and the others share the rest:

  ```svelte
  <TableHeaderCell label="People" fill={1.2} minWidth={150} />
  <TableHeaderCell label="Subject" fill={1.5} minWidth={180} />
  <TableHeaderCell label="Excerpt" fill={2} minWidth={220} />
  ```

Widths are kept by the header's `column` (or its label), so hiding one
column keeps the others' widths. Text wider than its column wraps, breaking
inside a long word when it has to. Pinned header cells use border-box
sizing, so a width is the cell's whole width whatever the app's
`box-sizing`.

## Limits

- Rows off screen are not in the DOM: the browser's find-in-page does not
  see them, and Tab moves through rendered rows only (the page scrolls
  along as focus moves down, rendering the next rows).
- Focus inside a row is lost if that row is scrolled far enough away to
  unmount. A [grid](#keyboard-grid) keeps focus on the table, so it is not.

## Restoring a row

Bind the component instance and call `scrollToIndex(index, offset)` to place a row at an offset in pixels from the top of its scroll box. The table uses measured row heights and estimates for rows it has yet to measure. `placeList` repeats this step while measurements settle. Use it with `placeList` to restore a row outside the rendered window; see [ListEnd](list-end.md).

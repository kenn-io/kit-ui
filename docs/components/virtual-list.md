# VirtualList

Windowed list for long datasets (sessions, log lines, table rows): only the
visible slice plus `overscan` rows exist in the DOM. Fixed row height is the
fast path; omit `itemHeight` for variable-height rows, which are measured as
they render (`estimateHeight` until then) with offsets staying correct.

The windowing math itself is exported as pure functions (`virtualSlice`,
`offsetOfIndex`) — unit-tested in `tests/unit/virtual.test.ts` and reusable for
custom virtualized surfaces (LogViewer-style scrollback). For table rows,
use [VirtualTable](virtual-table.md).

```svelte
<script lang="ts">
  import { VirtualList } from "@kenn-io/kit-ui";

  let active = $state(-1);
</script>

<VirtualList
  items={sessions}
  estimateHeight={36}
  bind:activeIndex={active}
  onactivate={(item) => open(item)}
  ariaLabel="Sessions"
>
  {#snippet row(item, index, isActive)}
    <SessionRow {item} highlighted={isActive} />
  {/snippet}
  {#snippet empty()}<EmptyState title="No sessions" />{/snippet}
</VirtualList>
```

## Props

| Prop             | Type                                   | Default  | Notes                                                                                                                                                                                                                     |
| ---------------- | -------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `items`          | `T[]`                                  | required |                                                                                                                                                                                                                           |
| `rowKey`         | `(item: T, index: number) => unknown`  | index    | Stable row identity: keys the rendered rows and the measured heights, so heights survive inserts, removals, reorders, and appends                                                                                         |
| `itemHeight`     | `number`                               | —        | Fixed row height in px (fast path, no measuring). The windowing math trusts it: rendered rows must actually be this tall (border-box), or offsets drift over long lists — use measured mode if content decides the height |
| `estimateHeight` | `number`                               | `32`     | Height guess for unmeasured variable rows                                                                                                                                                                                 |
| `overscan`       | `number`                               | `4`      | Rows rendered beyond each viewport edge                                                                                                                                                                                   |
| `height`         | `string`                               | `"100%"` | CSS height of the scroll container                                                                                                                                                                                        |
| `activeIndex`    | `number` (bindable)                    | `-1`     | Keyboard-highlighted row; −1 = none                                                                                                                                                                                       |
| `onactivate`     | `(item: T, index: number) => void`     | —        | Enter or a double-click on the active row, or a tap on a row                                                                                                                                                              |
| `onrangechange`  | `(start: number, end: number) => void` | —        | Rendered range `[start, end)` changed                                                                                                                                                                                     |
| `ariaLabel`      | `string`                               | required | Label for the `role="listbox"` container — it's the focusable keyboard target and must be announced with a name                                                                                                           |
| `row`            | `Snippet<[T, number, boolean]>`        | required | `(item, index, isActive)`                                                                                                                                                                                                 |
| `empty`          | `Snippet`                              | —        | Rendered instead of the list when `items` is empty                                                                                                                                                                        |
| `class`          | `string`                               | `""`     |                                                                                                                                                                                                                           |

Also exported on the instance: `scrollToIndex(index)` — scrolls the row to
the nearest edge (`bind:this` to call it).

## Keyboard and focus

Focus lives on the **container** (tab stop), never on rows — so
virtualization unmounting a row can never drop focus. The ARIA pattern is
`role="listbox"` with `aria-activedescendant` pointing at the active
`role="option"` row (stable per-index ids), so screen readers announce the
active row as arrows move it, with its place in the whole list
(`aria-posinset` and `aria-setsize`). ↑/↓/Page Up/Page Down/Home/End move
`activeIndex` (kept in view), Enter fires `onactivate`, and an app shortcut on Enter does not run as
well. Ctrl, Alt or ⌘ with Enter is left to the app, and so is Enter itself
without `onactivate`. Keys are only handled while the container
itself has focus, so typing in interactive row content is untouched.
Pointer-down on a row sets the active row and gives the container the focus.
A double-click activates the row, and on a touch screen one tap does —
except when the press lands on interactive content (buttons, links,
fields), which keeps its own behavior.

A double tap opens its row once. Pass `rowKey` if opening a row changes the
list: without it, the list goes by place and item, and can take a row that was
just swapped in for the one that was tapped before.

**Rows must not contain tabbable interactive content** (buttons, links,
fields). `role="option"` doesn't support nested interactive semantics —
screen readers flatten or misannounce it — and virtualization unmounts
off-screen rows, silently removing their tab stops mid-Tab-cycle. Route
actions through `onactivate` (open a detail view, a context menu, a
toolbar acting on the active row) instead. The pointer/keyboard guards
that skip interactive content exist as a defensive fallback for rows that
break this contract, not as support for it.

State contracts:

- `activeIndex` is clamped when `items` shrinks past it (to the last row,
  or −1 when the list empties), so the bound value, the visual highlight,
  and Enter's target never disagree after filtering.
- Setting `activeIndex` from outside (controlled selection, initial
  focus) scrolls the row into view, keeping `aria-activedescendant`
  pointing at a rendered option. A selection set before the container
  has been measured (mount-time initial `activeIndex`) is deferred and
  performed once the viewport lands.

Adopting VirtualList in an app: `ariaLabel` is required (TS enforces it;
plain-JS callers get an unnamed listbox — don't), audit row snippets for
tabbable content and move those actions to `onactivate` or an external
toolbar, and reset or re-derive `activeIndex` when swapping datasets
(shrinking lists clamp automatically).

Acceptance checklist (automated coverage tracked under the browser test
infra work): container announces its name and the active option;
↑/↓/Page Up/Page Down/Home/End move and announce; Enter activates only the highlighted row;
filtering that shrinks the list clamps the active row; an externally set
active row scrolls into view; empty list renders the `empty` snippet with
no keyboard errors.

## Sizing contract

- The container needs a bounded height (`height` prop, a flex parent with
  `min-height: 0`, or an absolute fill) — with unbounded height nothing
  virtualizes.
- Sticky headers: render the header _outside_ the VirtualList (the classic
  table-header-over-scroll-body layout). Content inside the window is
  transformed, so `position: sticky` inside rows won't stick.
- Row snippets in variable mode may wrap/resize freely — each rendered row
  is observed and the window recomputes on real heights.
- With `rowKey`, measurements are kept by row key: a row keeps its height
  when rows are inserted, removed, reordered, or appended around it, and
  scrolled-away rows never fall back to the estimate. Without it they are
  keyed by index **for the current `items` array** — a new array identity
  (filter/sort/replace/append) drops the cache and rows re-measure as they
  render.

## Low-level API

```ts
import { virtualSlice, offsetOfIndex } from "@kenn-io/kit-ui";

const { start, end, topPad, totalHeight } = virtualSlice({
  scrollTop,
  viewport,
  count,
  overscan: 4,
  heightOf: (i) => heights[i] ?? 32,
});
```

Render `items[start..end)` inside a `totalHeight` spacer, translated down
by `topPad`. One O(count) pass per call — fine into the tens of thousands
of rows; beyond that, precompute prefix sums.

# TopBar

App header bar: reserved left/right regions, an optional centered search
slot, and primary-nav tab buttons that **auto-collapse into a
`SelectDropdown` by measurement** — a hidden probe always renders the full
tab row, and the tabs collapse the moment that row would no longer fit next
to the side regions. No app-specific breakpoints. Snippets may legitimately
shrink when `collapsed` flips (hide labels, etc.); the bar freezes the
side-region footprint the expanded content needed at the moment it
collapsed and only re-expands once the bar fits that footprint **plus the
current probe width** — the probe never changes with collapse state, so
adaptive snippets can't set up a collapse/expand loop, while adding or
removing tabs still moves the re-expand threshold in both directions.

Consolidated from Forge's `AppHeader` (centered tab group, tabs →
dropdown when narrow) and agentsview's `AppHeader` (nav next to the brand,
centered ⌘ K search trigger, icon-button cluster on the right).

```svelte
<script lang="ts">
  import { TopBar, type TopBarTab } from "@kenn-io/kit-ui";

  const tabs: TopBarTab[] = [
    { id: "activity", label: "Activity" },
    { id: "pulls", label: "Pulls" },
    { id: "issues", label: "Issues" },
  ];
  let active = $state("activity");
</script>

<TopBar {tabs} bind:active onchange={(id) => navigate(id)}>
  {#snippet left()}
    <Brand />
    <SelectDropdown value={repo} options={repoOptions} onchange={setRepo} />
  {/snippet}
  {#snippet search()}
    <button class="search-hint" onclick={openPalette}>
      <SearchIcon size="12" /> Search <KbdBadge keys={["⌘", "K"]} />
    </button>
  {/snippet}
  {#snippet right()}
    <SyncButton /> <ThemeToggle /> <SettingsButton />
  {/snippet}
</TopBar>
```

## Props

| Prop             | Type                             | Default     | Notes                                                                                                                                                                                                                                                                                                                                           |
| ---------------- | -------------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tabs`           | `TopBarTab[]`                    | `[]`        | `{ id, label, disabled?, indicator? }`; omit for a tabless bar                                                                                                                                                                                                                                                                                  |
| `active`         | `string \| undefined` (bindable) | `undefined` | Active tab id. Unset, it falls back to the first **enabled** tab. A set value that names no enabled tab, including `""`, an unknown id, or a disabled tab, means no tab is current: no tab carries `aria-current` or the active style, and the collapsed dropdown shows `noCurrentLabel`. Pass `""` on pages that have no tab, such as settings |
| `onchange`       | `(id: string) => void`           | —           | Fires on tab/dropdown selection                                                                                                                                                                                                                                                                                                                 |
| `collapsed`      | `boolean` (bindable)             | `false`     | True while tabs are collapsed — read it to adapt snippets (e.g. hide the search label)                                                                                                                                                                                                                                                          |
| `centerTabs`     | `boolean`                        | `false`     | Center the expanded tab group **in the free space between the reserved regions** (Forge style; not viewport-centered). Ignored when a `search` snippet is present — search owns the flexible middle. The collapsed dropdown always packs after `left`                                                                                           |
| `compact`        | `boolean`                        | `false`     | Quieter, tighter tabs for a bar with many destinations: `--font-size-sm` regular-weight labels in muted ink, primary ink on hover and on the current tab                                                                                                                                                                                        |
| `ariaLabel`      | `string`                         | `"Primary"` | Label for the nav / collapsed dropdown                                                                                                                                                                                                                                                                                                          |
| `noCurrentLabel` | `string`                         | `"—"`       | Collapsed dropdown text while no tab is current; it appears as a disabled first option                                                                                                                                                                                                                                                          |
| `left`           | `Snippet`                        | —           | Reserved leading region: brand, sidebar toggle, context pickers                                                                                                                                                                                                                                                                                 |
| `search`         | `Snippet`                        | —           | Centered flexible slot, e.g. a command-palette trigger                                                                                                                                                                                                                                                                                          |
| `searchMinWidth` | `number`                         | —           | Opt the search region into the flexible middle (grows to absorb all slack); this value is what tab-collapse measurement charges the region. Non-finite or negative values behave like unset (default shrink-wrapped slot). See below                                                                                                            |
| `right`          | `Snippet`                        | —           | Reserved trailing region: actions, theme, settings                                                                                                                                                                                                                                                                                              |
| `class`          | `string`                         | `""`        |                                                                                                                                                                                                                                                                                                                                                 |

The current tab is set at `--selected-strong-weight` (medium) in both the
regular and the compact bar. Each tab reserves the width of its label at
that weight, so no tab moves when the current one changes. The reserving
copy is CSS-generated, hidden, and carries empty alternative text, so it is
not part of the tab's accessible name. The collapse measurement uses the
same reserved widths.

## Tab indicators

A tab can carry a small status dot after its label:

```ts
interface TopBarTab {
  id: string;
  label: string;
  disabled?: boolean;
  indicator?: TopBarTabIndicator; // { tone?, title? }
}

interface TopBarTabIndicator {
  /** "neutral" (default) | "info" | "success" | "warning" | "danger" */
  tone?: TopBarTabIndicatorTone;
  /** Tooltip / accessible description of what the dot signals. */
  title?: string;
}
```

```ts
{ id: "reviews", label: "Reviews",
  indicator: daemonDown ? { title: "roborev daemon unreachable" } : undefined }
```

- The dot follows the tab everywhere it renders: the expanded tab button,
  the collapsed dropdown's option row, and the closed dropdown trigger while
  that tab is the selection (via
  [`SelectDropdownOption.indicator`](select-dropdown.md), the same shape —
  `TopBarTabIndicator` is an alias).
- It is included in the hidden measurement probe, so adding or removing an
  indicator participates in the collapse math like any label change.
- `tone` defaults to **neutral** — a muted dot (`--text-muted`) for "worth a
  glance, not alarming" signals. The semantic tones resolve through the
  shared `data-kit-tone` accent map in `theme.css`.
- Color must not carry the meaning alone: give the dot a `title`. It shows
  as a tooltip and joins the tab's accessible name (on the collapsed trigger
  it's appended to the trigger's aria-label). A titleless dot is treated as
  decorative and hidden from assistive tech.

## Layout contract

- The bar is `height: var(--header-height)` (44px) with a bottom border on
  `--bg-surface`.
- **The side regions never shrink** (`flex-shrink: 0`) — when space runs
  out, the tabs collapse first, so whatever the app reserves left/right
  keeps its footprint. Keep those regions lean at small widths (icon
  buttons); use `bind:collapsed` to drop labels when the bar is tight.
  The collapsed dropdown shrinks with what's left, ellipsizing its label
  down to just the chevron, instead of spilling over the regions after it.
  At 640px and narrower it is as wide as the current label, not the longest
  one, and keeps about five characters before the ellipsis.
- Exactly one region owns the flexible middle: the `search` slot when
  present (`margin-inline: auto`), otherwise the tab group when
  `centerTabs` is set. Combining both would fight over the slack, so
  `centerTabs` is ignored while a `search` snippet exists.

## Flexible search (`searchMinWidth`)

By default the search region shrink-wraps its content and the collapse math
charges its rendered width. Pass `searchMinWidth` for the agentsview-style
multi-breakpoint header, where the search control itself degrades:

- The region becomes the flexible middle (`flex: 1 1 0`) — full-width
  search content actually spans, and when the tabs collapse it absorbs the
  freed space.
- Tab-collapse measurement charges the region `searchMinWidth` px instead
  of its grown width (a grown region would otherwise read as "no room" and
  collapse the tabs unconditionally).
- Set it to the narrowest width your search content can take, and lower it
  when `collapsed` flips to sequence the breakpoints.
- The region keeps a 24px gap from the tab strip (16px of margin on top of
  the bar's gap), so the tabs and the search field do not read as one
  control. The collapse math charges that margin too.

The canonical pairing is a [FitStages](fit-stages.md) inside the slot
(styled `width: 100%`): tabs collapse first (TopBar's breakpoint, with
`searchMinWidth` holding room for the full field), then the field drops to
an icon (FitStages' breakpoint) once even the field's `min-width` stops
fitting:

```svelte
<TopBar {tabs} bind:active bind:collapsed searchMinWidth={collapsed ? 48 : 220}>
  {#snippet search()}
    <FitStages class="search-fit" stages={[searchField, searchIcon]} />
  {/snippet}
</TopBar>

{#snippet searchField()}
  <!-- declares its floor: min-width: 220px; width: 100% -->
  <button class="search-field">…</button>
{/snippet}

<style>
  /* FitStages' sizing contract: the host is sized by the region, never by
   * its own content — without this, downgrading to the icon would shrink
   * the host and the full field could never fit again. */
  :global(.search-fit) {
    width: 100%;
  }
</style>
```

## Accessibility

The tab row is a `<nav aria-label>` of buttons with `aria-current="page"`
on the active one (these are page-nav tabs, not `role="tablist"` panels).
While no tab is current, no button carries `aria-current`.
When collapsed, navigation goes through `SelectDropdown`'s combobox
semantics under the same label.

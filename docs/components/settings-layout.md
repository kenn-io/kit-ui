# SettingsLayout

Categorized settings shell: a sidebar of categories on the left and a
scrollable content pane on the right, with an optional footer pinned below the
content (save/cancel actions). Generalizes Forge's `SettingsPage` —
category rendering is left to the `panel` snippet, which receives the active
category id. Below 760px the sidebar collapses to a horizontal strip above the
content (labels only: group headings, icons and summaries are hidden there).
The content pane and category sidebar use zero-gutter overlay scrollbars, so
the centered panel stays put when a taller category makes the pane scroll.

Categories may carry a `group` — a muted heading is rendered above each run of
categories sharing one, so the array order stays the display order — an
`icon` shown before the label, and a `summary` line shown under the label.
The icon is hidden from assistive technology. The `sidebarHeader` snippet
renders between the title and the nav for app chrome such as a settings search
box or a back-to-app button (the host owns filtering: derive a filtered
`categories` array and render any empty-state notice inside `sidebarHeader`).

Pairs with [SettingsSection](#settingssection) for the content cards.

```svelte
<script lang="ts">
  import { Button, SearchInput, SettingsLayout, SettingsSection } from "@kenn-io/kit-ui";

  const categories = [
    { id: "general", label: "General", group: "Account", summary: "Profile and identity" },
    { id: "appearance", label: "Appearance", group: "Workspace", summary: "Theme and density" },
  ];
  let active = $state("general");
  let query = $state("");
  const visibleCategories = $derived(
    categories.filter((c) =>
      `${c.label} ${c.group} ${c.summary}`.toLowerCase().includes(query.trim().toLowerCase()),
    ),
  );
</script>

<SettingsLayout categories={visibleCategories} bind:active>
  {#snippet sidebarHeader()}
    <SearchInput bind:value={query} size="sm" block placeholder="Search settings…" />
    {#if visibleCategories.length === 0}
      <p class="empty">No matching settings</p>
    {/if}
  {/snippet}
  {#snippet panel(id)}
    {#if id === "general"}
      <SettingsSection title="Profile" description="How you appear to others.">
        <!-- rows -->
      </SettingsSection>
    {:else if id === "appearance"}
      <SettingsSection title="Theme"><!-- rows --></SettingsSection>
    {/if}
  {/snippet}
  {#snippet footer()}
    <Button label="Save changes" surface="solid" tone="info" onclick={save} />
  {/snippet}
</SettingsLayout>
```

The layout fills its flex parent (`flex: 1; min-height: 0`) — give the host a
bounded height.

### Filtering contract

The host owns filtering; the layout owns keeping the display consistent. While
the bound `active` id is absent from `categories` (a transient filter hid it),
the layout displays the first category instead — nav highlight, `aria-current`
and the id passed to `panel` all agree — without writing to `active`, so
clearing the filter restores the original selection. Clicking a category
commits it to `active` as usual. With an empty `categories` array the panel is
hidden but stays mounted with the last id it was given, so unsaved edits inside
it survive; put the "no matches" notice inside `sidebarHeader`. If no category
has been shown yet, no panel renders.

### Categories across the top

`categoriesPlacement="top"` puts the categories in a row above the panel at
every width, for an app whose own sidebar leaves no room for a second left
column. The categories render as the top bar's tab pills: the selected one
filled, inside a darker track. As in the narrow strip, `title` and
`sidebarHeader` flow inline and group headings, icons and summaries are
hidden. The row's edges line up with the panel and footer, and pills that
don't fit wrap onto the next line, below the title and header when they
don't fit beside them; a label, a single word, or a long title wider than the row wraps inside its
pill or line, and past half the host's height the row scrolls inside itself, with its scrollbar
showing, so the panel keeps the rest. Changing the selection scrolls the new pill into view. The
default, `"left"`, keeps the left list and the narrow strip.

### Narrow strip

Below 760px the sidebar becomes a horizontal strip: `title`, `sidebarHeader`
and the category labels flow inline (the strip scrolls horizontally), while
group headings, icons and summaries are hidden. A search box works fine
inline; hide or restyle bulkier header chrome from the host's own styles if
it crowds the strip. Group headings are plain text (not focusable, announced
in reading order); a category's summary is part of its button's accessible name.

## Props

| Prop                  | Type                 | Default           | Notes                                                        |
| --------------------- | -------------------- | ----------------- | ------------------------------------------------------------ |
| `categories`          | `SettingsCategory[]` | —                 | `{ id, label, group?, summary?, icon? }` per category        |
| `active`              | `string` (bindable)  | first category id | Selected category                                            |
| `panel`               | `Snippet<[string]>`  | —                 | Content for the active category; receives its id             |
| `title`               | `string`             | `"Settings"`      | Sidebar heading; pass `""` to hide                           |
| `sidebarHeader`       | `Snippet`            | —                 | Above the nav: settings search, back-to-app button, and such |
| `footer`              | `Snippet`            | —                 | Pinned action row below the scrollable content               |
| `categoriesPlacement` | `"left" \| "top"`    | `"left"`          | `"top"`: a row of pills above the content at every width     |

`SettingsCategory` is exported from the package root.

## Theming

| Custom property                  | Default | Notes                                                  |
| -------------------------------- | ------- | ------------------------------------------------------ |
| `--kit-settings-sidebar-width`   | `200px` | Left category sidebar width above the 760px breakpoint |
| `--kit-settings-panel-max-width` | `760px` | Max width of the centered settings content panel       |

# SettingsSection

One bordered settings card: title header, optional muted description, and a
column of rows (12px gap). Ported from Forge's `SettingsSection`.

```svelte
<SettingsSection title="Sync" description="Background refresh behavior.">
  <label class="row">…</label>
  <label class="row">…</label>
</SettingsSection>
```

## Props

| Prop          | Type      | Default | Notes                             |
| ------------- | --------- | ------- | --------------------------------- |
| `title`       | `string`  | —       | Card header                       |
| `description` | `string`  | —       | Muted helper text under the title |
| `children`    | `Snippet` | —       | The setting rows                  |

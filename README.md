# kit-ui

Shared Svelte 5 component library for kenn-io frontends, consolidated from
existing consumer apps. Plain CSS with design tokens (no Tailwind), runes-mode
Svelte, TypeScript strict.

## Install

The package is consumed as source: add it as a workspace/path dependency and
make sure your bundler compiles Svelte from `node_modules` (the `svelte` export
condition points at `src/lib/index.ts`). TypeScript resolves the `types`
condition to committed declarations in `types/`, so `svelte-check --tsgo` in a
consuming app sees real component types.

```jsonc
// package.json
"dependencies": {
  "@kenn-io/kit-ui": "workspace:*" // or a relative file: path
}
```

Peer dependencies: `svelte@^5` and `@lucide/svelte` (icons).

## Quick start

```svelte
<script lang="ts">
  import { Button, Chip, Modal, showFlash } from "@kenn-io/kit-ui";
  import "@kenn-io/kit-ui/theme.css"; // once, at the app entry

  let open = $state(false);
</script>

<Chip tone="success">Open</Chip>
<Button label="Save" tone="info" surface="solid" onclick={() => showFlash("Saved")} />
{#if open}
  <Modal title="Hello" onclose={() => (open = false)}>…</Modal>
{/if}
```

Dark mode: add the `dark` class to `<html>` (`document.documentElement.classList.add("dark")`).

## Components

| Component                                                     | Origin                              | Purpose                                                                                                             |
| ------------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| [Accordion](docs/components/disclosure.md)                    | new                                 | Framed group of Disclosures; `exclusive` keeps one open                                                             |
| [AdaptiveActionGrid](docs/components/adaptive-action-grid.md) | new (agentsview toolbar patterns)   | Container-aware row, grid, and inline disclosure for mixed controls                                                 |
| [AppSidebar](docs/components/app-sidebar.md)                  | new                                 | Responsive application sidebar: narrow drawer, icon rail with flyouts and pin, full panel                           |
| [Avatar](docs/components/avatar.md)                           | consumer apps (consolidated)        | Picture or initials for a person or account; hashed accent per key, picture falls back to initials                  |
| [BottomDock](docs/components/bottom-dock.md)                  | consumer app                        | Inline resizable bottom panel with composable regions                                                               |
| [Button](docs/components/button.md)                           | consumer app `ActionButton`         | Action button with tone × surface × size variants                                                                   |
| [Calendar](docs/components/calendar.md)                       | new (DateRangePicker's month grid)  | Single-month date grid or horizontal month strip: range highlight, paging, activity shades, match dots              |
| [Chip](docs/components/chip.md)                               | consumer app `Chip`                 | Status/label badge, optionally interactive                                                                          |
| [ChipStack](docs/components/chip-stack.md)                    | new (consumer mobile-view pattern)  | Collapsing chip/button row with "+N" expansion                                                                      |
| [CodeBlock](docs/components/code-block.md)                    | both (consolidated)                 | Standalone code card: shiki dual-theme highlighting, line numbers, wrap toggle, copy                                |
| [CollapsibleSidebar](docs/components/collapsible-sidebar.md)  | consumer app                        | Resizable, collapsible sidebar + main layout (includes `SidebarToggle`)                                             |
| [ColorInput](docs/components/color-input.md)                  | new (agentsview message colors)     | Color picker well, hex field, and quick-pick swatches                                                               |
| [ColorLabel](docs/components/color-label.md)                  | consumer app `GitHubLabels`         | Hex-colored pill with WCAG contrast-picked text                                                                     |
| [CommandPalette](docs/components/command-palette.md)          | new                                 | ⌘K overlay: filtered commands, sections, recents; pairs with the shortcut system                                    |
| [ConfirmDialog](docs/components/confirm-dialog.md)            | new (Forge `ConfirmDialog`)         | Yes-or-no question before an action; stays open while it runs and shows why it failed                               |
| [CopyButton](docs/components/copy-button.md)                  | agentsview                          | Copy-to-clipboard icon button with success feedback                                                                 |
| [CopyCommand](docs/components/copy-command.md)                | both                                | Shell commands, one per row, each copied on click                                                                   |
| [CopyValue](docs/components/copy-value.md)                    | both                                | Inline value that copies on click                                                                                   |
| [DayLane](docs/components/day-lane.md)                        | new (Docbank and msgvault)          | One day on an hour axis: items by time, overlaps side by side, quiet hours folded                                   |
| [DetailDrawer](docs/components/detail-drawer.md)              | consumer app                        | Right-side slide-in detail panel over an overlay                                                                    |
| [Disclosure](docs/components/disclosure.md)                   | both (hand-rolled `<details>`)      | Collapsible section on native `<details>`: card or plain toggle, deep-link anchor                                   |
| [DiffStats](docs/components/diff-stats.md)                    | consumer app                        | `+added −removed` diff counters with compact formatting                                                             |
| [EmptyState](docs/components/empty-state.md)                  | both (hand-rolled)                  | Empty or unavailable state for a pane or page: icon, title, description, actions; centered or under the page header |
| [FilterDropdown](docs/components/filter-dropdown.md)          | both (consolidated)                 | Sectioned multi-select filter menu with search, counts, bulk actions                                                |
| [FindBar](docs/components/find-bar.md)                        | agentsview `SessionFindBar`         | In-content find bar with N-of-M counter and match navigation                                                        |
| [FitStages](docs/components/fit-stages.md)                    | new (TopBar collapse pattern)       | Multi-breakpoint wrapper: renders the richest of N stage snippets that fits, by measurement                         |
| [FlashBanner](docs/components/flash-banner.md)                | consumer app                        | Transient toast banner driven by the `showFlash` store                                                              |
| [HarnessIcon](docs/components/harness-icon.md)                | agentsview docs site                | Coding-agent harness glyphs (Claude, OpenAI, Gemini, …), square and monochrome                                      |
| [IconButton](docs/components/icon-button.md)                  | both (hand-rolled `.icon-btn`)      | Square ghost button for a lone icon, required aria-label                                                            |
| [KbdBadge](docs/components/kbd-badge.md)                      | consumer app                        | Keyboard-shortcut badge, hidden on touch devices                                                                    |
| [ListEnd](docs/components/list-end.md)                        | new                                 | Load batches as a reader scrolls and restore their place                                                            |
| [LoadError](docs/components/load-error.md)                    | both (hand-rolled)                  | Failed-load message for a pane or page: warning, error code, Try again, Copy details                                |
| [Markdown](docs/components/code-block.md)                     | both (consolidated)                 | Sanitized GFM rendering with highlighted fences and app-extension hooks                                             |
| [Menu](docs/components/menu.md)                               | consumer app action menus           | Compositional action and single-choice menus with APG keyboard behavior                                             |
| [Modal](docs/components/modal.md)                             | both (consolidated)                 | Dialog primitive: overlay, header, body, footer snippet                                                             |
| [NumberInput](docs/components/number-input.md)                | new (TextInput preset)              | Numeric field: min/max/step, arrow-key stepping, number-or-null value                                               |
| [InlineRename](docs/components/inline-rename.md)              | agentsview, docbank, kata, msgvault | Rename a name in place: Enter saves, Escape restores, saving and error states                                       |
| [PageHeader](docs/components/page-header.md)                  | new                                 | Page title block: back link, title and status, description, actions; no rule under the title                        |
| [DateRangePicker](docs/components/date-range-picker.md)       | agentsview                          | Relative / calendar / custom date-range popover with `resolveRange()`                                               |
| [Popover](docs/components/popover.md)                         | new (Forge, kata popovers)          | Small panel anchored to its trigger, closed by Escape or a press outside                                            |
| [RadioGroup](docs/components/radio-group.md)                  | new                                 | Labelled list of 2–4 exclusive choices, drawn to the Checkbox recipe                                                |
| [RefreshControl](docs/components/refresh-control.md)          | agentsview                          | Refresh button + "Updated Xm ago" label with auto-refresh                                                           |
| [ScrollBox](docs/components/scroll-box.md)                    | consumer app `ScrollBox`            | Labelled keyboard-accessible vertical scroller with the native scrollbar                                            |
| [Search by meaning](docs/components/search-by-meaning.md)     | new                                 | Search setup row and keyword-only results hint                                                                      |
| [ShortcutSheet](docs/components/shortcut-sheet.md)            | new                                 | Keyboard-shortcut help dialog: searchable, two columns of grouped shortcuts                                         |
| [SearchInput](docs/components/text-input.md)                  | new (TextInput preset)              | Filter field: search icon, clear button, optional ⌘K hint                                                           |
| [SegmentedControl](docs/components/segmented-control.md)      | consumer app (inline pattern)       | "All / PRs / Issues" style value selector                                                                           |
| [SelectDropdown](docs/components/select-dropdown.md)          | consumer app                        | Accessible single-select combobox                                                                                   |
| [SettingsLayout](docs/components/settings-layout.md)          | consumer app `SettingsPage`         | Categorized settings shell: category sidebar + panel + pinned footer                                                |
| [SettingsSection](docs/components/settings-layout.md)         | consumer app                        | Bordered settings card: title, optional description, rows                                                           |
| [Spinner](docs/components/spinner.md)                         | agentsview                          | Loading spinner                                                                                                     |
| [SplitResizeHandle](docs/components/split-resize-handle.md)   | consumer app                        | Keyboard-accessible pane divider                                                                                    |
| [StatusBar](docs/components/status-bar.md)                    | both (consolidated)                 | Fixed-height bottom bar with left/center/right regions                                                              |
| [StatusDot](docs/components/status-dot.md)                    | agentsview                          | Session/presence indicator (working/waiting/stale/…)                                                                |
| [Table](docs/components/table.md)                             | both (consolidated)                 | Table shell + sortable `TableHeaderCell` with aria-sort                                                             |
| [Tabs](docs/components/tabs.md)                               | both (hand-rolled `role="tablist"`) | Tab list with roving focus, counts, and an optional labelled panel                                                  |
| [TextInput](docs/components/text-input.md)                    | both (hand-rolled)                  | Bordered field primitive: sizes, invalid state, prefix/suffix snippets                                              |
| [FolderBrowser](docs/components/folder-browser.md)            | new (folder navigation)             | Browse folders with an editable path and hidden-folder filter                                                       |
| [ThemePicker](docs/components/theme-picker.md)                | new (theme store control)           | Cards for choosing a named theme, each previewing its colors in the current mode                                    |
| [ThemeToggle](docs/components/theme-toggle.md)                | new (theme store control)           | Light/dark/system control: cycle icon-button or segmented variants                                                  |
| [Tooltip](docs/components/tooltip.md)                         | consumer `DiffSummaryChip` popover  | Hover/focus tooltip with arrow, delays, viewport-aware flipping                                                     |
| [TopBar](docs/components/top-bar.md)                          | both `AppHeader` (consolidated)     | App header: reserved left/right regions, search slot, tabs that auto-collapse into a dropdown                       |
| [Typeahead](docs/components/typeahead.md)                     | agentsview `OptionTypeahead`        | Filterable select with match highlighting                                                                           |
| [VirtualList](docs/components/virtual-list.md)                | new                                 | Windowed list for long datasets: fixed/measured row heights, container-owned keyboard nav                           |
| [VirtualTable](docs/components/virtual-table.md)              | new                                 | Table that renders only the rows on screen, scrolled by its own wrapper or the page                                 |

Also exported: the [keyboard shortcut system](docs/components/command-palette.md#shortcut-system-utilsshortcuts)
(`appShortcuts`/`initShortcuts`/`formatShortcutKeys` — combo parsing,
platform `mod`, scope stacking), the
[markdown pipeline](docs/components/code-block.md#pipeline-utilsmarkdown)
(`renderMarkdown`/`createMarkdownRenderer`/`highlightCode` — marked →
shiki → DOMPurify; peers `marked@^18`/`shiki@^4`/`dompurify@^3`),
[utilities](docs/utilities.md) (`copyToClipboard`,
`formatRelativeTime`, `formatTimestamp`, `truncate`, `createRefreshScheduler`,
`whileVisible`, `floatingPopoverStyle`, `formatDuration`/`formatTokenCount`/`formatCost`,
`debounce`, `hashColor`, `contrastRatio`/`readableInk`, `createPalette`), the [theme store](docs/theming.md#theme-store)
(`initTheme`/`setThemeMode`/`setHighContrast`), shared breakpoints
(`BREAKPOINTS`/`MEDIA` — see the
[theming guide](docs/theming.md#breakpoints)), and the design tokens
([theming guide](docs/theming.md)).

[Escape](docs/escape.md) is the rule every Kenn app follows for the Escape key:
what it closes, and how typed text is kept.

## Enforcing usage in consuming projects

`kit-ui-check` scans a project for hand-rolled equivalents of these components
(custom modals, spinners, dropdowns, raw palette colors, ad-hoc breakpoints)
and fails CI until they're replaced or explicitly ignored:

```bash
bun run kit-ui-check              # scans ./src, exits 1 on findings
bun run kit-ui-check --warn       # adoption mode
```

See [docs/checking.md](docs/checking.md) for rules, suppression, and the
programmatic API, and [docs/migration.md](docs/migration.md) for the
step-by-step consumer migration guide (component mappings, prop deltas,
gotchas).

## Demo gallery

```bash
bun install
bun run dev     # interactive gallery at http://localhost:5173
```

Every component has a live page with usage snippets and a light/dark toggle.

Deploy the current worktree to [kit-ui.vercel.app](https://kit-ui.vercel.app):

```bash
bun run deploy:demo
```

The command requires [mise](https://mise.jdx.dev/getting-started.html) and a
Vercel login with deployment access. Run `mise trust` once in a new clone.
`mise.toml` sets the Vercel CLI version. Run `mise lock` after you change it.

With current mise releases, a personal mise tool that no lockfile covers stops
every `mise run` here, even if it is installed. Run
`mise settings set locked_scopes project` once to exempt your own tools. This
changes your global mise settings, so it applies in every repository.

## Development

```bash
bun run check          # svelte-check (must stay at 0 errors/warnings)
bun run build:demo     # builds the demo gallery
bun test               # unit tests (checker rules, windowing, shortcuts, markdown planner)
bun run test:browser   # Playwright suite against the gallery (docs/testing.md)
bun run svelte-mcp list-sections   # Svelte 5 docs lookup (see skills/)
```

Conventions live in [CLAUDE.md](CLAUDE.md); Svelte 5 guidance lives in
[skills/svelte-core-bestpractices](skills/svelte-core-bestpractices/SKILL.md)
and [skills/svelte-code-writer](skills/svelte-code-writer/SKILL.md).

## Contributing

We welcome bug reports and feature requests from everyone. To protect our users'
security, we accept pull requests only from trusted collaborators, so please do
not send unsolicited ones. See [CONTRIBUTING.md](CONTRIBUTING.md) for how to
report a problem, request a feature, or become a collaborator.

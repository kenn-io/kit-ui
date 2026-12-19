# Layout Primitives

Five closed compositional layout primitives (`VStack`, `HStack`, `Spread`,
`AutoGrid`, and `SplitPane`) that keep spacing on kit-ui's token ladder, apply
`min-width: 0` to children automatically, and collapse cleanly on narrow
containers without per-page flexbox or grid CSS.

## Spacing tokens

Every layout `gap` prop takes a closed union (`LayoutGap`):

- Semantic tokens: `"none"`, `"field"` (`--field-gap`), `"row"` (`--row-gap`),
  `"section"` (`--section-gap`), `"group"` (`--group-gap`)
- Ladder steps: `1 | 2 | 3 | 4 | 5 | 6 | 7 | 8` (`--space-1` through `--space-8`)

## VStack

Vertical flex column with optional 1px `--border-muted` dividers between
adjacent children and optional token-based `padding` (`LayoutGap`). Setting
`as="ul"` or `as="ol"` resets list chrome automatically.

```svelte
<VStack gap="section" dividers>
  <SettingsSection title="Account">…</SettingsSection>
  <SettingsSection title="Notifications">…</SettingsSection>
</VStack>
```

## HStack

Horizontal flex row that wraps onto multiple lines by default (`wrap = true`)
so narrow panes do not overflow. Pass `wrap={false}` only for single-line bars
that handle their own truncation.

```svelte
<HStack gap="row">
  <Chip uppercase={false}>alpha</Chip>
  <Chip uppercase={false}>beta</Chip>
</HStack>
```

## Spread

Two-ended bar with required named `start` and `end` snippets (no open
`children`). Leading content shrinks (`min-width: 0; flex: 0 1 auto`) while
trailing controls keep their size (`flex: 0 0 auto`).

```svelte
<Spread>
  {#snippet start()}<strong>Repository</strong>{/snippet}
  {#snippet end()}<Button label="Save" surface="solid" tone="info" />{/snippet}
</Spread>
```

## AutoGrid

Intrinsic CSS Grid (`repeat(auto-fit, minmax(min(var(--kit-grid-min), 100%), 1fr))`)
that collapses to one full-width column whenever the container is narrower than
`minWidth` (`"sm"` = 12rem, `"md"` = 16rem, `"lg"` = 22rem), with zero media
queries and zero horizontal overflow.

```svelte
<AutoGrid minWidth="sm" gap="row">
  <Card title="Open">12</Card>
  <Card title="Merged">48</Card>
</AutoGrid>
```

## SplitPane

Bounded-height master/detail or workspace/inspector split container preserving
`flex: 1; min-height: 0; min-width: 0` across both panes.

- `sidePosition`: `"left"` (default) or `"right"` (named `sidePosition`, keeping
  the `side` prop name free for the `{#snippet side()}` slot).
- `sideWidth`: `"sm"` (260px), `"md"` (320px), `"lg"` (380px), or an exact pixel
  number.
- `resizable`: `{ min, max, ariaLabel?, storageKey? }` renders an integrated
  [SplitResizeHandle](split-resize-handle.md) and persists width to
  `localStorage` when `storageKey` is set.
- `mobileMode`: `"stack"` (default — stacks vertically at `<= 760px`) or
  `"detail"` (swaps between `side` and `main` via `showDetail` at `<= 760px`).
- `sideRef` / `mainRef`: bindable DOM references for scroll roots such as
  `IntersectionObserver`.

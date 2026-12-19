# ResourceState

Six-state data container that keeps loading, error, stale-refresh, empty,
filtered-empty, and ready states consistent across views:

1. `loading` — centered [Spinner](spinner.md) with an accessible label and no visible text.
2. `initial-error` — [LoadError](load-error.md) (or error [Notice](notice.md) when `onretry` is omitted).
3. `stale` — warning [Notice](notice.md) with retry action rendered above the previous loaded content.
4. `filtered-empty` — [EmptyState](empty-state.md) with a Clear filters action.
5. `empty` — [EmptyState](empty-state.md) using `emptyTitle` (and optional custom `empty` snippet).
6. `ready` — optional `metadata` snippet followed by `children`.

```svelte
<ResourceState
  {loaded}
  {itemCount}
  {problem}
  {filtered}
  emptyTitle="No deployments"
  onretry={reload}
>
  <Table>…</Table>
</ResourceState>
```

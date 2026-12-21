<!-- A mail or issue list: a keyboard-driven VirtualTable whose rows hold chips
     and wrap to different heights. -->
<script lang="ts">
  import { Chip, StatusDot, TableHeaderCell, VirtualTable } from "@kenn-io/kit-ui";
  import { feedItems, type FeedItem } from "../data.js";

  let { rows = 20000, rowHeight }: { rows?: number; rowHeight?: number } = $props();

  let items = $state.raw<FeedItem[]>([]);
  $effect.pre(() => {
    items = feedItems(rows);
  });
  let activeIndex = $state(0);

  export function append(): void {
    const next = feedItems(1)[0]!;
    items = [...items, { ...next, id: `new-${items.length}` }];
  }
</script>

<div class={["frame", rowHeight !== undefined && "fixed"]}>
  <VirtualTable
    {items}
    {rowHeight}
    grid
    bind:activeIndex
    rowKey={(item) => item.id}
    aria-label="Items"
  >
    {#snippet header()}
      <TableHeaderCell label="Item" width={90} />
      <TableHeaderCell label="State" width={110} />
      <TableHeaderCell label="Title" fill minWidth={200} />
      <TableHeaderCell label="Author" width={120} />
      <TableHeaderCell label="Repository" width={140} />
    {/snippet}
    {#snippet row(item)}
      <tr>
        <td>#{item.number}</td>
        <td><StatusDot status="idle" /> <Chip size="xs" tone="muted">{item.state}</Chip></td>
        <td class={{ wrap: rowHeight === undefined }}>{item.title} {item.title}</td>
        <td>{item.author}</td>
        <td>{item.repo}</td>
      </tr>
    {/snippet}
  </VirtualTable>
</div>

<style>
  .frame {
    display: flex;
    flex-direction: column;
    height: 100%;
  }

  /* One-line rows of the height the table is told they have. */
  .fixed :global(tbody > tr:not(.kit-virtual-table__spacer)) {
    height: 34px;
  }

  .fixed :global(tbody td) {
    padding-block: 0;
    white-space: nowrap;
  }

  .wrap {
    max-width: 400px;
  }
</style>

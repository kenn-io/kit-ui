<!-- Forge's activity feed: every loaded event as a row of chips and buttons in
     a ScrollBox, inside an app shell with overlay scrollbars of its own.
     Relative times change as the clock ticks. -->
<script lang="ts">
  import { Button, Chip, overlayScrollbars, ScrollBox, StatusDot } from "@kenn-io/kit-ui";
  import { feedItems } from "../data.js";

  let { rows = 1000 }: { rows?: number } = $props();

  const items = $derived(feedItems(rows));
  let now = $state(0);
  let selected = $state("");

  export function tick(): void {
    now += 60;
  }
  export function select(index: number): void {
    selected = `item-${index}`;
  }

  const TONES = { open: "success", merged: "workspace", closed: "danger" } as const;
</script>

<main class="shell" {@attach overlayScrollbars({ axis: "y" })}>
  <ScrollBox label="Activity feed" dataTest="scroller">
    {#each items as item (item.id)}
      <div class={["row", { selected: item.id === selected }]}>
        <Chip size="sm" tone="muted" uppercase={false}>{item.event}</Chip>
        <Chip size="sm" tone={TONES[item.state]}>{item.state}</Chip>
        <StatusDot status={item.state === "open" ? "working" : "idle"} />
        <span class="number">#{item.number}</span>
        <span class="title">{item.title}</span>
        <span class="repo">{item.repo}</span>
        <span>{item.author}</span>
        <span class="time">{Math.floor((item.age + now) / 60)}m ago</span>
        <Button size="sm" surface="soft" label="Open" />
      </div>
    {/each}
  </ScrollBox>
</main>

<style>
  .shell {
    display: flex;
    flex-direction: column;
    height: 100%;
    overflow-y: auto;
  }

  .row {
    display: grid;
    grid-template-columns: 90px 80px 20px 60px 1fr 120px 80px 80px 70px;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-2) var(--space-4);
    border-bottom: 1px solid var(--border-muted);
  }

  .selected {
    background: var(--bg-inset);
  }

  .title {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
</style>

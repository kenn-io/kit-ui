<!-- agentsview's transcript: a VirtualList of measured rows. -->
<script lang="ts">
  import { Chip, VirtualList } from "@kenn-io/kit-ui";
  import { paragraphs } from "../data.js";

  let { rows = 20000 }: { rows?: number } = $props();

  interface Message {
    id: string;
    text: string;
  }
  const build = (from: number, count: number): Message[] =>
    Array.from({ length: count }, (_, i) => ({
      id: `m-${from + i}`,
      text: paragraphs(from + i),
    }));

  let items = $state.raw<Message[]>([]);
  $effect.pre(() => {
    items = build(0, rows);
  });
  let activeIndex = $state(-1);
  let list: { scrollToIndex: (index: number) => Promise<void> };

  export function append(): void {
    items = [...items, ...build(items.length, 1)];
  }
  export function jump(index: number): void {
    void list.scrollToIndex(index);
  }
</script>

<VirtualList
  bind:this={list}
  bind:activeIndex
  {items}
  rowKey={(message) => message.id}
  estimateHeight={60}
  ariaLabel="Messages"
>
  {#snippet row(message)}
    <div class="message">
      <Chip size="xs" tone="muted">{message.id}</Chip>
      <p>{message.text}</p>
    </div>
  {/snippet}
</VirtualList>

<style>
  .message {
    padding: var(--space-3) var(--space-5);
    border-bottom: 1px solid var(--border-muted);
  }

  p {
    margin: var(--space-2) 0 0;
    max-width: 700px;
  }
</style>

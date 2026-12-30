<!-- Forge's agent chat: a long conversation whose tool output blocks each
     scroll on their own, while the last message streams in. -->
<script lang="ts">
  import { overlayScrollbars } from "@kenn-io/kit-ui";
  import { paragraphs, words } from "../data.js";

  let { messages = 200, tools = 2 }: { messages?: number; tools?: number } = $props();

  let section = $state<HTMLElement>();
  let scroller: HTMLElement;
  let streamed = $state("");

  /** One chunk of the reply arrives, and the view follows it. */
  export function stream(i: number): void {
    streamed += ` ${words(3, i)}`;
    requestAnimationFrame(() => (scroller.scrollTop = scroller.scrollHeight));
  }

  const output = (i: number) =>
    Array.from({ length: 30 }, (_, line) => words(12, i * 100 + line)).join("\n");
</script>

<main class="shell" {@attach overlayScrollbars({ axis: "y" })}>
  <section bind:this={section}>
    <div
      class="conversation"
      data-test="scroller"
      bind:this={scroller}
      {@attach overlayScrollbars({ axis: "both", host: section })}
    >
      <div class="messages">
        {#each { length: messages } as _, i}
          <article>
            <p>{paragraphs(i)}</p>
            {#each { length: tools } as _, tool}
              <pre {@attach overlayScrollbars({ axis: "both" })}>{output(i * tools + tool)}</pre>
            {/each}
          </article>
        {/each}
        <article><p>{streamed}</p></article>
      </div>
    </div>
  </section>
</main>

<style>
  .shell {
    height: 100%;
    overflow-y: auto;
  }

  section {
    position: relative;
    height: 100%;
    overflow: hidden;
  }

  .conversation {
    height: 100%;
    overflow: auto;
  }

  .messages {
    max-width: 760px;
    margin: 0 auto;
  }

  pre {
    max-height: 160px;
    overflow: auto;
    padding: var(--space-4);
    border: 1px solid var(--border-default);
    border-radius: var(--radius-md);
    background: var(--bg-inset);
    font-size: var(--font-size-sm);
  }
</style>

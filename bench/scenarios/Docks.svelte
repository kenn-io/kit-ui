<!-- App chrome around a large page: a BottomDock full of rows, an AppSidebar
     whose footer text keeps changing, or a page title that counts unread items
     while a host page asks for a theme the app does not have. -->
<script lang="ts">
  import Inbox from "@lucide/svelte/icons/inbox";
  import { AppSidebar, BottomDock, initTheme } from "@kenn-io/kit-ui";
  import { words } from "../data.js";

  let { kind, rows = 1000 }: { kind: "dock" | "sidebar" | "title"; rows?: number } = $props();

  let status = $state("Synced 0s ago");

  /** Changes the sidebar's footer text, as a relative time or a live count
   * does. */
  export function tick(step: number): void {
    status = `Synced ${step}s ago`;
  }

  /** Changes the page title, as an unread count does. */
  export function retitle(step: number): void {
    document.title = `(${step}) Inbox`;
  }

  // svelte-ignore state_referenced_locally
  if (kind === "title") {
    document.title = "Inbox";
    Object.assign(globalThis, {
      __KIT_UI_HOST_THEME_CHOICE__: {
        subscribe(run: (theme: string) => void) {
          run("not-shipped");
          return () => {};
        },
      },
    });
    initTheme();
  }

  const groups = [
    {
      label: "Work",
      end: false,
      sections: Array.from({ length: 12 }, (_, i) => ({
        id: `section-${i}`,
        label: words(2, i),
        icon: Inbox,
        href: `#${i}`,
        viewRuns: [],
      })),
    },
  ];
</script>

<!-- Five elements a row, so 1,000 rows are 5,000 elements. -->
{#snippet table()}
  {#each { length: rows } as _, i}
    <div class="row">
      <span>{i}</span>
      <span>{words(3, i)}</span>
      <span>{words(8, i + 1)}</span>
      <span>{words(2, i + 2)}</span>
    </div>
  {/each}
{/snippet}

{#if kind === "dock"}
  <div class="column">
    <main>{words(200, 1)}</main>
    <BottomDock open onclose={() => {}} ariaLabel="Job output">
      {@render table()}
    </BottomDock>
  </div>
{:else if kind === "sidebar"}
  <div class="columns">
    <AppSidebar
      {groups}
      location={{ section: "section-0", view: null }}
      page="/"
      storageKey="bench-sidebar"
      collapsed={false}
    >
      {#snippet brand()}Bench{/snippet}
      {#snippet narrowBar()}Bench{/snippet}
      {#snippet footer()}<span>{status}</span>{/snippet}
    </AppSidebar>
    <main>{@render table()}</main>
  </div>
{:else}
  {@render table()}
{/if}

<style>
  .column,
  .columns {
    display: flex;
    height: 100%;
  }

  .column {
    flex-direction: column;
  }

  main {
    flex: 1;
    min-width: 0;
    min-height: 0;
    overflow: auto;
  }

  .row {
    display: flex;
    gap: var(--space-4);
    padding: var(--space-2) var(--space-4);
  }
</style>

<script lang="ts">
  import Plus from "@lucide/svelte/icons/plus";
  import Minus from "@lucide/svelte/icons/minus";
  import Trash2 from "@lucide/svelte/icons/trash-2";
  import Download from "@lucide/svelte/icons/download";
  import { Action, ActionBar, HStack, VStack } from "../../lib/index.js";
  import DemoSection from "../DemoSection.svelte";

  let lastClicked = $state("None yet");
</script>

<DemoSection
  title="Action presentations"
  description="Switch cleanly between text buttons and compact symbolic icon actions through one discriminated union."
  code={`<Action presentation="text" label="Add rule" icon={Plus} surface="solid" tone="info" />
<Action presentation="symbol" icon={Minus} label="Remove rule" tone="danger" surface="outline" />`}
>
  <VStack gap="row">
    <HStack gap="row">
      <Action
        presentation="text"
        label="Add rule"
        icon={Plus}
        surface="solid"
        tone="info"
        onclick={() => (lastClicked = "Add rule")}
      />
      <Action
        presentation="text"
        label="Export"
        icon={Download}
        surface="outline"
        onclick={() => (lastClicked = "Export")}
      />
      <Action
        presentation="text"
        label="Cancel"
        surface="outline"
        onclick={() => (lastClicked = "Cancel")}
      />
      <Action
        presentation="symbol"
        icon={Plus}
        label="Add item"
        surface="outline"
        onclick={() => (lastClicked = "Add item")}
      />
      <Action
        presentation="symbol"
        icon={Minus}
        label="Remove item"
        tone="danger"
        surface="outline"
        onclick={() => (lastClicked = "Remove item")}
      />
      <Action
        presentation="symbol"
        icon={Trash2}
        label="Delete entry"
        tone="danger"
        onclick={() => (lastClicked = "Delete entry")}
      />
    </HStack>
    <span class="action-demo__status" data-testid="action-last-clicked"
      >Last action: {lastClicked}</span
    >
  </VStack>
</DemoSection>

<DemoSection
  title="ActionBar slots and alignment"
  description="Locked status, secondary, and primary regions that wrap cleanly on narrow dialogs and cards."
  code={`<ActionBar align="end">
  {#snippet status()}Saved 2m ago{/snippet}
  {#snippet secondary()}<Action presentation="text" label="Cancel" />{/snippet}
  {#snippet primary()}<Action presentation="text" label="Save" surface="solid" tone="info" />{/snippet}
</ActionBar>`}
>
  <VStack gap="section" dividers>
    <div data-testid="actionbar-end">
      <ActionBar align="end">
        {#snippet status()}Saved 2m ago{/snippet}
        {#snippet secondary()}
          <Action presentation="text" label="Cancel" onclick={() => (lastClicked = "Cancel")} />
        {/snippet}
        {#snippet primary()}
          <Action
            presentation="text"
            label="Save"
            surface="solid"
            tone="info"
            onclick={() => (lastClicked = "Save")}
          />
        {/snippet}
      </ActionBar>
    </div>

    <div data-testid="actionbar-between">
      <ActionBar align="between">
        {#snippet secondary()}
          <Action
            presentation="text"
            label="Reset"
            tone="danger"
            onclick={() => (lastClicked = "Reset")}
          />
        {/snippet}
        {#snippet primary()}
          <Action
            presentation="text"
            label="Apply"
            surface="solid"
            tone="info"
            onclick={() => (lastClicked = "Apply")}
          />
        {/snippet}
      </ActionBar>
    </div>
  </VStack>
</DemoSection>

<style>
  .action-demo__status {
    color: var(--text-muted);
    font-size: var(--font-size-xs);
  }
</style>

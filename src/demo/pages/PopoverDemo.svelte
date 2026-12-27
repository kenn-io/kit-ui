<script lang="ts">
  import SlidersHorizontal from "@lucide/svelte/icons/sliders-horizontal";
  import { Action, Popover, Toggle, VStack } from "../../lib/index.js";
  import DemoSection from "../DemoSection.svelte";

  let open = $state(false);
  let showArchived = $state(false);
  let compactMode = $state(true);
</script>

<DemoSection
  title="Anchored popover"
  description="Click-anchored floating panel with outside-click and Escape dismissal, scroll fade, and focus return."
  code={`<Popover bind:open ariaLabel="Display options">
  {#snippet trigger({ open, toggle })}
    <Action presentation="text" label="Display" icon={SlidersHorizontal} ariaExpanded={open} onclick={toggle} />
  {/snippet}
  {#snippet children({ close })}
    <VStack gap="row">
      <Toggle bind:checked={compactMode} label="Compact rows" />
      <Action presentation="text" label="Done" size="sm" surface="solid" tone="info" onclick={close} />
    </VStack>
  {/snippet}
</Popover>`}
>
  <div data-testid="popover-demo">
    <Popover bind:open ariaLabel="Display options">
      {#snippet trigger({ open: isOpen, toggle })}
        <Action
          presentation="text"
          label="Display"
          icon={SlidersHorizontal}
          ariaExpanded={isOpen}
          onclick={toggle}
        />
      {/snippet}
      {#snippet children({ close })}
        <VStack gap="row">
          <Toggle bind:checked={compactMode} label="Compact rows" />
          <Toggle bind:checked={showArchived} label="Show archived" />
          <Action
            presentation="text"
            label="Done"
            size="sm"
            surface="solid"
            tone="info"
            onclick={close}
          />
        </VStack>
      {/snippet}
    </Popover>
  </div>
</DemoSection>

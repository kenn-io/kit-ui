<script lang="ts">
  import Plus from "@lucide/svelte/icons/plus";
  import { Action, SectionHeading, VStack } from "../../lib/index.js";
  import DemoSection from "../DemoSection.svelte";
</script>

<DemoSection
  title="Section headings"
  description="Single typography scale across h2 and h3 with optional count and trailing actions keeping consistent row height."
  code={`<SectionHeading title="Members" count={4}>
  {#snippet actions()}<Action presentation="text" label="Add" icon={Plus} size="sm" />{/snippet}
</SectionHeading>`}
>
  <VStack gap="section" dividers>
    <div data-testid="section-heading-with-actions">
      <SectionHeading title="Members" count={4}>
        {#snippet actions()}
          <Action presentation="text" label="Add" icon={Plus} size="sm" surface="outline" />
        {/snippet}
      </SectionHeading>
    </div>
    <div data-testid="section-heading-plain">
      <SectionHeading level={3} title="Recent activity" />
    </div>
  </VStack>
</DemoSection>

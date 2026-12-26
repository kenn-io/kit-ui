<script lang="ts">
  import { Card, ResourceState, SegmentedControl, VStack } from "../../lib/index.js";
  import type { ResourceProblem } from "../../lib/index.js";
  import DemoSection from "../DemoSection.svelte";

  type Scenario = "ready" | "loading" | "initial-error" | "stale" | "empty" | "filtered-empty";
  let scenario = $state<Scenario>("ready");
  let retries = $state(0);
  let clears = $state(0);

  const loaded = $derived(scenario !== "loading" && scenario !== "initial-error");
  const itemCount = $derived(scenario === "empty" || scenario === "filtered-empty" ? 0 : 2);
  const filtered = $derived(scenario === "filtered-empty");
  const problem = $derived<ResourceProblem | null>(
    scenario === "initial-error"
      ? { title: "Can't load deployments", detail: "Upstream returned 503", code: 503 }
      : scenario === "stale"
        ? { detail: "Refresh timed out after 10s" }
        : null,
  );
</script>

<DemoSection
  title="Six-state resource presentation"
  description="Handles loading, initial error, stale-content warning, empty, filtered-empty, and ready states through one component."
  code={`<ResourceState
  {loaded}
  {itemCount}
  {problem}
  {filtered}
  emptyTitle="No deployments"
  onretry={reload}
  onclear={clearFilters}
>
  <Card title="prod-us-east">Healthy</Card>
</ResourceState>`}
>
  <VStack gap="section">
    <SegmentedControl
      ariaLabel="Resource scenario"
      value={scenario}
      onchange={(v) => (scenario = v as Scenario)}
      options={[
        { value: "ready", label: "Ready" },
        { value: "loading", label: "Loading" },
        { value: "initial-error", label: "Error" },
        { value: "stale", label: "Stale" },
        { value: "empty", label: "Empty" },
        { value: "filtered-empty", label: "Filtered" },
      ]}
    />

    <div data-testid="resource-state-demo">
      <ResourceState
        {loaded}
        {itemCount}
        {problem}
        {filtered}
        loadingLabel="Loading deployments"
        emptyTitle="No deployments"
        onretry={() => (retries += 1)}
        onclear={() => (clears += 1)}
      >
        <VStack gap="row">
          <Card title="prod-us-east">Healthy</Card>
          <Card title="prod-eu-west">Healthy</Card>
        </VStack>
      </ResourceState>
    </div>

    <span class="resource-demo__readout" data-testid="resource-state-counters">
      retries: {retries}, clears: {clears}
    </span>
  </VStack>
</DemoSection>

<style>
  .resource-demo__readout {
    color: var(--text-muted);
    font-size: var(--font-size-xs);
    font-family: var(--font-mono);
  }
</style>

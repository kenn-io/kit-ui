<script lang="ts">
  import {
    AutoGrid,
    Button,
    Card,
    Chip,
    HStack,
    SplitPane,
    Spread,
    VStack,
  } from "../../lib/index.js";
  import DemoSection from "../DemoSection.svelte";

  let showDetail = $state(false);
  let selectedItem = $state("sessions-01");
  let sideEl = $state<HTMLElement>();

  const items = [
    { id: "sessions-01", title: "Fix sidebar overflow on mobile", meta: "web-app · 4m ago" },
    { id: "sessions-02", title: "Audit token usage across apps", meta: "kit-ui · 18m ago" },
    { id: "sessions-03", title: "Add manual refresh mode", meta: "forge · 1h ago" },
  ];
</script>

<DemoSection
  title="VStack and dividers"
  description="Vertical stack consuming semantic or --space-* tokens with optional 1px dividers and automatic min-width: 0 on children."
  code={`<VStack gap="row" dividers>
  <span>Row one</span>
  <span>Row two</span>
</VStack>`}
>
  <div class="layout-demo__box" data-testid="vstack-demo">
    <VStack gap="row" dividers>
      <div class="layout-demo__truncate" data-testid="vstack-long-child">
        commit/9f8e7d6c5b4a3210fedcba9876543210abcdef1234567890abcdef1234567890
      </div>
      <span>Second stacked row</span>
      <span>Third stacked row</span>
    </VStack>
  </div>
</DemoSection>

<DemoSection
  title="HStack wrapping by default"
  description="Inline cluster that wraps cleanly onto multiple lines when its container narrows."
  code={`<HStack gap="row">
  <Chip>svelte</Chip>
  <Chip>kit-ui</Chip>
</HStack>`}
>
  <div class="layout-demo__box" data-testid="hstack-demo">
    <HStack gap="row">
      <Chip uppercase={false}>alpha-branch</Chip>
      <Chip uppercase={false}>beta-release</Chip>
      <Chip uppercase={false}>gamma-hotfix</Chip>
      <Chip uppercase={false}>delta-preview</Chip>
      <Chip uppercase={false}>epsilon-canary</Chip>
    </HStack>
  </div>
</DemoSection>

<DemoSection
  title="Spread"
  description="Two-ended bar with named start and end snippets so leading text shrinks without pushing trailing controls off-screen."
  code={`<Spread>
  {#snippet start()}<strong>Repository settings</strong>{/snippet}
  {#snippet end()}<Button label="Save" size="sm" surface="solid" tone="info" />{/snippet}
</Spread>`}
>
  <div class="layout-demo__box" data-testid="spread-demo">
    <Spread>
      {#snippet start()}
        <span class="layout-demo__truncate">kenn-io/kit-ui · primary-workspace-configuration</span>
      {/snippet}
      {#snippet end()}
        <HStack gap="field" wrap={false}>
          <Button label="Reset" size="sm" surface="outline" />
          <Button label="Save" size="sm" surface="solid" tone="info" />
        </HStack>
      {/snippet}
    </Spread>
  </div>
</DemoSection>

<DemoSection
  title="AutoGrid"
  description="Intrinsic grid using repeat(auto-fit, minmax(min(var(--kit-grid-min), 100%), 1fr)) — collapses to one column with zero media queries and zero overflow."
  code={`<AutoGrid minWidth="sm" gap="row">
  <Card title="Open">12</Card>
  <Card title="Merged">48</Card>
  <Card title="Draft">3</Card>
</AutoGrid>`}
>
  <div class="layout-demo__box" data-testid="autogrid-demo">
    <AutoGrid minWidth="sm" gap="row">
      <Card title="Open">12 open pull requests</Card>
      <Card title="Merged">48 merged this week</Card>
      <Card title="Draft">3 draft pull requests</Card>
      <Card title="Checks">All required checks green</Card>
    </AutoGrid>
  </div>
</DemoSection>

<DemoSection
  title="SplitPane (resizable + mobile detail mode)"
  description="Bounded-height split workspace with optional SplitResizeHandle, bindable sideRef, left or right sidePosition, and stack or detail mobile behavior."
  code={`<SplitPane
  sidePosition="left"
  sideWidth="sm"
  resizable={{ min: 180, max: 360 }}
  mobileMode="detail"
  {showDetail}
  bind:sideRef={sideEl}
>
  {#snippet side()}…{/snippet}
  {#snippet main()}…{/snippet}
</SplitPane>`}
>
  <div class="layout-demo__split" data-testid="splitpane-demo">
    <SplitPane
      sidePosition="left"
      sideWidth="sm"
      resizable={{ min: 180, max: 360, ariaLabel: "Resize item list" }}
      mobileMode="detail"
      {showDetail}
      bind:sideRef={sideEl}
      sideLabel="Items"
      mainLabel="Selected item"
    >
      {#snippet side()}
        <VStack gap="field" padding={3} as="ul">
          {#each items as item (item.id)}
            <li>
              <Button
                label={item.title}
                surface={selectedItem === item.id ? "soft" : "outline"}
                size="sm"
                onclick={() => {
                  selectedItem = item.id;
                  showDetail = true;
                }}
              />
            </li>
          {/each}
        </VStack>
      {/snippet}
      {#snippet main()}
        <VStack gap="row" padding={4}>
          <Spread>
            {#snippet start()}
              <strong data-testid="split-selected-title"
                >{items.find((item) => item.id === selectedItem)?.title}</strong
              >
            {/snippet}
            {#snippet end()}
              <Button
                label="Back"
                size="sm"
                surface="outline"
                onclick={() => (showDetail = false)}
              />
            {/snippet}
          </Spread>
          <span class="layout-demo__meta" data-testid="split-side-bound"
            >sideRef bound: {sideEl ? "yes" : "no"}</span
          >
        </VStack>
      {/snippet}
    </SplitPane>
  </div>
</DemoSection>

<DemoSection
  title="SplitPane (right side, stack on mobile)"
  description="Set sidePosition=&quot;right&quot; and mobileMode=&quot;stack&quot; for an inspector rail that drops below main content below 760px."
  code={`<SplitPane sidePosition="right" sideWidth={220} mobileMode="stack">
  {#snippet side()}Inspector{/snippet}
  {#snippet main()}Primary workspace{/snippet}
</SplitPane>`}
>
  <div class="layout-demo__split layout-demo__split--short" data-testid="splitpane-right-demo">
    <SplitPane sidePosition="right" sideWidth={220} mobileMode="stack" sideLabel="Inspector">
      {#snippet side()}
        <VStack padding={4}>Inspector rail</VStack>
      {/snippet}
      {#snippet main()}
        <VStack padding={4}>Primary workspace</VStack>
      {/snippet}
    </SplitPane>
  </div>
</DemoSection>

<style>
  .layout-demo__box {
    width: 100%;
    min-width: 0;
  }

  .layout-demo__truncate {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .layout-demo__split {
    display: flex;
    width: 100%;
    height: 220px;
    border: 1px solid var(--border-default);
    border-radius: var(--radius-md);
    overflow: hidden;
    background: var(--bg-surface);
  }

  .layout-demo__split--short {
    height: 140px;
  }

  .layout-demo__meta {
    color: var(--text-muted);
    font-size: var(--font-size-xs);
  }
</style>

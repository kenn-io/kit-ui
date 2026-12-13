<script lang="ts">
  import Button from "../../lib/components/Button.svelte";
  import DateRangePicker from "../../lib/components/DateRangePicker.svelte";
  import {
    daysAgo,
    resolveRange,
    todayStr,
    type RangeSelection,
  } from "../../lib/components/date-range.js";
  import DemoSection from "../DemoSection.svelte";

  const earliestDate = daysAgo(500);

  let selection = $state.raw<RangeSelection>({ mode: "relative", days: 30 });
  const resolved = $derived(resolveRange(selection, earliestDate));

  // External-change hooks: the picker drops a mid-pick draft when the app
  // swaps the committed selection while the popover is closed, and reopens
  // armed to complete a controlled incomplete custom selection. Browser
  // specs drive both paths through these buttons.
  const monthStart = todayStr().slice(0, 8) + "01";

  let pinnedSelection = $state.raw<RangeSelection>({
    mode: "calendar",
    unit: "week",
    anchor: todayStr(),
  });

  let sundaySelection = $state.raw<RangeSelection>({
    mode: "calendar",
    unit: "week",
    anchor: "2026-06-15",
  });
  let typedSelection = $state.raw<RangeSelection>({ mode: "relative", days: 7 });

  const sundayRange = $derived(resolveRange(sundaySelection, undefined, "sunday"));

  let blockSelection = $state.raw<RangeSelection>({
    mode: "custom",
    from: "2025-07-11",
    to: "2026-07-10",
  });
</script>

<DemoSection
  title="Relative / Calendar / Custom"
  description="One trigger, three tabs: rolling presets, steppable day/week/month periods, and a custom from/to span picked with two clicks on the embedded calendar. This instance uses zh-CN to demonstrate localized calendar chrome with locale-independent ISO custom bounds."
  code={`<DateRangePicker
  {selection}
  onSelect={(sel) => (selection = sel)}
  earliestDate="2025-02-16"
  locale="zh-CN"
/>`}
>
  <DateRangePicker
    {selection}
    onSelect={(sel) => (selection = sel)}
    {earliestDate}
    locale="zh-CN"
  />
  <span class="readout">
    <code>{JSON.stringify(selection)}</code>
    <code>resolved: {resolved.from} → {resolved.to}</code>
  </span>
  <div class="external-row">
    <Button
      size="sm"
      surface="soft"
      label="External: mid-pick custom"
      onclick={() => (selection = { mode: "custom", from: monthStart, to: "" })}
    />
    <Button
      size="sm"
      surface="soft"
      label="External: last 30 days"
      onclick={() => (selection = { mode: "relative", days: 30 })}
    />
    <Button
      size="sm"
      surface="soft"
      label="External: last 7 days"
      onclick={() => (selection = { mode: "relative", days: 7 })}
    />
    <Button
      size="sm"
      surface="soft"
      label="External: this calendar month"
      onclick={() => (selection = { mode: "calendar", unit: "month", anchor: monthStart })}
    />
    <Button
      size="sm"
      surface="soft"
      label="External: cross-year custom"
      onclick={() => (selection = { mode: "custom", from: "2025-07-11", to: "2026-07-10" })}
    />
  </div>
</DemoSection>

<DemoSection
  title="Right-aligned with a max date"
  description="align='right' hangs the panel off the trigger's right edge (for toolbar corners); maxDate disables stepping the calendar past today."
  code={`<DateRangePicker {selection} onSelect={...} align="right" maxDate={todayStr()} />`}
>
  <div class="right-rail">
    <DateRangePicker
      selection={pinnedSelection}
      onSelect={(sel) => (pinnedSelection = sel)}
      {earliestDate}
      align="right"
      maxDate={todayStr()}
    />
  </div>
</DemoSection>

<DemoSection
  title="Block trigger"
  description="block stretches the trigger and panel to the container width, for vertical sidebars."
  code={`<DateRangePicker {selection} onSelect={...} block />`}
>
  <div class="sidebar-slot">
    <DateRangePicker
      selection={blockSelection}
      onSelect={(sel) => (blockSelection = sel)}
      {earliestDate}
      block
    />
  </div>
</DemoSection>

<DemoSection
  title="Sunday-start weeks"
  code={'<DateRangePicker weekStart="sunday" {selection} onSelect={onSelect} />'}
>
  <div data-testid="sunday-picker">
    <DateRangePicker
      selection={sundaySelection}
      weekStart="sunday"
      onSelect={(value) => (sundaySelection = value)}
    />
    <output>{sundayRange.from} → {sundayRange.to}</output>
  </div>
</DemoSection>

<DemoSection
  title="Typed dates"
  description="textEntry adds a field for typing dates such as last 30 days, Sep 10 to Oct 20 or since March. A window that matches a preset previews on its pill; anything else previews on the Custom calendar. Enter applies it."
  code={`<DateRangePicker {selection} onSelect={...} maxDate={todayStr()} textEntry />`}
>
  <div data-testid="typed-range-picker">
    <DateRangePicker
      selection={typedSelection}
      onSelect={(sel) => (typedSelection = sel)}
      maxDate={todayStr()}
      textEntry
    />
    <output>{JSON.stringify(typedSelection)}</output>
  </div>
</DemoSection>

<style>
  .readout {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    font-size: var(--font-size-sm);
  }

  .external-row {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3);
  }

  .right-rail {
    display: flex;
    justify-content: flex-end;
    width: 100%;
  }

  .sidebar-slot {
    width: 240px;
    padding: var(--space-4);
    border: 1px dashed var(--border-default);
    border-radius: var(--radius-md);
  }
</style>

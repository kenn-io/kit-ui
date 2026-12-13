<script module lang="ts">
  import { Setting, jsonCodec } from "../../lib/index.js";

  const KEY = "kit-ui:demo:saved-settings";
  const sizes = ["small", "medium", "large"] as const;
  type Size = (typeof sizes)[number];
  const isSize = (value: unknown): value is Size => sizes.some((size) => size === value);
  const size = new Setting<Size>(KEY, "medium", jsonCodec(isSize));
</script>

<script lang="ts">
  import { Button, SegmentedControl } from "../../lib/index.js";
  import { readStored, writeStored } from "../../lib/utils/storage";
  import DemoSection from "../DemoSection.svelte";

  const options = sizes.map((value) => ({
    value,
    label: value[0]!.toUpperCase() + value.slice(1),
  }));
  let stored = $state(readStored(KEY));

  function choose(value: string) {
    if (isSize(value)) size.set(value);
    stored = readStored(KEY);
  }

  function breakStoredValue() {
    writeStored(KEY, '"huge"');
    stored = readStored(KEY);
  }
</script>

<DemoSection
  title="Saved settings"
  description="One setting kept in local storage. It survives a reload, shows its default after a reload when the stored value is not one it accepts, and keeps working for the visit when storage is blocked."
  code={`const size = new Setting("size", "medium", jsonCodec(isSize));

<SegmentedControl
  options={options}
  value={size.value}
  onchange={(value) => size.set(value)}
  ariaLabel="Size"
/>`}
>
  <div class="saved-settings-demo" data-testid="saved-settings-demo">
    <SegmentedControl {options} value={size.value} onchange={choose} ariaLabel="Size" />
    <p class="saved-settings-demo__line">
      Showing <strong data-testid="saved-settings-shown">{size.value}</strong>
    </p>
    <p class="saved-settings-demo__line">
      Stored <code data-testid="saved-settings-stored">{stored ?? "nothing"}</code>
    </p>
    <div>
      <Button label="Store a wrong value" onclick={breakStoredValue} />
    </div>
  </div>
</DemoSection>

<style>
  .saved-settings-demo {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-4);
  }

  .saved-settings-demo__line {
    margin: 0;
    color: var(--text-secondary);
    font-size: var(--font-size-sm);
  }
</style>

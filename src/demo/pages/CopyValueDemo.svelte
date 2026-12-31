<script lang="ts">
  import { Button, CopyValue } from "../../lib/index.js";
  import DemoSection from "../DemoSection.svelte";

  let value = $state("project-a");
  const hash = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
</script>

<DemoSection
  title="Inline values"
  description="Click an ID or path in a sentence to copy it."
  code={
    'Use <CopyValue value="project-a" label="project" /> in <CopyValue value="/tmp/example" label="path" />.'
  }
>
  <p>
    Use <CopyValue value="project-a" label="project" /> in
    <CopyValue value="/tmp/example" label="path" />.
  </p>
</DemoSection>

<DemoSection
  title="Changing value"
  description="A new value clears the last copy result."
  code={'<CopyValue {value} label="project" />'}
>
  <CopyValue {value} label="project" />
  <Button size="sm" onclick={() => (value = value === "project-a" ? "project-b" : "project-a")}>
    Change value
  </Button>
</DemoSection>

<DemoSection title="Muted parent" code={'<CopyValue value="project-a" label="project" />'}>
  <p data-testid="muted-value" style="color: var(--text-muted)">
    Project <CopyValue value="project-a" label="project" /> is ready.
  </p>
</DemoSection>

<DemoSection title="Long value" code={'<CopyValue value={hash} label="hash" wrap />'}>
  <div data-testid="wrapped-value" style="max-width: 260px">
    <CopyValue value={hash} label="hash" wrap />
  </div>
</DemoSection>

<DemoSection title="Grid" code={'<CopyValue value={hash} label="hash" wrap />'}>
  <div
    data-testid="value-grid"
    style="display: grid; grid-template-columns: 1fr 1fr; max-width: 320px; gap: var(--space-2)"
  >
    <CopyValue
      value="/projects/example/long-directory-name/configuration/settings.toml"
      label="path"
    />
    <CopyValue value={hash} label="hash" wrap />
  </div>
</DemoSection>

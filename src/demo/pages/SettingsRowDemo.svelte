<script lang="ts">
  import {
    SelectDropdown,
    SettingsRow,
    SettingsSection,
    TextInput,
    Toggle,
  } from "../../lib/index.js";
  import DemoSection from "../DemoSection.svelte";

  let autoSave = $state(true);
  let branchPrefix = $state("feat/");
  let mergeMethod = $state("squash");
</script>

<DemoSection
  title="Settings rows inside SettingsSection"
  description="Label on the left, control on the right, stacking vertically below 640px."
  code={`<SettingsSection title="Repository">
  <SettingsRow label="Auto-save drafts">
    {#snippet control()}<Toggle bind:checked={autoSave} ariaLabel="Auto-save drafts" />{/snippet}
  </SettingsRow>
  <SettingsRow label="Branch prefix" forId="branch-prefix" hint="Lowercase ASCII and slashes">
    {#snippet control()}<TextInput id="branch-prefix" bind:value={branchPrefix} />{/snippet}
  </SettingsRow>
</SettingsSection>`}
>
  <div class="settings-row-demo__frame" data-testid="settings-row-demo">
    <SettingsSection title="Repository">
      <SettingsRow label="Auto-save drafts">
        {#snippet control()}
          <Toggle bind:checked={autoSave} ariaLabel="Auto-save drafts" />
        {/snippet}
      </SettingsRow>
      <SettingsRow
        label="Branch prefix"
        forId="demo-branch-prefix"
        hint="Lowercase ASCII and slashes"
        hintId="demo-branch-prefix-hint"
      >
        {#snippet control()}
          <TextInput
            id="demo-branch-prefix"
            bind:value={branchPrefix}
            ariaDescribedby="demo-branch-prefix-hint"
          />
        {/snippet}
      </SettingsRow>
      <SettingsRow label="Merge method">
        {#snippet control()}
          <SelectDropdown
            title="Merge method"
            value={mergeMethod}
            onchange={(v) => (mergeMethod = v)}
            options={[
              { value: "squash", label: "Squash" },
              { value: "rebase", label: "Rebase" },
              { value: "merge", label: "Merge commit" },
            ]}
          />
        {/snippet}
      </SettingsRow>
    </SettingsSection>
  </div>
</DemoSection>

<style>
  .settings-row-demo__frame {
    width: 100%;
    max-width: 560px;
  }
</style>

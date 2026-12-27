# SettingsRow

Standard single-column setting row for use inside
[SettingsSection](settings-layout.md). Places the label (and optional factual
constraint hint) on the leading edge and the control snippet on the trailing
edge, stacking vertically at `<= 640px`.

- Pass `forId` whenever the control is a native labelable element (`TextInput`,
  `NumberInput`) so clicking the label focuses the input.
- Omit `hint` unless it communicates a concrete format or constraint the label
  cannot convey.

```svelte
<SettingsSection title="Repository">
  <SettingsRow label="Branch prefix" forId="branch-prefix" hint="Lowercase ASCII and slashes">
    {#snippet control()}
      <TextInput id="branch-prefix" bind:value={branchPrefix} />
    {/snippet}
  </SettingsRow>
</SettingsSection>
```

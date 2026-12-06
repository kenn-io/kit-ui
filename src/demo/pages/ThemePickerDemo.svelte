<script lang="ts">
  import { ThemePicker, Toggle } from "../../lib/index.js";
  import DemoSection from "../DemoSection.svelte";

  let hostChoice = $state<string | null>("slate");
  let hostRequest = $state<string | null>(null);
  let hostDeclines = $state(false);
</script>

<DemoSection
  title="Workspace themes"
  description="Each card previews a theme in the current mode. Choosing one sets it through the theme store, which persists it; the gallery follows."
  code={`import "@kenn-io/kit-ui/theme.css";
import "@kenn-io/kit-ui/themes.css";

<ThemePicker />`}
>
  <div class="picker">
    <ThemePicker />
  </div>
</DemoSection>

<DemoSection
  title="Owned by the app"
  description="With a value, the picker only reports the choice. Use this when a host's settings own the theme. A host can also set the selected card fill. This example uses a stronger fill in dark mode. A host that declines a request keeps its value, and the picker goes back to it."
  code={`<ThemePicker value={choice} onchange={(name) => (choice = name)} defaultTheme={null} />`}
>
  <div class="picker" data-testid="owned-picker">
    <ThemePicker
      value={hostChoice}
      onchange={(name) => {
        hostRequest = name;
        if (!hostDeclines) hostChoice = name;
      }}
      defaultTheme={null}
      ariaLabel="Host theme"
    />
    <Toggle bind:checked={hostDeclines} label="Host declines requests" />
    <span class="readout">
      choice: <code data-testid="owned-choice">{hostChoice}</code> · last request:
      <code data-testid="owned-request">{hostRequest ?? "none"}</code>
    </span>
  </div>
</DemoSection>

<style>
  .picker {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    width: 100%;
    max-width: 640px;
  }

  :global(.dark) .picker[data-testid="owned-picker"] {
    --kit-theme-picker-selected-fill: color-mix(in srgb, var(--accent-blue) 16%, var(--bg-surface));
  }

  .readout {
    font-size: var(--font-size-sm);
    color: var(--text-muted);
  }
</style>

<script lang="ts">
  import { ThemePicker } from "../../lib/index.js";
  import DemoSection from "../DemoSection.svelte";

  let hostChoice = $state<string | null>("slate");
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
  description="With a value, the picker only reports the choice. Use this when a host's settings own the theme."
  code={`<ThemePicker value={choice} onchange={(name) => (choice = name)} defaultTheme={null} />`}
>
  <div class="picker" data-testid="owned-picker">
    <ThemePicker
      value={hostChoice}
      onchange={(name) => (hostChoice = name)}
      defaultTheme={null}
      ariaLabel="Host theme"
    />
    <span class="readout">choice: <code data-testid="owned-choice">{hostChoice}</code></span>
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

  .readout {
    font-size: var(--font-size-sm);
    color: var(--text-muted);
  }
</style>

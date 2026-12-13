<script lang="ts">
  import { initTheme, setThemeMode } from "../../../src/lib/stores/theme.svelte";

  // An app that sets up its theme from an effect, as msgvault's appearance
  // setup does.
  $effect(() => {
    initTheme({ storageKey: "kit-ui-test-effect-theme" });
    setThemeMode("dark");
  });
</script>

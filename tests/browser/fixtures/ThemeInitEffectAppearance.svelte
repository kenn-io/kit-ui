<script lang="ts">
  import {
    initTheme,
    setHighContrast,
    setThemeMode,
    setThemeName,
  } from "../../../src/lib/stores/theme.svelte";

  // An app that sets up its whole appearance from one effect: mode, contrast,
  // and a named theme.
  $effect(() => {
    initTheme({ storageKey: "kit-ui-test-effect-appearance" });
    setThemeMode("dark");
    setHighContrast(true);
    setThemeName("harbor");
  });
</script>

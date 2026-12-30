<script lang="ts">
  import { onMount } from "svelte";
  import { appShortcuts } from "../../../src/lib/utils/shortcuts.js";

  // An app part that brings shortcuts of its own, live while it is mounted.
  let { scope }: { scope: string } = $props();
  onMount(() => appShortcuts.pushScope(scope));
</script>

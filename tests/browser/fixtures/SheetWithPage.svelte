<script lang="ts">
  import ShortcutSheet from "../../../src/lib/components/ShortcutSheet.svelte";
  import ScopedShortcuts from "./ScopedShortcuts.svelte";
</script>

<!-- A page part with shortcuts of its own that appears together with the sheet. -->
<ScopedShortcuts scope="item" />
<ShortcutSheet groups={[{ title: "Inbox", items: [{ label: "Archive", keys: ["Ctrl", "E"] }] }]} />

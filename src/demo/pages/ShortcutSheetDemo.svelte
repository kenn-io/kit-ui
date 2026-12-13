<script lang="ts">
  import { Button, ShortcutSheet, type ShortcutGroup } from "../../lib/index.js";
  import DemoSection from "../DemoSection.svelte";

  let open = $state(false);
  let openRepeated = $state(false);
  let openLocalized = $state(false);

  // Apps list the same heading or action once per context; neither has to be
  // unique.
  const repeated: ShortcutGroup[] = [
    {
      title: "List",
      items: [
        { label: "Open", keys: ["↵"] },
        { label: "Open", keys: ["o"] },
      ],
    },
    { title: "List", items: [{ label: "Open", keys: ["Ctrl", "O"] }] },
  ];

  const groups: ShortcutGroup[] = [
    {
      title: "Navigation",
      items: [
        { label: "Open command palette", keys: ["Ctrl", "K"] },
        { label: "Find in session", keys: ["Ctrl", "F"], alternate: ["/"] },
        { label: "Go to session when find is closed", keys: ["Ctrl", "G"] },
        { label: "Close palette, modal, or find", keys: ["Esc"] },
      ],
    },
    {
      title: "Messages",
      items: [
        { label: "Next message", keys: ["j"], alternate: ["↓"] },
        { label: "Previous message", keys: ["k"], alternate: ["↑"] },
        { label: "Next user prompt", keys: ["Shift", "J"] },
        { label: "Previous user prompt", keys: ["Shift", "K"] },
        { label: "Jump to a prompt", keys: ["t"] },
      ],
    },
    {
      title: "Sessions",
      items: [
        { label: "Next session", keys: ["]"] },
        { label: "Previous session", keys: ["["] },
      ],
    },
    {
      title: "Actions",
      items: [
        { label: "Toggle sort order", keys: ["o"] },
        { label: "Trigger sync", keys: ["r"] },
        { label: "Star or unstar session", keys: ["s"] },
        { label: "Export session", keys: ["e"] },
        { label: "Show shortcuts", keys: ["?"] },
      ],
    },
  ];
</script>

<DemoSection
  title="Shortcut sheet"
  description="A two-column modal of shortcuts under plain headings. Typing in the search box keeps the shortcuts whose action or keys match."
  code={`{#if open}
  <ShortcutSheet
    onclose={() => (open = false)}
    groups={[
      {
        title: "Navigation",
        items: [
          { label: "Open command palette", keys: ["Ctrl", "K"] },
          { label: "Find in session", keys: ["Ctrl", "F"], alternate: ["/"] },
        ],
      },
    ]}
  />
{/if}`}
>
  <Button label="Show shortcuts" onclick={() => (open = true)} />
  {#if open}
    <ShortcutSheet {groups} onclose={() => (open = false)} />
  {/if}
  <Button label="Show repeated names" onclick={() => (openRepeated = true)} />
  {#if openRepeated}
    <ShortcutSheet groups={repeated} onclose={() => (openRepeated = false)} />
  {/if}
  <Button label="Show localized labels" onclick={() => (openLocalized = true)} />
  {#if openLocalized}
    <ShortcutSheet
      {groups}
      onclose={() => (openLocalized = false)}
      title="Raccourcis clavier"
      searchLabel="Rechercher"
      searchPlaceholder="Rechercher un raccourci"
      clearLabel="Effacer la recherche"
      closeLabel="Fermer"
      alternateLabel="ou"
    />
  {/if}
</DemoSection>

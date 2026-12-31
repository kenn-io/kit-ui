<script lang="ts">
  import DetailDrawer from "../../../src/lib/components/DetailDrawer.svelte";
  import MentionTextarea from "../../../src/lib/components/MentionTextarea.svelte";
  import Modal from "../../../src/lib/components/Modal.svelte";
  import SelectDropdown from "../../../src/lib/components/SelectDropdown.svelte";
  import TextInput from "../../../src/lib/components/TextInput.svelte";
  import Typeahead from "../../../src/lib/components/Typeahead.svelte";

  // A form in a dialog, with every way a list can open over it.
  interface Props {
    kind: "modal" | "drawer";
  }

  let { kind }: Props = $props();
  const Dialog = $derived(kind === "modal" ? Modal : DetailDrawer);
  const options = [
    { value: "low", name: "low", label: "Low" },
    { value: "high", name: "high", label: "High" },
  ];

  let open = $state(false);
  let priority = $state("low");
  let assignee = $state("low");
  let description = $state("");
</script>

<button onclick={() => (open = true)}>New issue</button>
{#if open}
  <Dialog title="New issue" onclose={() => (open = false)}>
    <TextInput ariaLabel="Title" />
    <SelectDropdown
      title="Priority"
      {options}
      value={priority}
      onchange={(next) => (priority = next)}
    />
    <Typeahead
      placeholder="Assignee"
      fallbackLabel="Nobody"
      {options}
      value={assignee}
      onselect={(name) => void (assignee = name)}
    />
    <MentionTextarea
      bind:value={description}
      ariaLabel="Description"
      search={(query) =>
        [{ id: "ada", label: "Ada", insert: "ada" }].filter((item) => item.id.startsWith(query))
      }
    />
  </Dialog>
{/if}

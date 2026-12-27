<script lang="ts">
  import { ListEditor, TextInput } from "../../lib/index.js";
  import DemoSection from "../DemoSection.svelte";

  interface ArgRow {
    id: number;
    value: string;
  }

  let nextId = 3;
  let args = $state<ArgRow[]>([
    { id: 1, value: "--color=always" },
    { id: 2, value: "--strict" },
  ]);

  function addArg() {
    args = [...args, { id: nextId++, value: "" }];
  }

  function removeArg(index: number) {
    args = args.filter((_, i) => i !== index);
  }
</script>

<DemoSection
  title="Editable argument list"
  description="Pairs each row with a compact symbolic minus action and restores focus to the previous row (or the Add button when empty) on removal."
  code={`<ListEditor
  items={args}
  itemLabel="argument"
  key={(item) => item.id}
  onAdd={addArg}
  onRemove={removeArg}
>
  {#snippet row(item, index)}
    <TextInput bind:value={item.value} ariaLabel={\`Argument \${index + 1}\`} />
  {/snippet}
</ListEditor>`}
>
  <div class="list-editor-demo__frame" data-testid="list-editor-demo">
    <ListEditor
      items={args}
      itemLabel="argument"
      key={(item) => item.id}
      onAdd={addArg}
      onRemove={removeArg}
    >
      {#snippet row(item, index)}
        <TextInput
          bind:value={item.value}
          placeholder="--flag"
          ariaLabel={`Argument ${index + 1}`}
        />
      {/snippet}
    </ListEditor>
  </div>
</DemoSection>

<style>
  .list-editor-demo__frame {
    width: 100%;
    max-width: 420px;
  }
</style>

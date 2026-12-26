# ListEditor

Editable vertical list where each row pairs consumer-provided inputs with a
compact symbolic minus action (`Action` with `presentation="symbol"`) and a
single `+ Add` button below.

## Focus management

- Clicking the add button appends a row and focuses its first focusable input.
- Removing a row restores focus to the previous row's input, or to the add
  button when the last row is removed.

```svelte
<ListEditor
  items={args}
  itemLabel="argument"
  key={(item) => item.id}
  onAdd={addArg}
  onRemove={removeArg}
>
  {#snippet row(item, index)}
    <TextInput bind:value={item.value} ariaLabel={`Argument ${index + 1}`} />
  {/snippet}
</ListEditor>
```

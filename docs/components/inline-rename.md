# InlineRename

A text field that takes the place of a name while the user changes it. Render
it instead of the name, and stop rendering it when `onclose` runs.

```svelte
<script lang="ts">
  import { InlineRename } from "@kenn-io/kit-ui";

  let renaming = $state(false);
  let openButton = $state<HTMLButtonElement>();

  async function save(name: string): Promise<string | void> {
    if (!name) return "Enter a name.";
    const response = await renameView(view.id, name);
    if (!response.ok) return "Couldn't rename the view.";
  }
</script>

{#if renaming}
  <InlineRename
    name={view.name}
    ariaLabel={`Rename ${view.name}`}
    onsave={save}
    onclose={() => (renaming = false)}
    returnFocus={() => openButton}
  />
{:else}
  <button bind:this={openButton} ondblclick={() => (renaming = true)}>{view.name}</button>
{/if}
```

## Props

| Prop          | Type                                   | Default | Notes                                                                                                                             |
| ------------- | -------------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `name`        | `string`                               | —       | The current name. The field starts with it, focused and selected                                                                  |
| `ariaLabel`   | `string`                               | —       | Accessible name of the field                                                                                                      |
| `onsave`      | `(name: string) => InlineRenameResult` | —       | Gets the trimmed name, which may be blank. May return a promise. See below for the result                                         |
| `onclose`     | `() => void`                           | —       | The rename ended, saved or not. Stop rendering the field                                                                          |
| `returnFocus` | `() => HTMLElement \| null`            | —       | The control that gets focus afterwards. Called after the page has updated, so it can return a control that the field had replaced |
| `saveOnBlur`  | `boolean`                              | `false` | Save when focus leaves the component. Otherwise the field stays open                                                              |
| `size`        | `"sm" \| "md" \| "lg"`                 | `"sm"`  | TextInput heights                                                                                                                 |
| `disabled`    | `boolean`                              | `false` | Blocks typing and saving. The rename can still be cancelled                                                                       |
| `actions`     | `Snippet<[InlineRenameActions]>`       | —       | Buttons after the field. Gets `{ name, saving, save, cancel }`, where `name` is the text as typed                                 |
| `class`       | `string`                               | `""`    |                                                                                                                                   |

## What onsave returns

- Nothing: the name was saved, and the field closes.
- A message: the save failed. The field stays open with the typed text and
  shows the message below it.
- `false`: the save failed, and the app reports it elsewhere. The field stays
  open.

If `onsave` throws or its promise rejects, the field shows the error's message.
Catch errors yourself when that text is not meant for users.

While a promise is pending the field is read-only, and Enter, Escape and
leaving the field do nothing. A name that did not change closes the field
without a call to `onsave`.

## Keys and focus

- Enter saves. Escape restores the old name.
- Escape goes through the shared layer stack (see
  [`escapeLayer`](../utilities.md)), so the press does not also close a dialog
  or drawer around the field. This holds wherever focus is while the field is
  open.
- Keys that an input method uses to compose text neither save nor cancel.
- After Enter, Escape or a button in `actions`, focus goes to `returnFocus`.
  When the user has moved to another control, focus stays there.

## Where NOT to use it

- A rename in its own dialog: use `Modal` with `FormField`.
- Text that wraps over several lines, such as a description.

# FolderBrowser

Browse folders inside an app's dialog. The app loads folders, owns the current path and editable text, and displays any loading errors beside the browser.

```svelte
<script lang="ts">
  import { FolderBrowser, type FolderBrowserEntry } from "@kenn-io/kit-ui";

  let path = $state("/");
  let text = $state(path);
  let parent = $state<string | undefined>();
  let folders = $state<FolderBrowserEntry[]>([]);
  let error = $state("");
  let request = 0;
  let edits = 0;

  async function browse(next: string) {
    const currentRequest = ++request;
    const editsAtRequest = edits;
    try {
      const result = await loadFolders(next); // supplied by the app
      if (currentRequest !== request) return;
      path = result.path;
      parent = result.parent;
      folders = result.folders;
      if (edits === editsAtRequest) text = result.path;
      error = "";
    } catch {
      if (currentRequest === request) error = "Could not load folders.";
    }
  }
</script>

<FolderBrowser
  {path}
  {parent}
  {folders}
  bind:text={
    () => text,
    (value) => {
      text = value;
      edits++;
    }
  }
  onnavigate={browse}
/>
{#if error}<p role="alert">{error}</p>{/if}
```

Set `path` to the folder whose contents are shown after a load. Refresh requests that path even if the field has been edited. The app sets `text` after a successful load, including a reload of the same path; retain edits made while a request is in flight. Typed paths are forwarded with their spaces intact; a whitespace-only entry shows an error until the field is edited. Apps can normalize paths in `onnavigate`.

## Props

| Prop           | Type                            | Default                               | Notes                                                        |
| -------------- | ------------------------------- | ------------------------------------- | ------------------------------------------------------------ |
| `path`         | `string`                        | required                              | Folder shown in the list                                     |
| `parent`       | `string`                        | —                                     | Up is disabled when absent or empty                          |
| `folders`      | `readonly FolderBrowserEntry[]` | required                              | Entries in display order; each has `name` and `path`         |
| `onnavigate`   | `(path: string) => void`        | required                              | Called for a folder, Up, Refresh, or Enter in the path field |
| `text`         | `string`                        | required                              | Bindable path field                                          |
| `showHidden`   | `boolean`                       | `false`                               | Bindable; persists when folders change                       |
| `pathLabel`    | `string`                        | `"Folder path"`                       | Path field accessible name                                   |
| `upLabel`      | `string`                        | `"Up"`                                | Up button accessible name                                    |
| `refreshLabel` | `string`                        | `"Refresh"`                           | Refresh button accessible name                               |
| `listLabel`    | `string`                        | `"Folders"`                           | Folder list accessible name                                  |
| `blankLabel`   | `string`                        | `"Enter a folder path."`              | Message shown for a blank path                               |
| `emptyLabel`   | `string`                        | `"No folders here."`                  | Shown when no folders are visible                            |
| `hiddenLabel`  | `(count: number) => string`     | `count => \`Show hidden (${count})\`` | Checkbox label                                               |
| `class`        | `string`                        | `""`                                  | Extra root class                                             |

Folders whose names begin with a dot are hidden until the checkbox is selected. The checkbox appears only when the current list contains hidden folders. Folder rows are buttons, so Tab and Enter work with a keyboard.

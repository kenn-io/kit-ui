# FolderBrowser

Browse folders inside an app's dialog. The app loads folders, owns the current path and editable text, and passes load errors back so the browser shows them in its list, with an optional Retry.

```svelte
<script lang="ts">
  import { FolderBrowser, type FolderBrowserEntry } from "@kenn-io/kit-ui";

  let path = $state("/");
  let text = $state(path);
  let parent = $state<string | undefined>();
  let folders = $state<FolderBrowserEntry[]>([]);
  let loading = $state(false);
  let error = $state("");
  let failedTarget = path;
  let request = 0;
  let edits = 0;

  async function browse(next: string) {
    const currentRequest = ++request;
    const editsAtRequest = edits;
    loading = true;
    error = "";
    try {
      const result = await loadFolders(next); // supplied by the app
      if (currentRequest !== request) return;
      path = result.path;
      parent = result.parent;
      folders = result.folders;
      if (edits === editsAtRequest) text = result.path;
      error = "";
    } catch {
      if (currentRequest !== request) return;
      failedTarget = next;
      error = "Could not load folders.";
    } finally {
      if (currentRequest === request) loading = false;
    }
  }
</script>

<FolderBrowser
  {path}
  {parent}
  {folders}
  {loading}
  bind:text={
    () => text,
    (value) => {
      text = value;
      edits++;
    }
  }
  {error}
  onretry={() => browse(failedTarget)}
  onnavigate={browse}
/>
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
| `loading`      | `boolean`                       | `false`                               | Replaces the list with a loading indicator while true        |
| `loadingLabel` | `string`                        | `"Loading…"`                          | Loading text shown while `loading` is true                   |
| `hiddenLabel`  | `(count: number) => string`     | `count => \`Show hidden (${count})\`` | Checkbox label                                               |
| `error`        | `string`                        | —                                     | Why the last read failed; shows in the list frame            |
| `onretry`      | `() => void`                    | —                                     | Shows a Retry button beside `error` when set                 |
| `retryLabel`   | `string`                        | `"Retry"`                             | Retry button label                                           |
| `errorContent` | `Snippet<[string]>`             | —                                     | Replaces the default message and Retry; receives `error`     |
| `class`        | `string`                        | `""`                                  | Extra root class                                             |

Folders whose names begin with a dot are hidden until the checkbox is selected. The checkbox appears only when the current list contains hidden folders. Folder rows are buttons, so Tab and Enter work with a keyboard.

While `loading` is true (and `error` is unset), a spinner and `loadingLabel` replace the folder list, the empty text, and the Show hidden checkbox inside the list frame. While `error` is set, it replaces the folder list, the empty text, and the Show hidden checkbox inside the list frame. The path field, Up, and Refresh stay usable. Set `error` when a read fails and clear it when a read succeeds. Retry re-runs whatever request `onretry` makes, which need not be `path`; record the target when a load fails, so Retry repeats it even if another request starts while the error is shown. On touch screens the error area sets `--control-height-sm` to 44px, so the default Retry and any `size="sm"` `Button` in `errorContent` reach it; other controls in `errorContent` own their touch sizing.

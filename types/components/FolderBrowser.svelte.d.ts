import type { FolderBrowserEntry } from "./folder-browser.js";
export type { FolderBrowserEntry };
import type { Snippet } from "svelte";
interface Props {
    /** The folder the list shows. The app sets it after each load. */
    path: string;
    /** The folder Up opens. Absent or empty disables Up. */
    parent?: string;
    /** Folders to list, in the app's order. */
    folders: readonly FolderBrowserEntry[];
    /** Asks the app to open a folder: a row, Up (`parent`), Refresh (`path`),
     * or Enter in the path field (the text as typed, unless it's blank). The
     * app loads it, then sets `path`, `parent`, `folders`, and `text`. */
    onnavigate: (path: string) => void;
    /** The path field's content (bindable). The app owns it: it writes the
     * loaded path here and leaves it alone when the person typed meanwhile. */
    text: string;
    /** Whether folders starting with a dot are listed (bindable). Persists
     * across folders. */
    showHidden?: boolean;
    pathLabel?: string;
    upLabel?: string;
    refreshLabel?: string;
    listLabel?: string;
    emptyLabel?: string;
    /** Shows a loading indicator in place of the list while the app reads a folder. */
    loading?: boolean;
    loadingLabel?: string;
    /** Shown under the path field when Enter is pressed on blank text. */
    blankLabel?: string;
    hiddenLabel?: (count: number) => string;
    /** Why the last read failed; replaces the list while set. */
    error?: string;
    /** Shows Retry beside the error. */
    onretry?: () => void;
    retryLabel?: string;
    /** Replaces the default error message and Retry. Receives `error`. */
    errorContent?: Snippet<[string]>;
    class?: string;
}
declare const FolderBrowser: import("svelte").Component<Props, {}, "text" | "showHidden">;
type FolderBrowser = ReturnType<typeof FolderBrowser>;
export default FolderBrowser;

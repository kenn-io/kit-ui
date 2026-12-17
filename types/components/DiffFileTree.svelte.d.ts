import type { Snippet } from "svelte";
import { type DiffFileChangeFilter, type DiffFileEntry, type DiffViewerFile, type GroupedDiffFiles } from "./diff-viewer.js";
interface Props {
    files: readonly DiffViewerFile[];
    /** Precomputed grouped result; when omitted, `DiffFileTree` groups `files`
     * with `query`, `filter`, `separateDeleted`, and `autoCollapseDeletedThreshold`. */
    grouped?: GroupedDiffFiles<DiffViewerFile> | undefined;
    selectedPath?: string | null | undefined;
    onSelect?: ((path: string) => void) | undefined;
    /** Search filter text (bindable). */
    query?: string | undefined;
    /** Change-type filter (`"all"`, `"changed"`, `"deleted"`, bindable). */
    filter?: DiffFileChangeFilter | undefined;
    /** Set or map of file paths marked viewed. */
    viewedPaths?: Readonly<Record<string, boolean>> | ReadonlySet<string> | undefined;
    /** Show the search box (`"auto"` shows when `files.length > 1`). */
    showSearch?: boolean | "auto" | undefined;
    /** Show the All / Changed / Deleted segmented control (`"auto"` shows when
     * both changed and deleted files exist). */
    showChangeFilter?: boolean | "auto" | undefined;
    /** Separate deleted files into their own directory groups after changed files. */
    separateDeleted?: boolean | undefined;
    /** Auto-collapse deleted directory groups with at least this many files
     * (default `5`; set `0` or `false` to disable). */
    autoCollapseDeletedThreshold?: number | false | undefined;
    rootLabel?: string | undefined;
    searchPlaceholder?: string | undefined;
    searchAriaLabel?: string | undefined;
    changeFilterAriaLabel?: string | undefined;
    emptyLabel?: string | undefined;
    viewedAriaLabel?: string | undefined;
    ariaLabel?: string | undefined;
    /** Bindable search input element for keyboard shortcuts (e.g. `/`). */
    searchInputEl?: HTMLInputElement | undefined;
    /** Custom content above the search input and file list (e.g. Overview & PR
     * entry or commit list). */
    top?: Snippet | undefined;
    /** Optional trailing content rendered inside each file row before stats. */
    fileTrailing?: Snippet<[DiffFileEntry<DiffViewerFile>]> | undefined;
    class?: string | undefined;
}
declare const DiffFileTree: import("svelte").Component<Props, {}, "query" | "filter" | "searchInputEl">;
type DiffFileTree = ReturnType<typeof DiffFileTree>;
export default DiffFileTree;

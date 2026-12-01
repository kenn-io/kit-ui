import type { PaletteCommand, PaletteLeaf } from "./command-palette.js";
export type { PaletteCommand, PaletteLeaf };
interface Props {
    /** Whether the palette is showing (bindable). */
    open?: boolean;
    commands: PaletteCommand[];
    /** Run a leaf command (the palette closes first). */
    onrun: (command: PaletteCommand, query: string) => void;
    /** Search text used on each open. */
    initialQuery?: string;
    /** Extra commands following all matches for a non-empty query. */
    fallbacks?: (query: string) => PaletteLeaf[];
    /** Ids shown under `recentLabel` while the query is empty. */
    recentIds?: string[];
    placeholder?: string;
    emptyLabel?: string;
    recentLabel?: string;
    navigateLabel?: string;
    runLabel?: string;
    closeLabel?: string;
    ariaLabel?: string;
    class?: string;
}
declare const CommandPalette: import("svelte").Component<Props, {}, "open">;
type CommandPalette = ReturnType<typeof CommandPalette>;
export default CommandPalette;

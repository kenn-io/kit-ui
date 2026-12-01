import type { Component } from "svelte";
export interface PaletteCommand {
    id: string;
    label: string;
    /** Group header the command sorts under. */
    section?: string;
    /** Extra match text (synonyms) — searched but not displayed. */
    keywords?: string;
    /** Shortcut combo displayed as a KbdBadge, e.g. "mod+shift+p". */
    combo?: string;
    disabled?: boolean;
    /** Decorative leading icon, rendered at 16px. */
    icon?: Component;
    children?: PaletteLeaf[];
}
export type PaletteLeaf = Omit<PaletteCommand, "children">;

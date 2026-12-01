import type { Component } from "svelte";
export interface SidebarView {
    id: string;
    label: string;
    href: string;
}
/** A run of views under an optional heading. `heading: null` renders no heading. */
export interface SidebarViewRun {
    heading: string | null;
    views: SidebarView[];
}
export interface SidebarSection {
    id: string;
    label: string;
    href: string;
    /** An icon component, such as one from @lucide/svelte. Rendered at size 16. */
    icon: Component;
    /** Empty when the section has no views. */
    viewRuns: SidebarViewRun[];
}
export interface SidebarGroup {
    label: string | null;
    sections: SidebarSection[];
    /**
     * Places the group at the bottom of the panel, above the footer, apart
     * from the groups before it. List end groups last.
     */
    end?: boolean;
}
export interface SidebarLocation {
    section: string | null;
    view: string | null;
}

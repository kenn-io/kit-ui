import type { Component } from "svelte";
export interface SettingsCategory {
    id: string;
    label: string;
    /** Categories sharing a group get a muted heading rendered above their
     * run; ungrouped categories render as before. */
    group?: string;
    /** Muted one-liner under the label describing the category. */
    summary?: string;
    /** An icon component, such as one from @lucide/svelte, shown before the
     * label. Rendered at size 16. */
    icon?: Component;
}

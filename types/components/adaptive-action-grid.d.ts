import type { Snippet } from "svelte";
export type AdaptiveActionGridMode = "row" | "grid" | "compact";
export type AdaptiveActionGridFrame = "none" | "outline";
export type AdaptiveActionGridRadius = "none" | "sm" | "md" | "lg" | "pill";
export type AdaptiveActionGridSpace = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export type AdaptiveActionGridLayout = "adaptive" | "fill";
export interface AdaptiveActionGridItem {
    /** Stable unique key for this item. */
    id: string;
    /** Control or compound control rendered in the item wrapper. */
    content: Snippet;
}

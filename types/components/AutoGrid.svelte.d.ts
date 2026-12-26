import type { GridMinWidth, LayoutGap, StackTag } from "./layout.js";
export type { GridMinWidth, LayoutGap, StackTag };
import type { Snippet } from "svelte";
interface Props {
    /** Minimum column track width before wrapping to fewer columns (sm=12rem, md=16rem, lg=22rem). */
    minWidth?: GridMinWidth;
    /** Spacing between grid cells, from kit-ui's semantic or --space-* tokens. */
    gap?: LayoutGap;
    /** Semantic HTML wrapper element. */
    as?: StackTag;
    ariaLabel?: string;
    role?: string;
    class?: string;
    children: Snippet;
}
declare const AutoGrid: import("svelte").Component<Props, {}, "">;
type AutoGrid = ReturnType<typeof AutoGrid>;
export default AutoGrid;

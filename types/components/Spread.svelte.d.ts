import type { InlineAlign, LayoutGap, StackTag } from "./layout.js";
export type { InlineAlign, LayoutGap, StackTag };
import type { Snippet } from "svelte";
interface Props {
    /** Spacing between the leading and trailing regions. */
    gap?: LayoutGap;
    /** Cross-axis alignment of the two ends. */
    align?: InlineAlign;
    /** Wraps cleanly onto a second line on narrow viewports by default. */
    wrap?: boolean;
    /** Semantic HTML wrapper element. */
    as?: StackTag;
    ariaLabel?: string;
    role?: string;
    class?: string;
    /** Leading content (shrinks cleanly on narrow widths). */
    start: Snippet;
    /** Trailing content (controls, actions, metadata). */
    end: Snippet;
}
declare const Spread: import("svelte").Component<Props, {}, "">;
type Spread = ReturnType<typeof Spread>;
export default Spread;

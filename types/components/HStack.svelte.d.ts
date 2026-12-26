import type { InlineAlign, InlineJustify, LayoutGap, StackTag } from "./layout.js";
export type { InlineAlign, InlineJustify, LayoutGap, StackTag };
import type { Snippet } from "svelte";
interface Props {
    /** Spacing between inline children, from kit-ui's semantic or --space-* tokens. */
    gap?: LayoutGap;
    /** Cross-axis alignment of children. */
    align?: InlineAlign;
    /** Main-axis distribution of children. */
    justify?: InlineJustify;
    /** Wraps onto multiple lines by default so narrow containers never overflow. */
    wrap?: boolean;
    /** Semantic HTML wrapper element. */
    as?: StackTag;
    ariaLabel?: string;
    role?: string;
    class?: string;
    children: Snippet;
}
declare const HStack: import("svelte").Component<Props, {}, "">;
type HStack = ReturnType<typeof HStack>;
export default HStack;

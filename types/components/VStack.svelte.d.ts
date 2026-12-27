import type { LayoutGap, StackAlign, StackTag } from "./layout.js";
export type { LayoutGap, StackAlign, StackTag };
import type { Snippet } from "svelte";
interface Props {
    /** Spacing between stacked children, from kit-ui's semantic or --space-* tokens. */
    gap?: LayoutGap;
    /** Optional inner padding, from kit-ui's semantic or --space-* tokens. */
    padding?: LayoutGap;
    /** Cross-axis alignment of children. */
    align?: StackAlign;
    /** Draw 1px --border-muted dividers between adjacent children. */
    dividers?: boolean;
    /** Semantic HTML wrapper element. */
    as?: StackTag;
    ariaLabel?: string;
    role?: string;
    class?: string;
    children: Snippet;
}
declare const VStack: import("svelte").Component<Props, {}, "">;
type VStack = ReturnType<typeof VStack>;
export default VStack;

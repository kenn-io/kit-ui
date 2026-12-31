import type { ActionBarAlign } from "./action.js";
export type { ActionBarAlign };
import type { Snippet } from "svelte";
import { type LayoutGap } from "./layout.js";
interface Props {
    /** Horizontal distribution of action groups. */
    align?: ActionBarAlign;
    /** Gap between actions, from kit-ui's LayoutGap tokens. */
    gap?: LayoutGap;
    /** Optional status feedback shown alongside the actions. */
    status?: Snippet;
    /** Secondary controls (Cancel, Reset, etc.). */
    secondary?: Snippet;
    /** Primary controls (Save, Create, etc.). */
    primary?: Snippet;
    class?: string;
}
declare const ActionBar: import("svelte").Component<Props, {}, "">;
type ActionBar = ReturnType<typeof ActionBar>;
export default ActionBar;

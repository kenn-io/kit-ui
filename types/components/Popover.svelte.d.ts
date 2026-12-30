import type { PopoverAlign, PopoverContentProps, PopoverPadding, PopoverPlacement, PopoverTriggerProps } from "./popover.js";
export type { PopoverAlign, PopoverContentProps, PopoverPadding, PopoverPlacement, PopoverTriggerProps, };
import { type Snippet } from "svelte";
interface Props {
    open?: boolean;
    align?: PopoverAlign;
    /** `auto` opens below the trigger and flips above it when there is no room. */
    placement?: PopoverPlacement;
    /** Names the panel, which is a dialog to assistive tech. */
    ariaLabel: string;
    /** A save started in the panel is running. Escape, a press outside and the
     * trigger leave the popover open; `close` and setting `open` still work. */
    busy?: boolean;
    /** Render the panel at the end of the page, for a trigger inside a stacking
     * context or a transformed parent. Inside a dialog or another popover it
     * goes at the end of that instead. Do not change it while open. */
    portal?: boolean;
    padding?: PopoverPadding;
    width?: string;
    maxWidth?: string;
    onopenchange?: (open: boolean) => void;
    /** Class of the panel. */
    class?: string;
    /** The control that opens the popover. Its first button also gets
     * aria-haspopup, aria-expanded and aria-controls. */
    trigger: Snippet<[PopoverTriggerProps]>;
    children: Snippet<[PopoverContentProps]>;
}
declare const Popover: import("svelte").Component<Props, {}, "open">;
type Popover = ReturnType<typeof Popover>;
export default Popover;

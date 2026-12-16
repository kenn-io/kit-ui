import type { PopoverAlign, PopoverPlacement, PopoverTriggerProps } from "./popover.js";
export type { PopoverAlign, PopoverPlacement, PopoverTriggerProps };
import { type Snippet } from "svelte";
interface Props {
    /** Controlled or bindable open state. */
    open?: boolean;
    align?: PopoverAlign;
    placement?: PopoverPlacement;
    /** Accessible name for the popover dialog surface. */
    ariaLabel?: string;
    /** Optional maximum width in pixels (default 320). */
    maxWidth?: number;
    /** Called whenever open changes via trigger toggle, outside click, or Escape. */
    onchange?: (open: boolean) => void;
    class?: string;
    /** Anchor trigger snippet receiving `{ open, toggle, close }`. */
    trigger: Snippet<[PopoverTriggerProps]>;
    /** Floating popover body receiving `{ close }`. */
    children: Snippet<[{
        close: () => void;
    }]>;
}
declare const Popover: import("svelte").Component<Props, {}, "open">;
type Popover = ReturnType<typeof Popover>;
export default Popover;

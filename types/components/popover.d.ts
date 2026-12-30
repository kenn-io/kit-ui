export type PopoverAlign = "start" | "center" | "end";
export type PopoverPlacement = "auto" | "below" | "above";
export type PopoverPadding = "none" | "md";
export interface PopoverTriggerProps {
    open: boolean;
    /** Opens or closes the popover. Does nothing while the popover is `busy`. */
    toggle: () => void;
    close: () => void;
}
export interface PopoverContentProps {
    /** Closes the popover and returns focus to the trigger. */
    close: () => void;
}

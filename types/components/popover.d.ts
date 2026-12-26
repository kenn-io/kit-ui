export type PopoverAlign = "start" | "center" | "end";
export type PopoverPlacement = "auto" | "below" | "above";
export interface PopoverTriggerProps {
    open: boolean;
    toggle: () => void;
    close: () => void;
}

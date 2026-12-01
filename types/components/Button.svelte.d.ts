export type ButtonTone = "neutral" | "success" | "danger" | "info" | "workflow";
export type ButtonSurface = "outline" | "soft" | "solid";
export type ButtonSize = "sm" | "md" | "lg";
import type { Snippet } from "svelte";
interface Props {
    tone?: ButtonTone;
    surface?: ButtonSurface;
    size?: ButtonSize;
    type?: "button" | "submit" | "reset";
    /** Ignored while `busy` is set: a busy button stays focusable and keeps
     * its resting colors, and becomes disabled when `busy` clears. */
    disabled?: boolean;
    /** Hides the label and icons behind a centered spinner and ignores
     * clicks, keeping the button's size, colors, and focus. Takes precedence
     * over `disabled`. */
    busy?: boolean;
    /** Accessible name while busy; falls back to `ariaLabel`, then `label`. */
    busyLabel?: string | undefined;
    title?: string | undefined;
    ariaLabel?: string | undefined;
    ariaDescribedby?: string | undefined;
    label?: string;
    shortLabel?: string;
    ariaExpanded?: boolean;
    class?: string;
    onclick?: ((event: MouseEvent) => void) | undefined;
    children?: Snippet;
    trailing?: Snippet;
}
declare const Button: import("svelte").Component<Props, {}, "">;
type Button = ReturnType<typeof Button>;
export default Button;

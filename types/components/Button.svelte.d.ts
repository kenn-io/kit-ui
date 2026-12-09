import type { ButtonTone, ButtonSurface, ButtonSize } from "./button.js";
export type { ButtonTone, ButtonSurface, ButtonSize };
import type { Snippet } from "svelte";
interface Props {
    tone?: ButtonTone;
    surface?: ButtonSurface;
    size?: ButtonSize;
    type?: "button" | "submit" | "reset";
    /** A busy button stays focusable and keeps its resting colors. When busy
     * clears, disabled applies with the focus behavior set by focusableWhenDisabled. */
    disabled?: boolean;
    /** Keep a disabled button focusable so its explanation can be reached. */
    focusableWhenDisabled?: boolean;
    /** Dims the label and icons under a centered spinner and ignores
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
    /** Label content, for formatted or reactive text; use instead of `label`. */
    children?: Snippet;
    /** Leading icons */
    leading?: Snippet;
    trailing?: Snippet;
}
declare const Button: import("svelte").Component<Props, {}, "">;
type Button = ReturnType<typeof Button>;
export default Button;

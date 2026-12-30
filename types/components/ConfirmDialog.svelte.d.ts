import type { ConfirmDialogTone } from "./confirm-dialog.js";
export type { ConfirmDialogTone };
import type { Snippet } from "svelte";
interface Props {
    open: boolean;
    title: string;
    /** What will happen, in a sentence. Leave it out when the title says it all. */
    message?: string | undefined;
    /** A quieter line under the message, such as what stays unchanged. */
    hint?: string | undefined;
    /** Why the last attempt failed. Announced when it appears. */
    error?: string | undefined;
    /** Names the action, such as "Delete token", so the button reads on its own. */
    confirmLabel: string;
    cancelLabel?: string;
    /** Accent of the header and the confirm button. */
    tone?: ConfirmDialogTone;
    /** The action is running. Escape, the backdrop and both buttons do nothing. */
    busy?: boolean;
    /** Accessible name of the confirm button while busy; falls back to `confirmLabel`. */
    busyLabel?: string | undefined;
    /** Holds the confirm button until the choices in `children` are complete. */
    confirmDisabled?: boolean;
    maxWidth?: string | undefined;
    onconfirm: (event: MouseEvent) => void;
    /** Escape, the backdrop, or the cancel button. */
    oncancel: () => void;
    /** Details or choices, between the message and the hint. */
    children?: Snippet;
}
declare const ConfirmDialog: import("svelte").Component<Props, {}, "">;
type ConfirmDialog = ReturnType<typeof ConfirmDialog>;
export default ConfirmDialog;

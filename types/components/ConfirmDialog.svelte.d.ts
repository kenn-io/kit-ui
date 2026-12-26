import type { Snippet } from "svelte";
interface Props {
    open: boolean;
    title: string;
    /** Optional short explanation of the consequence. */
    message?: string;
    /** Concise verb-noun label for the confirming button (e.g. "Delete token"). */
    confirmLabel: string;
    cancelLabel?: string;
    tone?: "danger" | "warning" | "info";
    busy?: boolean;
    busyLabel?: string;
    onConfirm: () => void;
    onCancel: () => void;
    /** Optional rich content inside the dialog body (replaces or follows `message`). */
    children?: Snippet;
}
declare const ConfirmDialog: import("svelte").Component<Props, {}, "">;
type ConfirmDialog = ReturnType<typeof ConfirmDialog>;
export default ConfirmDialog;

import type { Snippet } from "svelte";
interface Props {
    /** Setting label shown in the leading column. */
    label: string;
    /** Target control id. When set, renders a semantic `<label for={forId}>`. */
    forId?: string;
    /** Optional factual constraint or format hint (omit if the label is self-evident). */
    hint?: string;
    /** Optional id placed on the hint element so a control can reference it via aria-describedby. */
    hintId?: string;
    /** Vertical alignment between the label column and the control. */
    align?: "center" | "start";
    /** Setting control (Toggle, SelectDropdown, TextInput, ListEditor, etc.). */
    control: Snippet;
    class?: string;
}
declare const SettingsRow: import("svelte").Component<Props, {}, "">;
type SettingsRow = ReturnType<typeof SettingsRow>;
export default SettingsRow;

import type { ColorInputSize, ColorInputSwatch } from "./color-input.js";
export type { ColorInputSize, ColorInputSwatch };
interface Props {
    /** Current color as `#rrggbb` (bindable). */
    value?: string;
    /** Called with the normalized `#rrggbb` color for every pick: while
     * the native picker is open, on a swatch click, and when a hex color is
     * typed into the field: at the sixth digit, or on Enter, blur or a form
     * submit for a three-digit one. */
    onchange?: (value: string) => void;
    /** Quick picks shown as swatch buttons after the field. */
    swatches?: readonly ColorInputSwatch[];
    /** Accessible name for the whole control. */
    ariaLabel?: string;
    /** Accessible name for the native picker. */
    pickerLabel?: string;
    /** Accessible name for the hex text field. Defaults to "Hex color",
     * unless `id` is set, so an external `<label for>` names the field. */
    hexLabel?: string;
    /** Marks the control invalid, for example when the app finds the color
     * has too little contrast. The hex field also marks itself invalid
     * after a commit of text that is not a hex color. */
    invalid?: boolean;
    /** Points at the app's explanation, such as a contrast warning. */
    ariaDescribedby?: string;
    /** sm = 24px, md = 28px tall, matching TextInput. */
    size?: ColorInputSize;
    disabled?: boolean;
    /** id of the hex text field, for an external `<label for>`. */
    id?: string;
    class?: string;
}
declare const ColorInput: import("svelte").Component<Props, {}, "value">;
type ColorInput = ReturnType<typeof ColorInput>;
export default ColorInput;

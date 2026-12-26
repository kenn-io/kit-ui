import type { FieldState, FormFieldType } from "./form-field.js";
export type { FieldState, FormFieldType };
import type { Snippet } from "svelte";
import type { TextInputSize } from "./text-input.js";
interface SharedProps {
    type?: FormFieldType;
    name?: string;
    placeholder?: string;
    autocomplete?: HTMLInputElement["autocomplete"];
    required?: boolean;
    /** Optional short format, limit, or consequence fact below the control. */
    hint?: string;
    /** Input size; defaults to "lg" with `field` (auth forms) and "md" with scalar props. */
    size?: TextInputSize;
    oninput?: (value: string) => void;
    onblur?: () => void;
    /** An action on the whole field, such as "Add" for a list of values,
     * shown at the end of the label's row. */
    action?: Snippet;
    /** The field's own controls in place of the text input, stacked below
     * the label at --row-gap. The label then names the group; give the
     * first control the field's id to make the label point at it. */
    children?: Snippet;
}
type Props = (SharedProps & {
    field: FieldState;
    id?: undefined;
    label?: undefined;
    value?: undefined;
    error?: undefined;
    disabled?: undefined;
}) | (SharedProps & {
    field?: undefined;
    id?: string;
    label: string;
    value?: string;
    error?: string;
    disabled?: boolean;
});
declare const FormField: import("svelte").Component<Props, {}, "value">;
type FormField = ReturnType<typeof FormField>;
export default FormField;

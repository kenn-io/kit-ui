import type { FieldState, FormFieldType } from "./form-field.js";
export type { FieldState, FormFieldType };
import type { Snippet } from "svelte";
interface Props {
    field: FieldState;
    type?: FormFieldType;
    name?: string;
    placeholder?: string;
    autocomplete?: HTMLInputElement["autocomplete"];
    required?: boolean;
    oninput?: (value: string) => void;
    onblur?: () => void;
    /** An action on the whole field, such as "Add" for a list of values,
     * shown at the end of the label's row. */
    action?: Snippet;
    /** The field's own controls in place of the text input, stacked below
     * the label at --row-gap. The label then names the group; give the
     * first control `field.id` to make the label point at it. */
    children?: Snippet;
}
declare const FormField: import("svelte").Component<Props, {}, "">;
type FormField = ReturnType<typeof FormField>;
export default FormField;

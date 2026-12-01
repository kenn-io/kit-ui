import type { FieldState, FormFieldType } from "./form-field.js";
export type { FieldState, FormFieldType };
interface Props {
    field: FieldState;
    type?: FormFieldType;
    name?: string;
    placeholder?: string;
    autocomplete?: HTMLInputElement["autocomplete"];
    required?: boolean;
    oninput?: (value: string) => void;
    onblur?: () => void;
}
declare const FormField: import("svelte").Component<Props, {}, "">;
type FormField = ReturnType<typeof FormField>;
export default FormField;

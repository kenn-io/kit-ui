export interface FieldState {
    id: string;
    label: string;
    value: string;
    error?: string;
    disabled?: boolean;
}
export type FormFieldType = "text" | "email" | "password" | "tel" | "url";

export type ColorInputSize = "sm" | "md";
/** A quick pick shown as a swatch button beside the field. */
export interface ColorInputSwatch {
    /** Hex color, with or without `#`, 3 or 6 digits. */
    value: string;
    /** Accessible name and tooltip, for example "Okabe-Ito blue". */
    label: string;
}

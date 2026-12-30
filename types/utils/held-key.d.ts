/**
 * Ends the current key press, so that a held Enter or Space does nothing more
 * until it is pressed again. Call it when a picker opens or takes a choice.
 *
 * Both move focus, and the repeats would act on whatever has it next: the first
 * entry of the list that opened, the button that opened it, or the field that
 * the app went on to. Repeats that no picker acted on, such as line breaks in a
 * text area, are left alone.
 */
export declare function endKeyPress(): void;

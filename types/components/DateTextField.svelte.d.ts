interface Props {
    /** The typed text (bindable). */
    value: string;
    placeholder: string;
    ariaLabel: string;
    /** What the text means, or a no-match message; announced politely. */
    summary: string;
    /** The summary is a no-match message. */
    invalid: boolean;
    oninput: () => void;
    /** Enter, outside an IME composition. */
    onsubmit: () => void;
}
declare const DateTextField: import("svelte").Component<Props, {
    focus: (options?: FocusOptions) => boolean;
}, "value">;
type DateTextField = ReturnType<typeof DateTextField>;
export default DateTextField;

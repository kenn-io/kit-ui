import type { TextInputSize } from "./text-input.js";
export type { TextInputSize };
import { type Snippet } from "svelte";
import type { HTMLInputAttributes } from "svelte/elements";
interface Props {
    /** Current text (bindable). */
    value?: string;
    /** Input type. Text-like types only — date/checkbox/radio/etc. have
     * their own chrome and don't belong in this wrapper. */
    type?: "text" | "search" | "email" | "url" | "password" | "tel";
    placeholder?: string;
    /** sm = 24px, md = 28px tall — the shared toolbar control heights. */
    size?: TextInputSize;
    /** Red border + aria-invalid, e.g. failed validation. */
    invalid?: boolean;
    disabled?: boolean;
    readonly?: boolean;
    required?: boolean;
    /** Stretch to the container width (default shrink-wraps ~180px). */
    block?: boolean;
    id?: string;
    name?: string;
    /** Accessible name when there is no associated `<label for>`. */
    ariaLabel?: string;
    /** Combobox wiring for fields that drive a listbox (CommandPalette):
     * set `role="combobox"` and point these at the list and the
     * highlighted option so keyboard navigation is announced.
     * `role="spinbutton"` with the `ariaValue*` props is the numeric
     * wiring NumberInput uses. */
    role?: "combobox" | "spinbutton";
    ariaExpanded?: boolean;
    ariaControls?: string;
    ariaActivedescendant?: string;
    ariaAutocomplete?: "list" | "inline" | "both" | "none";
    ariaDescribedby?: string;
    ariaValuenow?: number;
    ariaValuemin?: number;
    ariaValuemax?: number;
    /** Longest value the field accepts. */
    maxlength?: number;
    /** Virtual keyboard hint on touch devices, e.g. "decimal". */
    inputmode?: HTMLInputAttributes["inputmode"];
    /** Focus the input when it mounts. */
    autofocus?: boolean;
    autocomplete?: HTMLInputElement["autocomplete"];
    oninput?: (value: string) => void;
    /** Like `oninput`, but waits while an input method composes a word. */
    onaccept?: (value: string) => void;
    onchange?: (value: string) => void;
    onkeydown?: (event: KeyboardEvent) => void;
    /** Runs before an edit lands; `preventDefault()` rejects it. */
    onbeforeinput?: (event: InputEvent) => void;
    onfocus?: () => void;
    onblur?: () => void;
    /** Leading adornment inside the border (icon, unit). */
    prefix?: Snippet;
    /** Trailing adornment inside the border (icon, clear button, kbd). */
    suffix?: Snippet;
    /** The underlying input element (bindable) — for focus management. */
    inputEl?: HTMLInputElement | undefined;
    class?: string;
}
declare const TextInput: import("svelte").Component<Props, {}, "value" | "inputEl">;
type TextInput = ReturnType<typeof TextInput>;
export default TextInput;

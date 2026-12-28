import type { TypeaheadInputAttributes, TypeaheadOption, TypeaheadTriggerProps } from "./typeahead.js";
export type { TypeaheadInputAttributes, TypeaheadOption, TypeaheadTriggerProps };
import { type Snippet } from "svelte";
interface Props {
    options: TypeaheadOption[];
    /** The chosen option name. Unused in `multiple` mode, which reads
     * `values`. */
    value?: string;
    /** Choose several options: each choice calls `onselect` with that
     * option's name and the list stays open. The caller adds or removes it
     * from `values`. */
    multiple?: boolean;
    /** The chosen option names in `multiple` mode. */
    values?: readonly string[];
    /** Closed-trigger text when `multiple` has more than one choice;
     * `{count}` is replaced with the number chosen. */
    multipleLabel?: string;
    fallbackLabel: string;
    placeholder: string;
    /** Native attributes for the open search input. Typeahead-owned behavior
     * and ARIA attributes take precedence. */
    inputAttributes?: TypeaheadInputAttributes;
    /** Id of the element that describes the picker, such as its error. The
     * closed trigger and the open search input both name it, so the
     * description is read whichever one has focus. A custom `trigger` sets
     * its own. */
    ariaDescribedby?: string;
    title?: string;
    emptyLabel?: string;
    disabled?: boolean;
    /** Prepend a row that selects `""`; the trigger falls back to
     * `fallbackLabel` when nothing matches the value. */
    allowClear?: boolean;
    clearLabel?: string;
    /** Start on the first visible choice instead of a group row. */
    highlightFirstOption?: boolean;
    /** Offer any non-empty trimmed query as a row that selects it verbatim,
     * unless it is exactly the name or label of an option. */
    allowCustom?: boolean;
    /** Label of the custom-value row; `{query}` is replaced with the trimmed
     * query. */
    customLabel?: string;
    /** Force the list above/below the trigger; "auto" (default) flips near
     * the viewport bottom. */
    placement?: "auto" | "top" | "bottom";
    /** Align the panel's left edge and width with this element. */
    panelAnchor?: HTMLElement;
    /** Makes the built-in trigger a filter chip. It shows this text, less a
     * trailing colon, until something is picked, then the pick alone in the
     * active style. */
    triggerPrefix?: string;
    /** Replace the option rows with a loading row (async option sources). */
    loading?: boolean;
    loadingLabel?: string;
    /** Disable local filtering when the caller supplies remotely filtered options. */
    remote?: boolean;
    /** Called when the query changes, including the initial query on open and reset on close. */
    onquery?: (query: string) => void;
    /** Error row rendered above the options, which stay selectable so the
     * user can retry (clear it in `onselect`). */
    error?: string;
    /** Rendered inside the popover above the option list (e.g. a tab
     * switcher); receives no arguments. */
    header?: Snippet;
    /** Decorative icon before each option and the selected trigger label. */
    icon?: Snippet<[TypeaheadOption]>;
    /** Replaces the built-in trigger with a button the caller renders, such as an
     * IconButton. Attach `attachment` to it. The button stays in place while
     * the list is open and the search field moves into the popover. The
     * caller names the button. */
    trigger?: Snippet<[TypeaheadTriggerProps]>;
    /** Return `false` (or a promise of `false`), or throw, to keep the list
     * open — e.g. to veto a value or surface `error`. */
    onselect: (value: string) => void | boolean | Promise<void | boolean>;
}
declare const Typeahead: import("svelte").Component<Props, {}, "">;
type Typeahead = ReturnType<typeof Typeahead>;
export default Typeahead;

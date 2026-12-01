import type { TabItem, TabsActivation, TabsVariant, TabAttributes, TabListAttributes } from "./tabs.js";
export type { TabItem, TabsActivation, TabsVariant, TabAttributes, TabListAttributes };
import type { Snippet } from "svelte";
interface Props {
    tabs: TabItem[];
    /** Selected tab id (bindable). */
    value: string;
    /** Called when the user selects another tab. */
    onchange?: (id: string) => void;
    /** Accessible name for the tab list. */
    ariaLabel?: string;
    /** `automatic` (default) selects a tab as arrow keys focus it. Use
     * `manual` when showing a panel is slow: arrows only move focus, and
     * Enter or Space selects. */
    activation?: TabsActivation;
    /** Custom tab content (icons, badges) rendered instead of the label.
     * `tab.label` stays the accessible name. */
    tab?: Snippet<[TabItem, boolean]>;
    /** Extra attributes and handlers for each tab button, such as `title`,
     * `data-*`, `draggable`, drag and drop handlers, `oncontextmenu`, or an
     * `onclick` that runs after selection. Called with the tab and whether
     * it is selected. */
    tabAttributes?: (item: TabItem, selected: boolean) => TabAttributes;
    /** Extra attributes and handlers for the tab list, such as `class`,
     * `style`, `onscroll`, or `onwheel`. */
    listAttributes?: TabListAttributes;
    /** The tab list element (bindable), for measuring and scrolling it. */
    listElement?: HTMLDivElement | undefined;
    /** Content rendered after the tab list, outside it, inside the root:
     * controls that must not sit in `role="tablist"`, such as scroll
     * buttons laid over the list's ends. */
    afterList?: Snippet;
    variant?: TabsVariant;
    /** The selected tab's panel, rendered in a tabpanel labelled by the
     * selected tab. Omit it to render the tab list alone. */
    children?: Snippet<[string]>;
    class?: string;
}
declare const Tabs: import("svelte").Component<Props, {}, "value" | "listElement">;
type Tabs = ReturnType<typeof Tabs>;
export default Tabs;

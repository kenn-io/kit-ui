import type { SettingsCategory } from "./settings-layout.js";
export type { SettingsCategory };
import type { Component, Snippet } from "svelte";
interface Props {
    categories: SettingsCategory[];
    /** Id of the selected category (bindable). Defaults to the first category. */
    active?: string;
    /** Content for the active category; receives the active category id. */
    panel: Snippet<[string]>;
    /** Sidebar heading. Pass "" to hide it. */
    title?: string;
    /** Rendered above the category nav — e.g. a settings search box or a
     * back-to-app button. */
    sidebarHeader?: Snippet;
    /** Pinned below the scrollable content, e.g. save/cancel actions. */
    footer?: Snippet;
    /** Where the categories sit. "left" is a list beside the content that
     * becomes a row above it on narrow screens; "top" is always a row of
     * pills above the content, for apps whose own sidebar leaves no room for
     * a second left column. */
    categoriesPlacement?: "left" | "top";
}
declare const SettingsLayout: Component<Props, {}, "active">;
type SettingsLayout = ReturnType<typeof SettingsLayout>;
export default SettingsLayout;

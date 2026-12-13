import type { SidebarView, SidebarViewRun, SidebarSection, SidebarGroup, SidebarLocation } from "./app-sidebar.js";
export type { SidebarView, SidebarViewRun, SidebarSection, SidebarGroup, SidebarLocation };
import type { Component, Snippet } from "svelte";
interface Props {
    groups: SidebarGroup[];
    location: SidebarLocation;
    /** The page address without its fragment. A change closes any open flyout. */
    page: string;
    /**
     * localStorage key that remembers whether someone collapsed the sidebar to
     * the rail or expanded it. The choice applies at every width above the
     * narrow drawer. Until someone chooses, the sidebar's width decides: the rail
     * below 1440px, except on touch screens, where views must stay reachable
     * without hover, and the full sidebar from 1440px.
     *
     * With storage blocked, the choice lasts while the sidebar stays mounted.
     * A host that remounts the sidebar should pass `collapsed` and `width` and
     * keep them with `oncollapsedchange` and `onwidthchange`.
     */
    storageKey: string;
    /**
     * A saved collapse choice from the host, for a host whose localStorage
     * does not last, such as a throwaway browser session. It wins over
     * `storageKey`. `null` or absent means the host has none.
     */
    collapsed?: boolean | null;
    /** Called with the new state when someone collapses or expands the sidebar. */
    oncollapsedchange?: (collapsed: boolean) => void;
    /**
     * A saved width in pixels from the host, for a host whose localStorage
     * does not last. It wins over the width stored under `storageKey`.
     * `null` or absent means the host has none.
     */
    width?: number | null;
    /** Called with the new width in pixels when someone finishes resizing the sidebar. */
    onwidthchange?: (width: number) => void;
    /**
     * Brand area at the top of the panel. `rail` is true in the icon-only
     * rail; `drawer` is true inside the narrow drawer.
     */
    brand: Snippet<[{
        rail: boolean;
        drawer: boolean;
    }]>;
    /** Everything after the menu button in the narrow top bar. */
    narrowBar: Snippet;
    /**
     * Footer content. `rail` is true in the rail; `drawer` is true inside the
     * narrow drawer. The component adds its own collapse button outside the
     * drawer. Optional: without it, the footer region holds only that button.
     */
    footer?: Snippet<[{
        rail: boolean;
        drawer: boolean;
    }]>;
    /** Accessible name of the navigation landmark. Default "Main navigation". */
    label?: string;
    /** Accessible name of the narrow bar's menu button. Default "Open navigation". */
    menuLabel?: string;
    /** Accessible name of the narrow drawer dialog. Default "Navigation". */
    drawerLabel?: string;
    /** Accessible name of the collapse button while collapsed. Default "Expand sidebar". */
    expandLabel?: string;
    /** Accessible name of the collapse button while expanded. Default "Collapse sidebar". */
    collapseLabel?: string;
    /** Accessible name of the sidebar's resizable edge. Default "Resize sidebar". */
    resizeLabel?: string;
    /** What the resizable edge reads as its value in the rail. Default "Collapsed". */
    collapsedValueText?: string;
    /**
     * The parent width, in pixels, at and below which the sidebar becomes the
     * narrow top bar and drawer. Default 900 (`BREAKPOINTS.wide`). A host with
     * little room beside the sidebar, such as a page that shares its window with
     * other panels, can lower it to keep the rail on screen.
     */
    drawerWidth?: number;
}
declare const AppSidebar: Component<Props, {}, "">;
type AppSidebar = ReturnType<typeof AppSidebar>;
export default AppSidebar;

/**
 * Shared Playwright layout, contrast, geometry, hit-target, and scroll
 * invariant assertions exported via `@kenn-io/kit-ui/testing`.
 *
 * Uses minimal structural interfaces compatible with `@playwright/test` so
 * consuming apps do not incur duplicate Playwright dependencies.
 */
export interface BoundingBoxLike {
    x: number;
    y: number;
    width: number;
    height: number;
}
export interface HitTargetEvalArg {
    minPx: number;
    enforceTouch: boolean;
}
export interface AxeEvalArg {
    ruleIds: string[];
    include?: string;
    exclude?: string[];
}
export interface LocatorLike {
    boundingBox(): Promise<BoundingBoxLike | null>;
    evaluate<R>(pageFunction: (element: HTMLElement | SVGElement) => R | Promise<R>): Promise<R>;
    evaluate<R>(pageFunction: (element: HTMLElement | SVGElement, arg: HitTargetEvalArg) => R | Promise<R>, arg: HitTargetEvalArg): Promise<R>;
}
export interface PageLike {
    viewportSize(): {
        width: number;
        height: number;
    } | null;
    setViewportSize(size: {
        width: number;
        height: number;
    }): Promise<void>;
    addScriptTag(options: {
        content?: string;
        path?: string;
    }): Promise<unknown>;
    evaluate<R>(pageFunction: () => R | Promise<R>): Promise<R>;
    evaluate<R>(pageFunction: (arg: boolean) => R | Promise<R>, arg: boolean): Promise<R>;
    evaluate<R>(pageFunction: (arg: AxeEvalArg) => R | Promise<R>, arg: AxeEvalArg): Promise<R>;
}
export interface OverflowOptions {
    /** Viewport widths to sweep on the same page. Defaults to [375, 760, 1440]. */
    viewports?: readonly number[];
    /** Viewport height used during the sweep. Defaults to 900. */
    height?: number;
    /** Toggle `.kit-type-touch` at or below this width. Defaults to 375. */
    touchAt?: number;
    /** Allowed sub-pixel rounding slack in pixels. Defaults to 0. */
    tolerancePx?: number;
}
export interface ThemeContrastOptions {
    /** Themes to verify in the same browser session. Defaults to ["light", "dark"]. */
    themes?: readonly ("light" | "dark")[];
    /** axe-core rule IDs to enforce. Defaults to ["color-contrast", "button-name", "label"]. */
    rules?: readonly string[];
    /** Optional CSS selector restricting the audit root. */
    include?: string;
    /** Optional CSS selectors excluded from the audit. */
    exclude?: readonly string[];
    /** Optional pre-loaded axe-core source string (falls back to dynamic import("axe-core")). */
    axeSource?: string;
}
export interface StableGeometryOptions {
    /** Maximum allowed shift in pixels on the checked axes. Defaults to 1. */
    maxDeltaPx?: number;
    /** Axes to check for movement. Defaults to "both". */
    axes?: "both" | "x" | "y";
}
export interface HitTargetOptions {
    /** Minimum width and height in CSS pixels when touch-target checking is enabled. Defaults to 40. */
    minTouchSizePx?: number;
    /** Enforce touch hit-area dimensions (defaults to true when `.kit-type-touch` is active). */
    checkTouchTarget?: boolean;
}
/**
 * Sweep a page across mobile, tablet, and desktop widths in one session and
 * fail if `document.documentElement.scrollWidth` exceeds `clientWidth`.
 */
export declare function assertNoHorizontalOverflow(page: PageLike, options?: OverflowOptions): Promise<void>;
/**
 * Run axe-core contrast and accessible-name rules across both light and dark
 * themes in the same browser session.
 */
export declare function assertThemeContrastAndNames(page: PageLike, options?: ThemeContrastOptions): Promise<void>;
/**
 * Capture an element's bounding box before and immediately after an interactive
 * action (such as clicking a sort header or toggling a filter) and assert its
 * geometry does not jump — catches immediate `< 500ms` shifts browser CLS ignores.
 */
export declare function assertStableGeometryAcrossAction(page: PageLike, target: LocatorLike, action: () => Promise<void>, options?: StableGeometryOptions): Promise<void>;
/**
 * Verify each target is reachable via `document.elementFromPoint` at its center
 * (not occluded by a sticky header or overlay) and meets touch-target dimensions
 * when `.kit-type-touch` or `checkTouchTarget` is enabled.
 */
export declare function assertHitTargetsReachable(page: PageLike, locators: readonly LocatorLike[], options?: HitTargetOptions): Promise<void>;
/**
 * Scroll a container to its bottom and assert its last item becomes visible
 * inside both the container and the viewport.
 */
export declare function assertScrollContainerReachesEnd(page: PageLike, container: LocatorLike, lastItem: LocatorLike): Promise<void>;

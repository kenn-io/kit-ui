import type { Locator, LocatorScreenshotOptions, Page, PageScreenshotOptions } from "@playwright/test";
/** Chromium flags that make rasterization single-threaded and software-only,
 * so the same page paints the same pixels on every run and machine. */
export declare const CHROMIUM_CAPTURE_ARGS: string[];
/** Default Playwright Chromium flags to drop alongside `CHROMIUM_CAPTURE_ARGS`. */
export declare const CHROMIUM_IGNORE_DEFAULT_ARGS: string[];
/** Browser context options that pin locale, time zone, pixel ratio, and motion. */
export declare const CAPTURE_CONTEXT_OPTIONS: {
    locale: string;
    timezoneId: string;
    deviceScaleFactor: number;
    reducedMotion: "reduce";
};
/** Screenshot stylesheet: hides text carets and anything marked
 * `data-capture-hide` (relative ages, overlay scrollbars). */
export declare const CAPTURE_STYLE = "*, *::before, *::after { caret-color: transparent !important; }\n[data-capture-hide] { visibility: hidden !important; }";
/** `CAPTURE_STYLE` followed by an app's own screenshot rules. */
export declare function mergeCaptureStyle(extra?: string): string;
export interface CaptureTrackerOptions {
    /** Freeze the page's `Date` at this instant. Timers keep running. */
    fixedNow?: Date | string | number;
    /** URL path prefix of the requests `settleForCapture` waits on. Default `"/api/"`. */
    apiPathPrefix?: string;
}
/** Track the page's in-flight API requests for `settleForCapture`, and
 * freeze its clock when `fixedNow` is given. Event streams stay open by
 * design, so they are never tracked. Call before navigating. */
export declare function attachCaptureTracker(page: Page, options?: CaptureTrackerOptions): Promise<void>;
export interface SettleOptions {
    /** How long tracked API requests must stay quiet, in ms. Default `350`. */
    quietMs?: number;
    /** Give up after this many ms. Default `15000`. */
    timeoutMs?: number;
}
/** Wait until the page stops changing: tracked API requests quiet, kit-ui's
 * async renderers done, fonts and images loaded and decoded (lazy images
 * included), finite animations finished, and two more frames, with no API
 * request starting along the way. */
export declare function settleForCapture(page: Page, options?: SettleOptions): Promise<void>;
export type SnapPageOptions = Omit<PageScreenshotOptions, "path" | "animations"> & {
    /** Settle options, or `false` to screenshot immediately. */
    settle?: SettleOptions | false;
};
export type SnapLocatorOptions = Omit<LocatorScreenshotOptions, "path" | "animations"> & {
    /** Settle options, or `false` to screenshot immediately. */
    settle?: SettleOptions | false;
};
/** Settle, then screenshot the page to `path` with animations stopped and
 * `CAPTURE_STYLE` applied. */
export declare function snapPage(page: Page, path: string, options?: SnapPageOptions): ReturnType<Page["screenshot"]>;
/** Settle the page, then screenshot `locator` to `path` with animations
 * stopped and `CAPTURE_STYLE` applied. */
export declare function snapLocator(locator: Locator, path: string, options?: SnapLocatorOptions): ReturnType<Locator["screenshot"]>;

/** `CAPTURE_STYLE` followed by an app's own screenshot rules.
 * @param {string} [extra]
 * @returns {string} */
export function mergeCaptureStyle(extra?: string): string;
/** Track the page's in-flight API requests for `settleForCapture`, and
 * freeze its clock when `fixedNow` is given. Event streams stay open by
 * design, so they are never tracked. Call before navigating.
 * @param {Page} page
 * @param {CaptureTrackerOptions} [options]
 * @returns {Promise<void>} */
export function attachCaptureTracker(page: Page, options?: CaptureTrackerOptions): Promise<void>;
/** Wait until the page stops changing: tracked API requests quiet, kit-ui's
 * async renderers done, fonts and images loaded and decoded (lazy images
 * included), finite animations finished, and two more frames, with no API
 * request starting along the way.
 * @param {Page} page
 * @param {SettleOptions} [options]
 * @returns {Promise<void>} */
export function settleForCapture(page: Page, options?: SettleOptions): Promise<void>;
/**
 * @typedef {Omit<PageScreenshotOptions, "path" | "animations"> & {
 *   settle?: SettleOptions | false;
 * }} SnapPageOptions Screenshot options; `settle` takes settle options, or `false` to screenshot immediately.
 */
/**
 * @typedef {Omit<LocatorScreenshotOptions, "path" | "animations"> & {
 *   settle?: SettleOptions | false;
 * }} SnapLocatorOptions Screenshot options; `settle` takes settle options, or `false` to screenshot immediately.
 */
/** Settle, then screenshot the page to `path` with animations stopped and
 * `CAPTURE_STYLE` applied.
 * @param {Page} page
 * @param {string} path
 * @param {SnapPageOptions} [options]
 * @returns {ReturnType<Page["screenshot"]>} */
export function snapPage(page: Page, path: string, options?: SnapPageOptions): ReturnType<Page["screenshot"]>;
/** Settle the page, then screenshot `locator` to `path` with animations
 * stopped and `CAPTURE_STYLE` applied.
 * @param {Locator} locator
 * @param {string} path
 * @param {SnapLocatorOptions} [options]
 * @returns {ReturnType<Locator["screenshot"]>} */
export function snapLocator(locator: Locator, path: string, options?: SnapLocatorOptions): ReturnType<Locator["screenshot"]>;
/** @import { Locator, LocatorScreenshotOptions, Page, PageScreenshotOptions, Request } from "@playwright/test" */
/** Chromium flags that make rasterization single-threaded and software-only,
 * so the same page paints the same pixels on every run and machine. */
export const CHROMIUM_CAPTURE_ARGS: string[];
/** Default Playwright Chromium flags to drop alongside `CHROMIUM_CAPTURE_ARGS`. */
export const CHROMIUM_IGNORE_DEFAULT_ARGS: string[];
/** Browser context options that pin locale, time zone, pixel ratio, and motion.
 * @type {{ locale: string; timezoneId: string; deviceScaleFactor: number; reducedMotion: "reduce" }} */
export const CAPTURE_CONTEXT_OPTIONS: {
    locale: string;
    timezoneId: string;
    deviceScaleFactor: number;
    reducedMotion: "reduce";
};
/** Screenshot stylesheet: hides text carets and anything marked
 * `data-capture-hide` (relative ages, overlay scrollbars). */
export const CAPTURE_STYLE: "*, *::before, *::after { caret-color: transparent !important; }\n[data-capture-hide] { visibility: hidden !important; }";
export type SettleOptions = {
    /**
     * How long tracked API requests must stay quiet, in ms. Default `350`.
     */
    quietMs?: number | undefined;
    /**
     * Give up after this many ms. Default `15000`.
     */
    timeoutMs?: number | undefined;
};
/**
 * Screenshot options; `settle` takes settle options, or `false` to screenshot immediately.
 */
export type SnapPageOptions = Omit<PageScreenshotOptions, "path" | "animations"> & {
    settle?: SettleOptions | false;
};
/**
 * Screenshot options; `settle` takes settle options, or `false` to screenshot immediately.
 */
export type SnapLocatorOptions = Omit<LocatorScreenshotOptions, "path" | "animations"> & {
    settle?: SettleOptions | false;
};
export type CaptureTrackerOptions = {
    /**
     * Freeze the page's `Date` at this instant. Timers keep running.
     */
    fixedNow?: string | number | Date | undefined;
    /**
     * URL path prefix of the requests `settleForCapture` waits on. Default `"/api/"`.
     */
    apiPathPrefix?: string | undefined;
};
export type CaptureTracker = {
    inFlight: Set<Request>;
    lastActivity: number;
    /**
     * Counts request starts and ends; timestamps can repeat within a millisecond.
     */
    events: number;
    lastUrl: string;
};
import type { Page } from "@playwright/test";
import type { Locator } from "@playwright/test";
import type { PageScreenshotOptions } from "@playwright/test";
import type { LocatorScreenshotOptions } from "@playwright/test";
import type { Request } from "@playwright/test";

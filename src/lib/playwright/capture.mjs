// @ts-check
// Deterministic screenshots for Playwright suites. Node-side only: import it
// from tests as `@kenn-io/kit-ui/playwright`, never from app code. Playwright
// is referenced by type alone, so loading this module needs no Playwright.
//
// Plain JavaScript with JSDoc types: Node loads Playwright test files' imports
// itself, and it refuses to strip TypeScript under node_modules.

/** @import { Locator, LocatorScreenshotOptions, Page, PageScreenshotOptions, Request } from "@playwright/test" */

/** Chromium flags that make rasterization single-threaded and software-only,
 * so the same page paints the same pixels on every run and machine. */
export const CHROMIUM_CAPTURE_ARGS = [
  "--disable-partial-raster",
  "--disable-gpu",
  "--disable-gpu-compositing",
  "--disable-accelerated-2d-canvas",
  "--disable-lcd-text",
  "--disable-checker-imaging",
  "--num-raster-threads=1",
];

/** Default Playwright Chromium flags to drop alongside `CHROMIUM_CAPTURE_ARGS`. */
export const CHROMIUM_IGNORE_DEFAULT_ARGS = ["--enable-unsafe-swiftshader"];

/** Browser context options that pin locale, time zone, pixel ratio, and motion.
 * @type {{ locale: string; timezoneId: string; deviceScaleFactor: number; reducedMotion: "reduce" }} */
export const CAPTURE_CONTEXT_OPTIONS = {
  locale: "en-US",
  timezoneId: "UTC",
  deviceScaleFactor: 1,
  reducedMotion: "reduce",
};

/** Screenshot stylesheet: hides text carets and anything marked
 * `data-capture-hide` (relative ages, overlay scrollbars). */
export const CAPTURE_STYLE = `*, *::before, *::after { caret-color: transparent !important; }
[data-capture-hide] { visibility: hidden !important; }`;

/** `CAPTURE_STYLE` followed by an app's own screenshot rules.
 * @param {string} [extra]
 * @returns {string} */
export function mergeCaptureStyle(extra) {
  return extra ? `${CAPTURE_STYLE}\n${extra}` : CAPTURE_STYLE;
}

/**
 * @typedef {object} CaptureTrackerOptions
 * @property {Date | string | number} [fixedNow] Freeze the page's `Date` at this instant. Timers keep running.
 * @property {string} [apiPathPrefix] URL path prefix of the requests `settleForCapture` waits on. Default `"/api/"`.
 */

/**
 * @typedef {object} CaptureTracker
 * @property {Set<Request>} inFlight
 * @property {number} lastActivity
 * @property {number} events Counts request starts and ends; timestamps can repeat within a millisecond.
 * @property {string} lastUrl
 */

/** @type {WeakMap<Page, CaptureTracker>} */
const trackers = new WeakMap();

/** @param {Request} request */
function isEventStream(request) {
  if (request.resourceType() === "eventsource") return true;
  return request.headers()["accept"]?.includes("text/event-stream") ?? false;
}

/** Track the page's in-flight API requests for `settleForCapture`, and
 * freeze its clock when `fixedNow` is given. Event streams stay open by
 * design, so they are never tracked. Call before navigating.
 * @param {Page} page
 * @param {CaptureTrackerOptions} [options]
 * @returns {Promise<void>} */
export async function attachCaptureTracker(page, options = {}) {
  const prefix = options.apiPathPrefix ?? "/api/";
  /** @type {CaptureTracker} */
  const tracker = {
    inFlight: new Set(),
    lastActivity: Date.now(),
    events: 0,
    lastUrl: "",
  };
  trackers.set(page, tracker);
  /** @param {Request} request */
  const settle = (request) => {
    if (!tracker.inFlight.delete(request)) return;
    tracker.lastActivity = Date.now();
    tracker.events += 1;
  };
  page.on("request", (request) => {
    if (!new URL(request.url()).pathname.startsWith(prefix) || isEventStream(request)) return;
    tracker.inFlight.add(request);
    tracker.lastActivity = Date.now();
    tracker.events += 1;
    tracker.lastUrl = request.url();
  });
  // A stream requested without `Accept: text/event-stream` shows up only in
  // its response headers, and its request never finishes.
  page.on("response", (response) => {
    if (response.headers()["content-type"]?.includes("text/event-stream")) {
      settle(response.request());
    }
  });
  page.on("requestfinished", settle);
  page.on("requestfailed", settle);
  if (options.fixedNow !== undefined) await page.clock.setFixedTime(options.fixedNow);
}

/**
 * @typedef {object} SettleOptions
 * @property {number} [quietMs] How long tracked API requests must stay quiet, in ms. Default `350`.
 * @property {number} [timeoutMs] Give up after this many ms. Default `15000`.
 */

/**
 * @param {CaptureTracker | undefined} tracker
 * @param {number} quietMs
 * @returns {string[]}
 */
function apiBlockers(tracker, quietMs) {
  if (!tracker) return [];
  if (tracker.inFlight.size > 0) {
    const urls = [...tracker.inFlight].map((request) => request.url());
    return [`API requests in flight: ${urls.join(", ")}`];
  }
  if (Date.now() - tracker.lastActivity < quietMs) {
    const latest = tracker.lastUrl ? `, latest ${tracker.lastUrl}` : "";
    return [`API requests within the last ${quietMs}ms${latest}`];
  }
  return [];
}

// Runs in the page, so it must not reference anything outside its body.
/** @returns {string[]} */
function pageBlockers() {
  /** @type {string[]} */
  const blockers = [];
  const pending = document.documentElement.dataset["kitCapturePending"];
  if (pending !== undefined && pending !== "0")
    blockers.push(`${pending} kit-ui renderers pending`);
  if (document.fonts.status !== "loaded") blockers.push("fonts loading");
  const images = Array.from(document.images);
  // A lazy image far below the viewport never loads on its own, and a
  // full-page capture needs it.
  for (const image of images) if (image.loading === "lazy") image.loading = "eager";
  const loading = images.filter((image) => !image.complete);
  if (loading.length > 0) {
    blockers.push(
      `images loading: ${loading.map((image) => image.currentSrc || image.src).join(", ")}`,
    );
  }
  const running = document
    .getAnimations()
    .filter(
      (animation) =>
        animation.playState === "running" &&
        Number.isFinite(Number(animation.effect?.getComputedTiming().endTime)),
    ).length;
  if (running > 0) blockers.push(`${running} finite animations running`);
  return blockers;
}

// Runs in the page: waits out font loads and image decoding, then two frames.
/** @returns {Promise<void>} */
async function finishFrames() {
  await document.fonts.ready;
  await Promise.all(
    Array.from(document.images)
      .filter((image) => image.naturalWidth > 0)
      .map((image) => image.decode()),
  );
  for (let frame = 0; frame < 2; frame += 1) {
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
}

/** Wait until the page stops changing: tracked API requests quiet, kit-ui's
 * async renderers done, fonts and images loaded and decoded (lazy images
 * included), finite animations finished, and two more frames, with no API
 * request starting along the way.
 * @param {Page} page
 * @param {SettleOptions} [options]
 * @returns {Promise<void>} */
export async function settleForCapture(page, options = {}) {
  const quietMs = options.quietMs ?? 350;
  const timeoutMs = options.timeoutMs ?? 15_000;
  const deadline = Date.now() + timeoutMs;
  const tracker = trackers.get(page);

  for (;;) {
    let blockers = apiBlockers(tracker, quietMs);
    if (blockers.length === 0) {
      const events = tracker?.events;
      blockers = await page.evaluate(pageBlockers);
      if (blockers.length === 0) {
        await page.evaluate(finishFrames);
        // The final frames can start new rendering work.
        blockers = await page.evaluate(pageBlockers);
      }
      // A request that started while the page settled restarts the wait.
      if (tracker?.events !== events) blockers = ["API requests started while the page settled"];
      if (blockers.length === 0) return;
    }
    if (Date.now() >= deadline) {
      throw new Error(`settleForCapture: not settled after ${timeoutMs}ms: ${blockers.join("; ")}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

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
export async function snapPage(page, path, options = {}) {
  const { settle, style, ...screenshot } = options;
  if (settle !== false) await settleForCapture(page, settle);
  return page.screenshot({
    ...screenshot,
    path,
    animations: "disabled",
    style: mergeCaptureStyle(style),
  });
}

/** Settle the page, then screenshot `locator` to `path` with animations
 * stopped and `CAPTURE_STYLE` applied.
 * @param {Locator} locator
 * @param {string} path
 * @param {SnapLocatorOptions} [options]
 * @returns {ReturnType<Locator["screenshot"]>} */
export async function snapLocator(locator, path, options = {}) {
  const { settle, style, ...screenshot } = options;
  if (settle !== false) await settleForCapture(locator.page(), settle);
  return locator.screenshot({
    ...screenshot,
    path,
    animations: "disabled",
    style: mergeCaptureStyle(style),
  });
}

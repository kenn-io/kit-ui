import type { Attachment } from "svelte/attachments";

export type OverlayScrollbarAxis = "x" | "y" | "both";
export type OverlayScrollbarVisibility = "auto" | "always" | "never";

export type OverlayScrollbarInset =
  | number
  | HTMLElement
  | null
  | undefined
  | (() => number | HTMLElement | null | undefined);

export interface OverlayScrollbarsOptions {
  /** Which axes render overlay scrollbar tracks. Default `"both"`. */
  axis?: OverlayScrollbarAxis;
  /** When thumbs show: `"auto"` (on hover, scroll, or drag), `"always"`
   * (while overflowing), or `"never"` (suppress native scrollbars with no
   * overlay thumbs). Default `"auto"`. */
  visibility?: OverlayScrollbarVisibility;
  /** Extra top inset in px for the vertical track (e.g. below a sticky
   * header), or an element / getter whose height sets the inset (such as a
   * sticky `<thead>`). */
  insetTop?: OverlayScrollbarInset;
  /** Extra bottom inset in px for the vertical track. */
  insetBottom?: OverlayScrollbarInset;
  /** Extra left inset in px for the horizontal track. */
  insetLeft?: OverlayScrollbarInset;
  /** Extra right inset in px for the horizontal track. */
  insetRight?: OverlayScrollbarInset;
  /** Non-scrolling outer frame that holds the overlay tracks. When provided,
   * tracks mount inside `host` (zero scroll jitter and no extra children in
   * the scrolling viewport) aligned to the viewport's box inside `host`. */
  host?: HTMLElement | null | (() => HTMLElement | null | undefined);
  /** Corner clearance in px, or `"auto"` (default) to read computed border
   * radii from the frame/viewport so thumbs stay clear of rounded corners. */
  cornerRadius?: number | "auto";
  /** Delay in ms before thumbs fade out after scrolling stops while not
   * hovered or dragging. Default `900`. */
  hideDelay?: number;
}

export interface ThumbMetrics {
  /** Whether this axis overflows and has room to render a thumb. */
  visible: boolean;
  /** Thumb length along the scroll axis, in px. */
  size: number;
  /** Thumb offset from the start of the track, in px. */
  offset: number;
}

export interface TrackBounds {
  /** Offset from the viewport's leading edge along the scroll axis, in px. */
  start: number;
  /** Total track length along the scroll axis, in px. */
  length: number;
}

const DEFAULT_TRACK_SIZE = 10;
const DEFAULT_EDGE_INSET = 2;
const DEFAULT_MIN_THUMB = 28;
const DEFAULT_HIDE_DELAY_MS = 900;
const MIN_TRACK_LENGTH = 8;
const OVERFLOW_EPSILON = 1;

/** Compute thumb length and position along one axis. */
export function computeThumbMetrics(params: {
  scrollSize: number;
  clientSize: number;
  scrollPos: number;
  trackLength: number;
  minThumbSize: number;
}): ThumbMetrics {
  const { scrollSize, clientSize, scrollPos, trackLength, minThumbSize } = params;
  const maxScroll = scrollSize - clientSize;
  if (maxScroll <= OVERFLOW_EPSILON || clientSize <= 0 || trackLength < MIN_TRACK_LENGTH) {
    return { visible: false, size: 0, offset: 0 };
  }
  const rawSize = (clientSize / scrollSize) * trackLength;
  const minSize = Math.min(minThumbSize, trackLength);
  const size = Math.min(trackLength, Math.max(minSize, rawSize));
  const maxOffset = Math.max(0, trackLength - size);
  const ratio = Math.min(1, Math.max(0, scrollPos / maxScroll));
  return { visible: true, size, offset: ratio * maxOffset };
}

/** Map a pointer drag delta along the track back to a clamped scroll offset. */
export function scrollPosForThumbDelta(params: {
  startScrollPos: number;
  deltaPx: number;
  scrollSize: number;
  clientSize: number;
  trackLength: number;
  thumbSize: number;
}): number {
  const maxScroll = Math.max(0, params.scrollSize - params.clientSize);
  const maxOffset = Math.max(0, params.trackLength - params.thumbSize);
  if (maxScroll <= 0 || maxOffset <= 0) return 0;
  const next = params.startScrollPos + (params.deltaPx / maxOffset) * maxScroll;
  return Math.min(maxScroll, Math.max(0, next));
}

/** Map a pointer click inside the track to the scroll offset that centers the
 * thumb under the pointer. */
export function scrollPosForTrackClick(params: {
  clickOffsetInTrack: number;
  scrollSize: number;
  clientSize: number;
  trackLength: number;
  thumbSize: number;
}): number {
  const maxScroll = Math.max(0, params.scrollSize - params.clientSize);
  const maxOffset = Math.max(0, params.trackLength - params.thumbSize);
  if (maxScroll <= 0 || maxOffset <= 0) return 0;
  const targetOffset = Math.min(
    maxOffset,
    Math.max(0, params.clickOffsetInTrack - params.thumbSize / 2),
  );
  return (targetOffset / maxOffset) * maxScroll;
}

/** Compute track start and length along one axis, clearing edge insets,
 * explicit insets (such as a sticky header), rounded corners, and the
 * perpendicular track when both axes overflow. */
export function computeTrackBounds(params: {
  viewportLength: number;
  edgeInset: number;
  startInset: number;
  endInset: number;
  startCornerRadius: number;
  endCornerRadius: number;
  reserveEndForOtherAxis: number;
}): TrackBounds {
  const {
    viewportLength,
    edgeInset,
    startInset,
    endInset,
    startCornerRadius,
    endCornerRadius,
    reserveEndForOtherAxis,
  } = params;
  const start = Math.max(edgeInset + startInset, startCornerRadius);
  const end = Math.max(edgeInset + endInset, endCornerRadius, reserveEndForOtherAxis);
  const length = Math.max(0, viewportLength - start - end);
  return { start, length };
}

/** Convert wheel event deltas in pixel (0), line (1), or page (2) units into
 * CSS pixels for forwarding wheel input over host-mounted scrollbar tracks. */
export function wheelDeltaToPixels(params: {
  deltaX: number;
  deltaY: number;
  deltaMode: number;
  lineHeight: number;
  pageWidth: number;
  pageHeight: number;
}): { dx: number; dy: number } {
  const { deltaX, deltaY, deltaMode, lineHeight, pageWidth, pageHeight } = params;
  if (deltaMode === 1) {
    return { dx: deltaX * lineHeight, dy: deltaY * lineHeight };
  }
  if (deltaMode === 2) {
    return { dx: deltaX * pageWidth, dy: deltaY * pageHeight };
  }
  return { dx: deltaX, dy: deltaY };
}

/** Convert a DOM `scrollLeft` value into a visual left-to-right offset in
 * `[0, maxScroll]`. In RTL containers (`direction: rtl`), browsers report
 * `scrollLeft` in `[-maxScroll, 0]` with `0` at the right edge. */
export function normalizeScrollLeft(scrollLeft: number, maxScroll: number, rtl: boolean): number {
  if (maxScroll <= 0) return 0;
  const visual = rtl ? maxScroll + scrollLeft : scrollLeft;
  return Math.min(maxScroll, Math.max(0, visual));
}

/** Convert a visual left-to-right offset in `[0, maxScroll]` back into a DOM
 * `scrollLeft` value (`[-maxScroll, 0]` when `rtl` is true). */
export function denormalizeScrollLeft(visualLeft: number, maxScroll: number, rtl: boolean): number {
  if (maxScroll <= 0) return 0;
  const clamped = Math.min(maxScroll, Math.max(0, visualLeft));
  return rtl ? clamped - maxScroll : clamped;
}

function isScrollableOverflow(value: string): boolean {
  return value === "auto" || value === "scroll" || value === "overlay";
}

function isContainedOverscroll(value: string): boolean {
  return value === "contain" || value === "none";
}

const hostRefCounts = new WeakMap<HTMLElement, number>();

function acquireHostAttr(host: HTMLElement): void {
  const count = hostRefCounts.get(host) ?? 0;
  hostRefCounts.set(host, count + 1);
  if (count === 0) host.setAttribute("data-kit-overlay-scroll-host", "");
}

function releaseHostAttr(host: HTMLElement): void {
  const count = (hostRefCounts.get(host) ?? 1) - 1;
  if (count <= 0) {
    hostRefCounts.delete(host);
    host.removeAttribute("data-kit-overlay-scroll-host");
  } else {
    hostRefCounts.set(host, count);
  }
}

/** One attached scroller, updated in phases so that a batch of scrollers reads
 * the page in one go and then writes to it in one go. */
interface Scroller {
  viewport: HTMLElement;
  /** Read whether the tracks may be what overflows. */
  inspect: () => void;
  /** Take such tracks out of the way. */
  release: () => void;
  measure: () => void;
  apply: () => void;
}

function updateScrollers(scrollers: Iterable<Scroller>): void {
  const batch = [...scrollers];
  for (const scroller of batch) scroller.inspect();
  for (const scroller of batch) scroller.release();
  for (const scroller of batch) scroller.measure();
  for (const scroller of batch) scroller.apply();
}

// A page can hold hundreds of scrollers (one per changed file, say) and many
// change together: on a window resize, or while content streams into nested
// ones. Measuring each on its own reads layout, writes a track, and makes the
// next one lay the page out again. One observer therefore serves them all. Its
// callback runs once per frame, after the browser has laid out, so a batch
// reads a page that is already laid out.
const watchers = new WeakMap<Element, Set<Scroller>>();
const pending = new Set<Scroller>();
let pendingFrame = 0;
let sizes: ResizeObserver | undefined;

function onSizes(entries: ResizeObserverEntry[]): void {
  const changed = new Set<Scroller>();
  for (const { target } of entries) {
    for (const scroller of watchers.get(target) ?? []) changed.add(scroller);
  }
  updateScrollers(changed);
}

function watchSize(el: Element, scroller: Scroller): void {
  if (typeof ResizeObserver === "undefined") return;
  sizes ??= new ResizeObserver(onSizes);
  const watching = watchers.get(el);
  if (watching) {
    // Observed for another scroller already, so it would not be reported again.
    watching.add(scroller);
    sizes.unobserve(el);
  } else {
    watchers.set(el, new Set([scroller]));
  }
  sizes.observe(el);
}

function unwatchSize(el: Element, scroller: Scroller): void {
  const watching = watchers.get(el);
  if (!watching?.delete(scroller) || watching.size > 0) return;
  watchers.delete(el);
  sizes?.unobserve(el);
}

/** Update `scroller` after the next layout. Observing an element afresh makes
 * the observer report it once that layout is done. It is done from an
 * animation frame, since from inside an observer's callback the report could
 * go undelivered (a "ResizeObserver loop" error). */
function scheduleUpdate(scroller: Scroller): void {
  pending.add(scroller);
  if (pendingFrame !== 0) return;
  pendingFrame = requestAnimationFrame(() => {
    pendingFrame = 0;
    const scrollers = [...pending];
    pending.clear();
    if (!sizes) return updateScrollers(scrollers);
    for (const { viewport } of scrollers) {
      sizes.unobserve(viewport);
      sizes.observe(viewport);
    }
  });
}

function zoomOf(el: HTMLElement): number {
  const zoom = (el as HTMLElement & { currentCSSZoom?: number }).currentCSSZoom;
  return typeof zoom === "number" && Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
}

function parsePx(value: string, fallback: number): number {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function resolveInset(
  inset: OverlayScrollbarInset | undefined,
  zoom: number,
): { px: number; element: HTMLElement | null } {
  const resolved = typeof inset === "function" ? inset() : inset;
  if (typeof resolved === "number") {
    return { px: Number.isFinite(resolved) ? Math.max(0, resolved) : 0, element: null };
  }
  if (resolved instanceof HTMLElement) {
    const rectHeight = resolved.getBoundingClientRect().height / zoom;
    const height = rectHeight > 0 ? rectHeight : resolved.offsetHeight;
    return { px: Math.max(0, height), element: resolved };
  }
  return { px: 0, element: null };
}

interface CornerRadii {
  topRight: number;
  bottomRight: number;
  bottomLeft: number;
}

function readElementCorners(
  el: HTMLElement,
  vpRect: DOMRect,
  zoom: number,
  checkFlush: boolean,
): CornerRadii {
  const style = getComputedStyle(el);
  const topRightRaw = parsePx(style.borderTopRightRadius, 0);
  const bottomRightRaw = parsePx(style.borderBottomRightRadius, 0);
  const bottomLeftRaw = parsePx(style.borderBottomLeftRadius, 0);
  if (topRightRaw <= 0 && bottomRightRaw <= 0 && bottomLeftRaw <= 0) {
    return { topRight: 0, bottomRight: 0, bottomLeft: 0 };
  }

  const borderTop = parsePx(style.borderTopWidth, 0);
  const borderRight = parsePx(style.borderRightWidth, 0);
  const borderBottom = parsePx(style.borderBottomWidth, 0);
  const borderLeft = parsePx(style.borderLeftWidth, 0);

  if (!checkFlush) {
    return {
      topRight: Math.max(0, topRightRaw - Math.max(borderTop, borderRight)),
      bottomRight: Math.max(0, bottomRightRaw - Math.max(borderBottom, borderRight)),
      bottomLeft: Math.max(0, bottomLeftRaw - Math.max(borderBottom, borderLeft)),
    };
  }

  const rect = el.getBoundingClientRect();
  const topGap = Math.abs((vpRect.top - rect.top) / zoom - borderTop);
  const rightGap = Math.abs((rect.right - vpRect.right) / zoom - borderRight);
  const bottomGap = Math.abs((rect.bottom - vpRect.bottom) / zoom - borderBottom);
  const leftGap = Math.abs((vpRect.left - rect.left) / zoom - borderLeft);
  const flush = 2;

  return {
    topRight:
      topGap <= flush && rightGap <= flush
        ? Math.max(0, topRightRaw - Math.max(borderTop, borderRight))
        : 0,
    bottomRight:
      bottomGap <= flush && rightGap <= flush
        ? Math.max(0, bottomRightRaw - Math.max(borderBottom, borderRight))
        : 0,
    bottomLeft:
      bottomGap <= flush && leftGap <= flush
        ? Math.max(0, bottomLeftRaw - Math.max(borderBottom, borderLeft))
        : 0,
  };
}

function readCornerRadii(
  viewport: HTMLElement,
  host: HTMLElement | null,
  vpRect: DOMRect,
  zoom: number,
  option: number | "auto",
): CornerRadii {
  if (typeof option === "number") {
    const r = Number.isFinite(option) ? Math.max(0, option) : 0;
    return { topRight: r, bottomRight: r, bottomLeft: r };
  }
  const own = readElementCorners(viewport, vpRect, zoom, false);
  let topRight = own.topRight;
  let bottomRight = own.bottomRight;
  let bottomLeft = own.bottomLeft;

  const frame = host ?? viewport;
  if (host && host !== viewport) {
    const fromHost = readElementCorners(host, vpRect, zoom, true);
    topRight = Math.max(topRight, fromHost.topRight);
    bottomRight = Math.max(bottomRight, fromHost.bottomRight);
    bottomLeft = Math.max(bottomLeft, fromHost.bottomLeft);
  }

  // Also clear a clipping parent's rounded corners (e.g. a Table or ScrollBox
  // placed flush inside a rounded Card or host container).
  const parent = frame.parentElement;
  if (parent) {
    const pStyle = getComputedStyle(parent);
    if (
      pStyle.overflowX === "hidden" ||
      pStyle.overflowX === "clip" ||
      pStyle.overflowY === "hidden" ||
      pStyle.overflowY === "clip"
    ) {
      const fromParent = readElementCorners(parent, vpRect, zoom, true);
      topRight = Math.max(topRight, fromParent.topRight);
      bottomRight = Math.max(bottomRight, fromParent.bottomRight);
      bottomLeft = Math.max(bottomLeft, fromParent.bottomLeft);
    }
  }

  return { topRight, bottomRight, bottomLeft };
}

/**
 * Svelte 5 attachment that replaces native scrollbars with zero-gutter floating
 * overlay scrollbars while keeping native wheel, trackpad, touch, keyboard,
 * scroll-anchoring, and programmatic scrolling intact.
 *
 * Attach to the scrolling element:
 * `<div class="panel" {@attach overlayScrollbars()}>…</div>`
 *
 * When a non-scrolling outer frame exists, pass it as `host` so tracks mount
 * outside the scrolling element (zero compositor jitter, no extra children
 * inside the viewport):
 * `<div bind:this={frame}><div class="viewport" {@attach overlayScrollbars({ host: () => frame })}>…</div></div>`
 */
export function overlayScrollbars(options: OverlayScrollbarsOptions = {}): Attachment<HTMLElement> {
  return (viewport) => {
    const axis = options.axis ?? "both";
    const visibility = options.visibility ?? "auto";
    const cornerRadius = options.cornerRadius ?? "auto";
    const hideDelay = options.hideDelay ?? DEFAULT_HIDE_DELAY_MS;
    const allowY = axis === "y" || axis === "both";
    const allowX = axis === "x" || axis === "both";

    const hasHostOption = "host" in options;
    const resolvedHost = typeof options.host === "function" ? options.host() : options.host;
    if (hasHostOption && resolvedHost == null) {
      // Caller passed a reactive host ref (e.g. `host: frameEl` from bind:this)
      // that has not bound yet; suppress native scrollbars now and wait for
      // Svelte to re-run this attachment once the host element binds.
      viewport.setAttribute("data-kit-overlay-scroll-viewport", "");
      return () => {
        viewport.removeAttribute("data-kit-overlay-scroll-viewport");
      };
    }
    const host =
      resolvedHost instanceof HTMLElement && resolvedHost !== viewport ? resolvedHost : null;
    const selfMode = host === null;
    const hoverTarget = host ?? viewport;

    viewport.setAttribute("data-kit-overlay-scroll-viewport", "");
    if (host) {
      acquireHostAttr(host);
    } else {
      viewport.setAttribute("data-kit-overlay-scroll-self", "");
    }

    if (visibility === "never") {
      return () => {
        viewport.removeAttribute("data-kit-overlay-scroll-viewport");
        if (host) releaseHostAttr(host);
        else viewport.removeAttribute("data-kit-overlay-scroll-self");
      };
    }

    function createTrack(kind: "x" | "y"): { track: HTMLDivElement; thumb: HTMLDivElement } {
      const track = document.createElement("div");
      track.className = `kit-scrollbar kit-scrollbar--${kind}`;
      track.setAttribute("aria-hidden", "true");
      track.setAttribute("role", "presentation");
      // Thumbs fade in and out with scroll and hover; screenshots omit them.
      track.setAttribute("data-capture-hide", "");
      track.dataset["kitScrollbar"] = kind;

      const thumb = document.createElement("div");
      thumb.className = "kit-scrollbar__thumb";
      thumb.dataset["kitScrollbarThumb"] = kind;
      track.append(thumb);
      return { track, thumb };
    }

    const yTrack = allowY ? createTrack("y") : null;
    const xTrack = allowX ? createTrack("x") : null;

    const mountContainer = host ?? viewport;
    if (host) {
      if (yTrack) mountContainer.append(yTrack.track);
      if (xTrack) mountContainer.append(xTrack.track);
    }

    let hovered = false;
    let scrolling = false;
    let draggingAxis: "x" | "y" | null = null;
    let hideTimer: ReturnType<typeof setTimeout> | undefined;

    let metricsY: ThumbMetrics = { visible: false, size: 0, offset: 0 };
    let metricsX: ThumbMetrics = { visible: false, size: 0, offset: 0 };
    let trackLenY = 0;
    let trackLenX = 0;

    let insetEls = new Set<HTMLElement>();

    function syncTrackVisibility(): void {
      const show = visibility === "always" || hovered || scrolling || draggingAxis !== null;
      if (yTrack) {
        const active = metricsY.visible;
        if (selfMode) {
          if (active && yTrack.track.parentElement !== viewport) viewport.append(yTrack.track);
          else if (!active && yTrack.track.parentElement === viewport) yTrack.track.remove();
        } else if (!active) {
          collapseHostTrack(yTrack.track, "height");
        }
        const visible = active && show;
        const nextAttr = visible ? "true" : "false";
        if (yTrack.track.dataset["visible"] !== nextAttr) {
          yTrack.track.dataset["visible"] = nextAttr;
        }
        const nextDragging = draggingAxis === "y" ? "true" : "false";
        if (yTrack.track.dataset["dragging"] !== nextDragging) {
          yTrack.track.dataset["dragging"] = nextDragging;
        }
      }
      if (xTrack) {
        const active = metricsX.visible;
        if (selfMode) {
          if (active && xTrack.track.parentElement !== viewport) viewport.append(xTrack.track);
          else if (!active && xTrack.track.parentElement === viewport) xTrack.track.remove();
        } else if (!active) {
          collapseHostTrack(xTrack.track, "width");
        }
        const visible = active && show;
        const nextAttr = visible ? "true" : "false";
        if (xTrack.track.dataset["visible"] !== nextAttr) {
          xTrack.track.dataset["visible"] = nextAttr;
        }
        const nextDragging = draggingAxis === "x" ? "true" : "false";
        if (xTrack.track.dataset["dragging"] !== nextDragging) {
          xTrack.track.dataset["dragging"] = nextDragging;
        }
      }
    }

    function setStyleIfChanged(
      el: HTMLElement,
      prop: "top" | "left" | "width" | "height" | "transform" | "translate",
      value: string,
    ): void {
      if (el.style[prop] !== value) el.style[prop] = value;
    }

    // A hidden host track stays mounted in the host. Left at its last size it
    // still counts toward the host's scroll size, and through it the page's:
    // after the window shrinks or the viewport stops scrolling, the page grows
    // taller than the window and anything that scrolls into view moves it.
    function collapseHostTrack(track: HTMLDivElement, length: "height" | "width"): void {
      setStyleIfChanged(track, "top", "0px");
      setStyleIfChanged(track, "left", "0px");
      setStyleIfChanged(track, length, "0px");
    }

    // A self-mode track sits inside the scrolling content, moved into view by
    // `translate`, so following a scroll changes no layout. How far the tracks
    // reach into the content, for telling whether they make it overflow.
    let reachX = 0;
    let reachY = 0;
    let released = false;

    // What the last `measure` read, for `apply` to write.
    let placement:
      | {
          originLeft: number;
          originTop: number;
          startY: number;
          startX: number;
          trackSize: number;
          vpW: number;
          vpH: number;
          scrollLeft: number;
          scrollTop: number;
          maxScrollX: number;
          maxScrollY: number;
          rtl: boolean;
        }
      | undefined;

    // Content that shrank can leave a self-mode track as the furthest thing in
    // it, holding the old scroll size open. The tracks are only then moved
    // back to the start before measuring; every other update leaves them
    // alone, since moving them would cost a second layout.
    function inspect(): void {
      released = false;
      if (!selfMode || (reachX === 0 && reachY === 0)) return;
      const { scrollWidth, scrollHeight, clientWidth, clientHeight } = viewport;
      const holdsX =
        scrollWidth > clientWidth && (reachX < 0 || reachX >= scrollWidth - OVERFLOW_EPSILON);
      const holdsY = scrollHeight > clientHeight && reachY >= scrollHeight - OVERFLOW_EPSILON;
      released = holdsX || holdsY;
    }

    function release(): void {
      if (!released) return;
      for (const pair of [yTrack, xTrack]) {
        if (pair?.track.parentElement !== viewport) continue;
        pair.track.style.translate = "";
        pair.track.style.width = "0px";
        pair.track.style.height = "0px";
      }
    }

    function hideTracks(): void {
      metricsY = { visible: false, size: 0, offset: 0 };
      metricsX = { visible: false, size: 0, offset: 0 };
      placement = undefined;
    }

    function measure(): void {
      const vpW = viewport.clientWidth;
      const vpH = viewport.clientHeight;
      if (vpW <= 0 || vpH <= 0) return hideTracks();

      const zoom = zoomOf(viewport);
      const scrollW = viewport.scrollWidth;
      const scrollH = viewport.scrollHeight;
      const maxScrollX = Math.max(0, scrollW - vpW);
      const maxScrollY = Math.max(0, scrollH - vpH);

      const style = getComputedStyle(viewport);
      const rtl = style.direction === "rtl";
      const hasY = allowY && isScrollableOverflow(style.overflowY) && maxScrollY > OVERFLOW_EPSILON;
      const hasX = allowX && isScrollableOverflow(style.overflowX) && maxScrollX > OVERFLOW_EPSILON;
      if (!hasY && !hasX) return hideTracks();

      const trackSize = parsePx(
        style.getPropertyValue("--scrollbar-track-size"),
        DEFAULT_TRACK_SIZE,
      );
      const edgeInset = parsePx(style.getPropertyValue("--scrollbar-inset"), DEFAULT_EDGE_INSET);
      const minThumb = parsePx(style.getPropertyValue("--scrollbar-min-thumb"), DEFAULT_MIN_THUMB);

      const topIn = resolveInset(options.insetTop, zoom);
      const bottomIn = resolveInset(options.insetBottom, zoom);
      const leftIn = resolveInset(options.insetLeft, zoom);
      const rightIn = resolveInset(options.insetRight, zoom);

      const nextInsetEls = new Set<HTMLElement>();
      for (const { element } of [topIn, bottomIn, leftIn, rightIn]) {
        if (element) nextInsetEls.add(element);
      }
      for (const el of insetEls) if (!nextInsetEls.has(el)) unwatch(el);
      for (const el of nextInsetEls) if (!insetEls.has(el)) watch(el);
      insetEls = nextInsetEls;

      const vpRect = viewport.getBoundingClientRect();
      const corners = readCornerRadii(viewport, host, vpRect, zoom, cornerRadius);
      const { scrollTop, scrollLeft } = viewport;

      let originLeft: number;
      let originTop: number;
      if (host) {
        const hostRect = host.getBoundingClientRect();
        originLeft = (vpRect.left - hostRect.left) / zoom - host.clientLeft + viewport.clientLeft;
        originTop = (vpRect.top - hostRect.top) / zoom - host.clientTop + viewport.clientTop;
      } else {
        originLeft = rtl
          ? Math.min(0, Math.max(-maxScrollX, scrollLeft))
          : Math.min(maxScrollX, Math.max(0, scrollLeft));
        originTop = Math.min(maxScrollY, Math.max(0, scrollTop));
      }

      const boundsY = computeTrackBounds({
        viewportLength: vpH,
        edgeInset,
        startInset: topIn.px,
        endInset: bottomIn.px,
        startCornerRadius: corners.topRight,
        endCornerRadius: corners.bottomRight,
        reserveEndForOtherAxis: hasX ? trackSize + edgeInset : 0,
      });
      trackLenY = boundsY.length;
      metricsY = hasY
        ? computeThumbMetrics({
            scrollSize: scrollH,
            clientSize: vpH,
            scrollPos: scrollTop,
            trackLength: boundsY.length,
            minThumbSize: minThumb,
          })
        : { visible: false, size: 0, offset: 0 };

      const boundsX = computeTrackBounds({
        viewportLength: vpW,
        edgeInset,
        startInset: leftIn.px,
        endInset: rightIn.px,
        startCornerRadius: corners.bottomLeft,
        endCornerRadius: corners.bottomRight,
        reserveEndForOtherAxis: hasY ? trackSize + edgeInset : 0,
      });
      trackLenX = boundsX.length;
      metricsX = hasX
        ? computeThumbMetrics({
            scrollSize: scrollW,
            clientSize: vpW,
            scrollPos: normalizeScrollLeft(scrollLeft, maxScrollX, rtl),
            trackLength: boundsX.length,
            minThumbSize: minThumb,
          })
        : { visible: false, size: 0, offset: 0 };

      placement = {
        originLeft,
        originTop,
        startY: boundsY.start,
        startX: boundsX.start,
        trackSize,
        vpW,
        vpH,
        scrollLeft,
        scrollTop,
        maxScrollX,
        maxScrollY,
        rtl,
      };
    }

    function place(
      pair: { track: HTMLDivElement; thumb: HTMLDivElement },
      left: number,
      top: number,
    ): void {
      if (selfMode) {
        setStyleIfChanged(pair.track, "translate", `${left}px ${top}px`);
      } else {
        setStyleIfChanged(pair.track, "left", `${left}px`);
        setStyleIfChanged(pair.track, "top", `${top}px`);
      }
    }

    function apply(): void {
      if (placement) {
        const { originLeft, originTop, startX, startY, trackSize, vpW, vpH } = placement;
        if (released) {
          // Only the tracks held the content open this far.
          const { scrollLeft, scrollTop, maxScrollX, maxScrollY, rtl } = placement;
          if (scrollTop > maxScrollY) viewport.scrollTop = maxScrollY;
          const [least, most] = rtl ? [-maxScrollX, 0] : [0, maxScrollX];
          if (scrollLeft < least) viewport.scrollLeft = least;
          else if (scrollLeft > most) viewport.scrollLeft = most;
        }
        if (yTrack && metricsY.visible) {
          if (selfMode) setStyleIfChanged(yTrack.track, "width", "");
          place(yTrack, originLeft + vpW - trackSize, originTop + startY);
          setStyleIfChanged(yTrack.track, "height", `${trackLenY}px`);
          setStyleIfChanged(yTrack.thumb, "height", `${metricsY.size}px`);
          setStyleIfChanged(yTrack.thumb, "transform", `translate3d(0, ${metricsY.offset}px, 0)`);
        }
        if (xTrack && metricsX.visible) {
          if (selfMode) setStyleIfChanged(xTrack.track, "height", "");
          place(xTrack, originLeft + startX, originTop + vpH - trackSize);
          setStyleIfChanged(xTrack.track, "width", `${trackLenX}px`);
          setStyleIfChanged(xTrack.thumb, "width", `${metricsX.size}px`);
          setStyleIfChanged(xTrack.thumb, "transform", `translate3d(${metricsX.offset}px, 0, 0)`);
        }
        // Right to left, content overflows toward negative offsets.
        const right = metricsY.visible ? originLeft + vpW : originLeft + startX + trackLenX;
        reachX = placement.rtl ? -1 : right;
        reachY = metricsX.visible ? originTop + vpH : originTop + startY + trackLenY;
      } else {
        reachX = 0;
        reachY = 0;
      }
      syncTrackVisibility();
    }

    const scroller: Scroller = { viewport, inspect, release, measure, apply };
    const update = (): void => updateScrollers([scroller]);
    const schedule = (): void => scheduleUpdate(scroller);

    const watched = new Set<Element>();
    function watch(el: Element): void {
      watched.add(el);
      watchSize(el, scroller);
    }
    function unwatch(el: Element): void {
      watched.delete(el);
      unwatchSize(el, scroller);
    }

    function scheduleHide(): void {
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => {
        scrolling = false;
        syncTrackVisibility();
      }, hideDelay);
    }

    function onScroll(): void {
      scrolling = true;
      schedule();
      scheduleHide();
    }

    function isInNestedPopover(target: EventTarget | null): boolean {
      if (!(target instanceof Element)) return false;
      const popover = target.closest(".kit-popover-card");
      return popover !== null && popover !== hoverTarget && hoverTarget.contains(popover);
    }

    // Also bound to pointermove: when the attachment starts while the pointer
    // is already inside hoverTarget, no pointerenter arrives until it leaves.
    // Pointer activity inside a descendant popover card belongs to that
    // popover, not the enclosing scroll container.
    let pointerTarget: EventTarget | null = null;
    function onPointerInside(event: PointerEvent): void {
      if (event.pointerType === "touch") return;
      if (event.type === "pointermove" && event.target === pointerTarget) return;
      pointerTarget = event.target;
      if (isInNestedPopover(event.target)) {
        if (hovered) {
          hovered = false;
          syncTrackVisibility();
        }
        return;
      }
      if (hovered) return;
      hovered = true;
      update();
    }

    function onPointerLeave(event: PointerEvent): void {
      if (event.pointerType === "touch") return;
      pointerTarget = null;
      hovered = false;
      syncTrackVisibility();
    }

    function wireTrack(
      kind: "x" | "y",
      pair: { track: HTMLDivElement; thumb: HTMLDivElement },
    ): () => void {
      const { track, thumb } = pair;
      let startPointer = 0;
      let startScroll = 0;
      let activePointerId: number | null = null;

      const isRtl = (): boolean => getComputedStyle(viewport).direction === "rtl";

      function readScrollPos(): number {
        if (kind === "y") return viewport.scrollTop;
        const maxX = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
        return normalizeScrollLeft(viewport.scrollLeft, maxX, isRtl());
      }

      function writeScrollPos(visualPos: number): void {
        if (kind === "y") {
          viewport.scrollTop = visualPos;
          return;
        }
        const maxX = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
        viewport.scrollLeft = denormalizeScrollLeft(visualPos, maxX, isRtl());
      }

      function startDrag(pointerId: number, clientCoord: number): void {
        const zoom = zoomOf(viewport);
        draggingAxis = kind;
        activePointerId = pointerId;
        startPointer = clientCoord / zoom;
        startScroll = readScrollPos();
        try {
          thumb.setPointerCapture(pointerId);
        } catch {
          // Synthetic PointerEvents in tests may not have an active pointer id.
        }
        window.addEventListener("pointermove", onPointerMove);
        window.addEventListener("pointerup", endDrag);
        window.addEventListener("pointercancel", endDrag);
        syncTrackVisibility();
      }

      function stopFollowingPointer(): void {
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", endDrag);
        window.removeEventListener("pointercancel", endDrag);
      }

      function onThumbPointerDown(event: PointerEvent): void {
        if (event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        startDrag(event.pointerId, kind === "y" ? event.clientY : event.clientX);
      }

      function onTrackPointerDown(event: PointerEvent): void {
        if (event.button !== 0 || event.target !== track) return;
        event.preventDefault();
        event.stopPropagation();
        update();
        const zoom = zoomOf(viewport);
        const rect = track.getBoundingClientRect();
        const clickOffset =
          (kind === "y" ? event.clientY - rect.top : event.clientX - rect.left) / zoom;
        const metrics = kind === "y" ? metricsY : metricsX;
        const trackLength = kind === "y" ? trackLenY : trackLenX;
        const nextPos = scrollPosForTrackClick({
          clickOffsetInTrack: clickOffset,
          scrollSize: kind === "y" ? viewport.scrollHeight : viewport.scrollWidth,
          clientSize: kind === "y" ? viewport.clientHeight : viewport.clientWidth,
          trackLength,
          thumbSize: metrics.size,
        });
        writeScrollPos(nextPos);
        update();
        startDrag(event.pointerId, kind === "y" ? event.clientY : event.clientX);
      }

      function onMouseDown(event: MouseEvent): void {
        // Prevent focus theft (e.g. Typeahead or CommandPalette search inputs)
        // when pressing a scrollbar track or thumb.
        if (event.button === 0) event.preventDefault();
      }

      function onPointerMove(event: PointerEvent): void {
        if (draggingAxis !== kind || activePointerId !== event.pointerId) return;
        const zoom = zoomOf(viewport);
        const deltaPx = (kind === "y" ? event.clientY : event.clientX) / zoom - startPointer;
        const metrics = kind === "y" ? metricsY : metricsX;
        const trackLength = kind === "y" ? trackLenY : trackLenX;
        const nextPos = scrollPosForThumbDelta({
          startScrollPos: startScroll,
          deltaPx,
          scrollSize: kind === "y" ? viewport.scrollHeight : viewport.scrollWidth,
          clientSize: kind === "y" ? viewport.clientHeight : viewport.clientWidth,
          trackLength,
          thumbSize: metrics.size,
        });
        // The scroll this causes moves the thumb.
        writeScrollPos(nextPos);
      }

      function endDrag(event: PointerEvent): void {
        if (draggingAxis !== kind || activePointerId !== event.pointerId) return;
        stopFollowingPointer();
        draggingAxis = null;
        activePointerId = null;
        try {
          if (thumb.hasPointerCapture(event.pointerId))
            thumb.releasePointerCapture(event.pointerId);
        } catch {
          // Ignore if already released.
        }
        syncTrackVisibility();
        if (!hovered) scheduleHide();
      }

      function onTrackEnter(event: PointerEvent): void {
        if (event.pointerType === "touch") return;
        track.dataset["hover"] = "true";
      }

      function onTrackLeave(event: PointerEvent): void {
        if (event.pointerType === "touch") return;
        delete track.dataset["hover"];
      }

      function onTrackWheel(event: WheelEvent): void {
        if (event.defaultPrevented || event.ctrlKey || draggingAxis !== null) return;
        const style = getComputedStyle(viewport);
        const canScrollX = isScrollableOverflow(style.overflowX);
        const canScrollY = isScrollableOverflow(style.overflowY);
        const fontSize = parsePx(style.fontSize, 16);
        const lineHeight = parsePx(style.lineHeight, fontSize * 1.2);

        let { dx, dy } = wheelDeltaToPixels({
          deltaX: event.deltaX,
          deltaY: event.deltaY,
          deltaMode: event.deltaMode,
          lineHeight,
          pageWidth: viewport.clientWidth,
          pageHeight: viewport.clientHeight,
        });

        const maxScrollX = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
        const maxScrollY = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
        if (event.shiftKey && dx === 0 && dy !== 0 && canScrollX && maxScrollX > OVERFLOW_EPSILON) {
          dx = dy;
          dy = 0;
        }

        const applyX = canScrollX ? dx : 0;
        const applyY = canScrollY ? dy : 0;
        if (applyX === 0 && applyY === 0) return;

        const prevLeft = viewport.scrollLeft;
        const prevTop = viewport.scrollTop;
        if (typeof viewport.scrollBy === "function") {
          viewport.scrollBy({ left: applyX, top: applyY, behavior: "instant" });
        } else {
          viewport.scrollLeft = prevLeft + applyX;
          viewport.scrollTop = prevTop + applyY;
        }

        const moved = viewport.scrollLeft !== prevLeft || viewport.scrollTop !== prevTop;
        const contained =
          (applyY !== 0 &&
            maxScrollY > OVERFLOW_EPSILON &&
            isContainedOverscroll(style.overscrollBehaviorY)) ||
          (applyX !== 0 &&
            maxScrollX > OVERFLOW_EPSILON &&
            isContainedOverscroll(style.overscrollBehaviorX));

        if (moved || contained) event.preventDefault();
        if (moved) onScroll();
      }

      track.addEventListener("pointerdown", onTrackPointerDown);
      track.addEventListener("mousedown", onMouseDown);
      track.addEventListener("pointerenter", onTrackEnter);
      track.addEventListener("pointerleave", onTrackLeave);
      if (host) track.addEventListener("wheel", onTrackWheel, { passive: false });
      thumb.addEventListener("pointerdown", onThumbPointerDown);
      thumb.addEventListener("pointermove", onPointerMove);
      thumb.addEventListener("pointerup", endDrag);
      thumb.addEventListener("pointercancel", endDrag);
      thumb.addEventListener("lostpointercapture", endDrag);

      return () => {
        track.removeEventListener("pointerdown", onTrackPointerDown);
        track.removeEventListener("mousedown", onMouseDown);
        track.removeEventListener("pointerenter", onTrackEnter);
        track.removeEventListener("pointerleave", onTrackLeave);
        if (host) track.removeEventListener("wheel", onTrackWheel);
        thumb.removeEventListener("pointerdown", onThumbPointerDown);
        thumb.removeEventListener("pointermove", onPointerMove);
        thumb.removeEventListener("pointerup", endDrag);
        thumb.removeEventListener("pointercancel", endDrag);
        thumb.removeEventListener("lostpointercapture", endDrag);
        stopFollowingPointer();
      };
    }

    const cleanups: (() => void)[] = [];
    if (yTrack) cleanups.push(wireTrack("y", yTrack));
    if (xTrack) cleanups.push(wireTrack("x", xTrack));

    const isTrack = (node: Node): boolean => node === yTrack?.track || node === xTrack?.track;

    // The content's size is its children's sizes, plus whatever overflows
    // them deeper down, which only shows as a change to the tree. The records
    // name the children that came and went, so a scroller with thousands of
    // them never goes through them all again.
    const contentChanged = new MutationObserver((records) => {
      let relevant = false;
      for (const { target, addedNodes, removedNodes } of records) {
        if (target !== viewport) {
          relevant = true;
          continue;
        }
        for (const nodes of [removedNodes, addedNodes]) {
          for (const node of nodes) {
            if (isTrack(node)) continue;
            relevant = true;
            if (!(node instanceof Element)) continue;
            if (node.parentNode !== viewport) unwatch(node);
            else if (!watched.has(node)) watch(node);
          }
        }
      }
      if (relevant) schedule();
    });

    contentChanged.observe(viewport, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    // Each newly watched element is reported after the next layout, which
    // places the tracks before the first paint.
    watch(viewport);
    if (host) watch(host);
    for (const child of viewport.children) watch(child);
    syncTrackVisibility();

    viewport.addEventListener("scroll", onScroll, { passive: true });
    hoverTarget.addEventListener("pointerenter", onPointerInside);
    hoverTarget.addEventListener("pointermove", onPointerInside);
    hoverTarget.addEventListener("pointerleave", onPointerLeave);
    window.addEventListener("resize", schedule);

    return () => {
      pending.delete(scroller);
      clearTimeout(hideTimer);
      viewport.removeEventListener("scroll", onScroll);
      hoverTarget.removeEventListener("pointerenter", onPointerInside);
      hoverTarget.removeEventListener("pointermove", onPointerInside);
      hoverTarget.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("resize", schedule);
      contentChanged.disconnect();
      for (const el of watched) unwatchSize(el, scroller);
      cleanups.forEach((cleanup) => cleanup());
      yTrack?.track.remove();
      xTrack?.track.remove();
      viewport.removeAttribute("data-kit-overlay-scroll-viewport");
      if (host) releaseHostAttr(host);
      else viewport.removeAttribute("data-kit-overlay-scroll-self");
    };
  };
}

/*
 * Drag-to-pan, cursor-anchored wheel zoom (which also covers trackpad
 * pinch), two-finger touch pinch, and double-tap (or double-click) zoom
 * for a viewport
 * element and the transformed element inside it. Shared by the inline
 * Mermaid viewer (imperative DOM) and MediaViewer (as a Svelte attachment
 * body).
 *
 * The pan element is transformed with `translate() scale()` around its
 * center; the viewport clips it and receives the pointer and wheel events.
 * While zoomed the viewport carries `data-zoomed`, so CSS can hand
 * touch-action back to the page only at scale 1.
 */

const MIN_SCALE = 0.4;
const MAX_SCALE = 8;
const WHEEL_ZOOM_SENSITIVITY = 0.0015;
const WHEEL_DELTA_LINE = 1;
const WHEEL_DELTA_PAGE = 2;
const DOUBLE_TAP_SCALE = 2.5;
// A tap never moves TAP_SLOP px from its start and lasts under TAP_MS;
// a second tap
// within DOUBLE_TAP_MS and DOUBLE_TAP_SLOP px of the first is a double tap.
const TAP_SLOP = 10;
const TAP_MS = 300;
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_SLOP = 30;
// A pinch ending within 5% of 1 (or below 1 when it started at/above 1)
// settles cleanly back to 1 centered so swipe paging works again.
const PINCH_SETTLE_TOLERANCE = 0.05;
// A swipe travels at least SWIPE_MIN px, mostly horizontally.
const SWIPE_MIN = 50;
const SWIPE_AXIS_RATIO = 1.5;

export interface PanZoomView {
  scale: number;
  /** CSS pixel offsets from the viewport center. */
  offsetX: number;
  offsetY: number;
}

export interface PanZoomLimits {
  /** Minimum scale, above 0 and at most 1. Defaults to 0.4 for invalid values. */
  minScale?: number;
  /** Maximum scale, at least 1. Defaults to 8 for invalid values. */
  maxScale?: number;
}

/** Contained image sizing, after load, using positive fractional CSS box dimensions.
 * Rotation is a multiple of 90 degrees; dpr is physical pixels per CSS pixel. */
export function actualPixelSize(
  image: { width: number; height: number },
  box: { width: number; height: number },
  dpr: number,
  rotation = 0,
): { fittedWidth: number; scale: number } {
  if (
    ![image.width, image.height, box.width, box.height, dpr].every(
      (value) => Number.isFinite(value) && value > 0,
    )
  )
    throw new RangeError(
      "Image dimensions, box dimensions, and DPR must be positive finite numbers",
    );
  if (!Number.isFinite(rotation) || rotation % 90 !== 0)
    throw new RangeError("Rotation must be a finite multiple of 90 degrees");
  const quarterTurn = rotation % 180 !== 0;
  const width = quarterTurn ? image.height : image.width;
  const height = quarterTurn ? image.width : image.height;
  const fittedWidth = Math.min(box.width, (box.height * width) / height);
  return { fittedWidth, scale: width / (fittedWidth * dpr) };
}

export interface PanZoomOptions extends PanZoomLimits {
  /** One-finger touch or pen swipe at scale 1 (not mouse drags): 1 when
   * the finger moved left (show the next item), -1 when it moved right. */
  onSwipe?: (direction: 1 | -1) => void;
  /** Changed gesture input, settling, and cancellation report the completed view.
   * reset() always reports, even at identity; construction and setView are silent. */
  onChange?: (view: PanZoomView) => void;
}

export interface PanZoom {
  /** A detached copy of the current view. */
  getView: () => PanZoomView;
  /** Apply a view silently. Invalid views are ignored; scale is clamped. */
  setView: (view: PanZoomView) => void;
  /** Replace limits silently, clamping the current view while retaining active gestures. */
  setLimits: (limits: PanZoomLimits) => void;
  /** Multiply the current scale around the viewport center (clamped to limits). */
  zoomBy: (factor: number) => void;
  /** Pan by CSS pixels (dx, dy). */
  panBy: (dx: number, dy: number) => void;
  /** Back to scale 1, no offset. */
  reset: () => void;
  /** Remove the listeners (the transform is left as is). */
  destroy: () => void;
}

export function attachPanZoom(
  viewport: HTMLElement,
  pan: HTMLElement,
  options: PanZoomOptions = {},
): PanZoom {
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;
  let minScale = MIN_SCALE;
  let maxScale = MAX_SCALE;
  // Scale keeps full precision: a pinch or slow wheel arrives as many tiny
  // ratios, and rounding each step would discard them. CSS serialization
  // may round the rendered transform; controller state stays unrounded.
  const clamp = (value: number) => Math.min(maxScale, Math.max(minScale, value));
  // Active pointers by id, at their last seen position. One pointer
  // drags; two pinch (zoom around their midpoint) and pan together.
  const pointers = new Map<number, { x: number; y: number }>();
  // The touch or pen gesture in progress, from its first pointer down to
  // its last pointer up, with the view it started from; `multi` once a
  // second finger joined, `moved` once it left the tap slop.
  let gesture: {
    x: number;
    y: number;
    time: number;
    scale: number;
    offsetX: number;
    offsetY: number;
    multi: boolean;
    moved: boolean;
    swipeEligible: boolean;
  } | null = null;
  let lastTap: { x: number; y: number; time: number } | null = null;
  // When the pointer path last handled a double tap, so the dblclick the
  // browser may send for the same taps is not handled again.
  let doubleTapTime = -Infinity;
  // Whether this viewport saw the first press of a double-click / double-tap,
  // so double-clicking a thumbnail that opens the viewer on the first click
  // does not zoom the newly mounted viewport on the second click.
  let sawFirstPress = false;

  const getView = (): PanZoomView => ({ scale, offsetX, offsetY });

  const valid = (view: PanZoomView) =>
    view != null &&
    Number.isFinite(view.scale) &&
    view.scale > 0 &&
    Number.isFinite(view.offsetX) &&
    Number.isFinite(view.offsetY);

  const commit = (view: PanZoomView): boolean => {
    if (!valid(view)) return false;
    if (view.scale === scale && view.offsetX === offsetX && view.offsetY === offsetY) return false;
    ({ scale, offsetX, offsetY } = view);
    return true;
  };

  const updateTransform = (notify = true) => {
    pan.style.transform = `translate(${offsetX}px, ${offsetY}px) scale(${scale})`;
    if (atRest(scale)) delete viewport.dataset["zoomed"];
    else viewport.dataset["zoomed"] = "true";
    if (notify) options.onChange?.(getView());
  };

  /** Apply a view from outside the gesture. A changed view also becomes
   * the active touch gesture's cancellation destination, so only later
   * movement rolls back; an equal echo leaves the destination alone. */
  const apply = (view: PanZoomView): boolean => {
    if (!commit(view)) return false;
    if (gesture) {
      Object.assign(gesture, view);
      if (!atRest(scale)) gesture.swipeEligible = false;
    }
    return true;
  };

  const setView = (view: PanZoomView) => {
    if (view == null || !Number.isFinite(view.scale) || view.scale <= 0) return;
    if (apply({ scale: clamp(view.scale), offsetX: view.offsetX, offsetY: view.offsetY }))
      updateTransform(false);
  };

  const setLimits = (limits: PanZoomLimits) => {
    const requestedMin = limits.minScale ?? MIN_SCALE;
    const requestedMax = limits.maxScale ?? MAX_SCALE;
    minScale =
      Number.isFinite(requestedMin) && requestedMin > 0 && requestedMin <= 1
        ? requestedMin
        : MIN_SCALE;
    maxScale = Number.isFinite(requestedMax) && requestedMax >= 1 ? requestedMax : MAX_SCALE;
    setView(getView());
    if (gesture) gesture.scale = clamp(gesture.scale);
  };

  const reset = () => {
    apply({ scale: 1, offsetX: 0, offsetY: 0 });
    updateTransform();
  };

  const zoomBy = (factor: number) => {
    if (!Number.isFinite(factor) || factor <= 0) return;
    let nextScale = clamp(scale * factor);
    if (Math.abs(nextScale - 1) < 0.01) nextScale = 1;
    const next =
      nextScale === 1
        ? { scale: 1, offsetX: 0, offsetY: 0 }
        : scaleAround(getView(), nextScale, 0, 0);
    if (apply(next)) updateTransform();
  };

  const panBy = (dx: number, dy: number) => {
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
    if (apply({ scale, offsetX: offsetX + dx, offsetY: offsetY + dy })) updateTransform();
  };

  /** Scale around a viewport-center-relative origin without committing. */
  const scaleAround = (
    view: PanZoomView,
    nextScale: number,
    originX: number,
    originY: number,
  ): PanZoomView => {
    nextScale = clamp(nextScale);
    if (nextScale === view.scale) return view;
    const scaleRatio = nextScale / view.scale;
    return {
      scale: nextScale,
      offsetX: originX - (originX - view.offsetX) * scaleRatio,
      offsetY: originY - (originY - view.offsetY) * scaleRatio,
    };
  };

  const zoomTo = (nextScale: number, originX: number, originY: number) => {
    if (commit(scaleAround(getView(), nextScale, originX, originY))) updateTransform();
  };

  /** Viewport-center-relative coordinates, the origin zoomTo expects. */
  const fromCenter = (x: number, y: number) => {
    const rect = viewport.getBoundingClientRect();
    return { x: x - rect.left - rect.width / 2, y: y - rect.top - rect.height / 2 };
  };

  const onMouseDown = (event: MouseEvent) => {
    if (event.button === 0 && event.detail === 1) sawFirstPress = true;
  };

  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (pointers.size >= 2) return;
    if (event.pointerType !== "mouse") {
      if (pointers.size === 0) {
        sawFirstPress = true;
        gesture = {
          x: event.clientX,
          y: event.clientY,
          time: event.timeStamp,
          scale,
          offsetX,
          offsetY,
          multi: false,
          moved: false,
          swipeEligible: atRest(scale),
        };
      } else if (gesture) {
        gesture.multi = true;
        lastTap = null;
      }
    }
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    viewport.dataset["panning"] = "true";
    try {
      viewport.setPointerCapture?.(event.pointerId);
    } catch {
      // Synthetic or already-released pointers can't be captured.
    }
  };

  const onPointerMove = (event: PointerEvent) => {
    const previous = pointers.get(event.pointerId);
    if (!previous) return;
    const next = { x: event.clientX, y: event.clientY };
    if (gesture && !gesture.moved && distance(next, gesture) >= TAP_SLOP) gesture.moved = true;
    if (pointers.size === 1) {
      pointers.set(event.pointerId, next);
      if (
        commit({
          scale,
          offsetX: offsetX + (next.x - previous.x),
          offsetY: offsetY + (next.y - previous.y),
        })
      )
        updateTransform();
      return;
    }
    const other = Array.from(pointers.entries()).find(([id]) => id !== event.pointerId)?.[1];
    if (!other) return;
    const before = { distance: distance(previous, other), mid: midpoint(previous, other) };
    const after = { distance: distance(next, other), mid: midpoint(next, other) };
    pointers.set(event.pointerId, next);
    // Follow the fingers' midpoint, then scale around it, and commit both
    // as one view. A pinch clamped at a limit still pans.
    let view = {
      scale,
      offsetX: offsetX + (after.mid.x - before.mid.x),
      offsetY: offsetY + (after.mid.y - before.mid.y),
    };
    const origin = fromCenter(after.mid.x, after.mid.y);
    if (before.distance > 0)
      view = scaleAround(view, scale * (after.distance / before.distance), origin.x, origin.y);
    if (commit(view)) updateTransform();
  };

  const endPointer = (event: PointerEvent) => {
    if (!pointers.delete(event.pointerId)) return;
    try {
      viewport.releasePointerCapture?.(event.pointerId);
    } catch {
      // Already released.
    }
    if (event.type === "pointercancel" && gesture) {
      // The browser took the gesture (e.g. to scroll the page past an
      // inline diagram): undo what its first moves did, and it is no tap.
      const start = gesture;
      gesture = null;
      if (start.scale !== scale || start.offsetX !== offsetX || start.offsetY !== offsetY) {
        ({ scale, offsetX, offsetY } = start);
        updateTransform();
      }
      lastTap = null;
    }
    if (pointers.size > 0) return;
    delete viewport.dataset["panning"];
    // A pinch that returns near 1 (or below 1 when it started at/above 1)
    // settles cleanly at 1 centered so swipe paging works again. Drags keep
    // whatever scale they started from, such as exact image sizing.
    if (
      gesture?.multi &&
      scale !== gesture.scale &&
      scale <= 1 + PINCH_SETTLE_TOLERANCE &&
      (scale >= 1 - PINCH_SETTLE_TOLERANCE || gesture.scale >= 1 - PINCH_SETTLE_TOLERANCE) &&
      (scale !== 1 || offsetX !== 0 || offsetY !== 0)
    ) {
      scale = 1;
      offsetX = 0;
      offsetY = 0;
      updateTransform();
    }
    const ended = gesture;
    gesture = null;
    if (!ended) return;
    if (ended.multi) {
      lastTap = null;
      return;
    }
    endTouchGesture(ended, event);
  };

  const endTouchGesture = (start: NonNullable<typeof gesture>, event: PointerEvent) => {
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (
      options.onSwipe &&
      start.swipeEligible &&
      atRest(scale) &&
      Math.abs(dx) >= SWIPE_MIN &&
      Math.abs(dx) > Math.abs(dy) * SWIPE_AXIS_RATIO
    ) {
      lastTap = null;
      options.onSwipe(dx < 0 ? 1 : -1);
      return;
    }
    if (start.moved || Math.hypot(dx, dy) >= TAP_SLOP || event.timeStamp - start.time >= TAP_MS) {
      lastTap = null;
      return;
    }
    const tap = { x: event.clientX, y: event.clientY, time: event.timeStamp };
    if (
      lastTap &&
      tap.time - lastTap.time < DOUBLE_TAP_MS &&
      distance(tap, lastTap) < DOUBLE_TAP_SLOP
    ) {
      lastTap = null;
      doubleTapTime = event.timeStamp;
      toggleZoom(tap.x, tap.y);
      return;
    }
    lastTap = tap;
  };

  /** Zoomed: back to the whole view. At scale 1: zoom in on the point. */
  const toggleZoom = (x: number, y: number) => {
    if (!atRest(scale)) {
      reset();
    } else {
      const origin = fromCenter(x, y);
      zoomTo(DOUBLE_TAP_SCALE, origin.x, origin.y);
    }
  };

  // iOS Safari sends pointer events for only the first tap of a double
  // tap; the second arrives as clicks and a dblclick. A mouse double-click
  // lands here too.
  const onDoubleClick = (event: MouseEvent) => {
    lastTap = null;
    const hadFirstPress = sawFirstPress;
    sawFirstPress = false;
    if ((event.detail >= 2 || event.isTrusted) && !hadFirstPress) return;
    if (event.timeStamp - doubleTapTime < DOUBLE_TAP_MS * 2) return;
    toggleZoom(event.clientX, event.clientY);
  };

  const onWheel = (event: WheelEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const origin = fromCenter(event.clientX, event.clientY);
    zoomTo(
      scale * Math.exp(-normalizeWheelDelta(event, viewport) * WHEEL_ZOOM_SENSITIVITY),
      origin.x,
      origin.y,
    );
  };

  setLimits(options);
  viewport.addEventListener("mousedown", onMouseDown);
  viewport.addEventListener("dblclick", onDoubleClick);
  viewport.addEventListener("pointerdown", onPointerDown);
  viewport.addEventListener("pointermove", onPointerMove);
  viewport.addEventListener("pointerup", endPointer);
  viewport.addEventListener("pointercancel", endPointer);
  viewport.addEventListener("wheel", onWheel, { passive: false });
  updateTransform(false);

  return {
    getView,
    setView,
    setLimits,
    zoomBy,
    panBy,
    reset,
    destroy() {
      delete viewport.dataset["panning"];
      viewport.removeEventListener("mousedown", onMouseDown);
      viewport.removeEventListener("dblclick", onDoubleClick);
      viewport.removeEventListener("pointerdown", onPointerDown);
      viewport.removeEventListener("pointermove", onPointerMove);
      viewport.removeEventListener("pointerup", endPointer);
      viewport.removeEventListener("pointercancel", endPointer);
      viewport.removeEventListener("wheel", onWheel);
    },
  };
}

function distance(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function midpoint(a: { x: number; y: number }, b: { x: number; y: number }) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function normalizeWheelDelta(event: WheelEvent, viewport: HTMLElement): number {
  if (event.deltaMode === WHEEL_DELTA_LINE) return event.deltaY * 16;
  if (event.deltaMode === WHEEL_DELTA_PAGE)
    return event.deltaY * (viewport.clientHeight || window.innerHeight || 800);
  return event.deltaY;
}

/** Unzoomed for paging, page scroll, and double tap: within 0.1% of 1,
 * so float residue from a pinch out and back does not count as zoom. */
function atRest(value: number): boolean {
  return Math.abs(value - 1) < 0.001;
}

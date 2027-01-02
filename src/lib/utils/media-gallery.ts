/*
 * Page-wide gallery for MediaViewer. Anything that can expand (markdown
 * images, Mermaid diagrams, ImagePreview) registers its on-page element
 * here. Opening one item opens MediaViewer with every eligible item on the
 * page, in document order, so the viewer can page between them.
 *
 * Eligible means currently displayed: connected, rendered (not inside a
 * `display: none` / `visibility: hidden` subtree such as an inactive tab),
 * and in the same modal layer as the item that was opened. The set is
 * collected at open time, so it reflects the page as the user sees it.
 *
 * This module stays free of static .svelte imports so the markdown
 * post-processors that register items can load in the unit-test runtime;
 * the viewer component is imported on first open.
 */

import type { ImageDiffLabels, ImageDiffMode, ImageDiffSide } from "../components/image-diff.js";

export type MediaViewerItem =
  | {
      kind: "image";
      src: string;
      alt: string;
    }
  | MediaViewerImageDiffItem
  | {
      kind: "element";
      /** Deep-cloned into the viewer on display; the original stays in
       * place. Suited to static markup such as an SVG diagram: a clone
       * keeps no event listeners, canvas pixels, shadow roots, or live
       * form/media state, and it repeats the original's ids. */
      element: Element;
      /** Accessible name for the expanded view. */
      label: string;
      /** Extra class on the viewer's content wrapper (content-specific
       * global styles, e.g. Mermaid edge labels). */
      class?: string;
      /** Panel background (any CSS color) behind this item. */
      background?: string;
    }
  | MediaViewerVideoItem;

/** A before/after image comparison shown inside MediaViewer using ImageDiff. */
export interface MediaViewerImageDiffItem {
  kind: "image-diff";
  before: ImageDiffSide;
  after: ImageDiffSide;
  /** Visible caption and accessible name for the expanded view (e.g. file path). */
  label: string;
  /** Initial diff mode for this viewer session (defaults to "two-up"). */
  initialMode?: ImageDiffMode;
  /** Optional localized labels forwarded to ImageDiff. */
  diffLabels?: ImageDiffLabels;
}

/** Where a video was when it left the viewer. */
export interface MediaViewerVideoState {
  /** Playback position in seconds. */
  currentTime: number;
  /** True only when the viewer closed while the video played, so the
   * inline player should continue. Paging away pauses it: false. */
  playing: boolean;
  /** Whether the viewer's player was muted. */
  muted: boolean;
  /** The viewer's player volume, 0 to 1. */
  volume: number;
}

/** A video played in a fresh VideoPlayer, so playback hands over from the
 * inline player through `currentTime`, `playing`, `muted`, and `volume`,
 * and comes back through `onleave`. */
export interface MediaViewerVideoItem {
  kind: "video";
  /** The video URL; for a player with `<source>` children, its
   * `currentSrc`. Empty when the player has not picked a source yet
   * (`preload="none"`); the viewer then uses `sources`. */
  src: string;
  /** Sources in preference order, used when `src` is empty, so the
   * viewer's browser picks one it supports. */
  sources?: { src: string; type?: string }[];
  /** Accessible name for the expanded view. */
  label: string;
  /** Start position in seconds (the inline player's `currentTime`). */
  currentTime?: number;
  /** Start playing on display (the inline player was playing). */
  playing?: boolean;
  /** Start muted (the inline player was muted). */
  muted?: boolean;
  /** Start volume, 0 to 1 (the inline player's volume). */
  volume?: number;
  /** Called each time the video leaves the viewer: paging away, or the
   * viewer closing or unmounting. */
  onleave?: (state: MediaViewerVideoState) => void;
}

/** User-facing strings of the viewer, all with English defaults. */
export interface MediaViewerLabels {
  closeLabel?: string;
  resetLabel?: string;
  zoomInLabel?: string;
  zoomOutLabel?: string;
  previousLabel?: string;
  nextLabel?: string;
  /** Shown in place of an image when it fails to load. */
  errorLabel?: string;
  /** Announced while an image is loading. */
  loadingLabel?: string;
  /** Shown in place of a video when it fails to load. */
  videoErrorLabel?: string;
  /** Shown if the expanded viewer module fails to load. */
  viewerLoadErrorLabel?: string;
  /** Link text in the load-failure fallback when the item has a direct URL. */
  openOriginalLabel?: string;
  /** Accessible name when the item has none (an image with empty alt). */
  fallbackLabel?: string;
  /** Visible position counter when paging, e.g.
   * `(position, total) => \`${position} / ${total}\``. 1-based. */
  formatCounter?: (position: number, total: number) => string;
  /** Accessible name when paging, from the item's name, e.g.
   * `(label, position, total) => \`${label} (${position} of ${total})\``. */
  formatLabel?: (label: string, position: number, total: number) => string;
}

export interface OpenMediaViewerOptions extends MediaViewerLabels {
  /** Suspend app-level keyboard handling while the viewer is open;
   * returns the restore function called on close. Defaults to pushing a
   * "kit-media-viewer" scope on `appShortcuts`. Apps with their own
   * shortcut manager or modal stack hook in here. */
  onViewerOpen?: () => () => void;
  /** Called after the viewer closes, however it was closed. */
  onClose?: () => void;
  /** Control that initiated the open; marked with `data-kit-media-loading`
   * and `aria-busy` while the viewer chunk loads. Defaults to `origin`. */
  trigger?: HTMLElement;
  /** Called if loading the viewer module fails. */
  onError?: (error: unknown) => void;
}

const ITEM_ATTRIBUTE = "data-kit-media-item";
const LOADING_ATTRIBUTE = "data-kit-media-loading";
const MODAL_LAYER_SELECTOR = '[aria-modal="true"]';
const registeredItems = new WeakMap<Element, () => MediaViewerItem>();
let activeViewer: { close: () => void; elements: Element[] } | null = null;
let openGeneration = 0;
// The origin of the open still loading the viewer, if any.
let pendingOrigin: Element | null = null;
let cleanupPending: (() => void) | null = null;

function clearPendingState(): void {
  pendingOrigin = null;
  const cleanup = cleanupPending;
  cleanupPending = null;
  cleanup?.();
}

/** Cancel a pending open (its load resolves to nothing). */
function cancelPendingOpen(): void {
  openGeneration += 1;
  clearPendingState();
}

/** Mark `element` as an expandable gallery entry. `item` is called at
 * open time, so it can describe the element's current content. */
export function registerMediaViewerItem(element: Element, item: () => MediaViewerItem): void {
  registeredItems.set(element, item);
  element.setAttribute(ITEM_ATTRIBUTE, "");
}

export function unregisterMediaViewerItem(element: Element): void {
  // Even if it registers again before the load resolves (a re-render),
  // the open it requested is void.
  if (element === pendingOrigin) cancelPendingOpen();
  registeredItems.delete(element);
  element.removeAttribute(ITEM_ATTRIBUTE);
}

/** The eligible registered elements, in document order, for a viewer
 * opened from `origin`. `origin` itself is always included. */
export function collectMediaViewerGallery(origin: Element): Element[] {
  const layer = origin.closest(MODAL_LAYER_SELECTOR);
  const root = origin.getRootNode();
  const scope: ParentNode =
    root instanceof Document || root instanceof ShadowRoot ? root : origin.ownerDocument;
  return Array.from(scope.querySelectorAll(`[${ITEM_ATTRIBUTE}]`)).filter(
    (element) =>
      registeredItems.has(element) &&
      (element === origin ||
        (element.closest(MODAL_LAYER_SELECTOR) === layer && isDisplayed(element))),
  );
}

function isDisplayed(element: Element): boolean {
  if (typeof element.checkVisibility === "function") {
    return element.checkVisibility({ visibilityProperty: true });
  }
  // No client rects means a display:none subtree; visibility inherits, so
  // the element's own computed value covers hidden ancestors.
  return element.getClientRects().length > 0 && getComputedStyle(element).visibility !== "hidden";
}

function eventTargetsElement(event: Event, element: Element | null): boolean {
  if (!element) return false;
  if (typeof event.composedPath === "function") {
    return event.composedPath().includes(element);
  }
  return event.target instanceof Node && element.contains(event.target);
}

function isModifierKey(key: string): boolean {
  return (
    key === "Shift" ||
    key === "Control" ||
    key === "Alt" ||
    key === "Meta" ||
    key === "AltGraph" ||
    key === "CapsLock"
  );
}

function directMediaUrl(item: MediaViewerItem, baseURI: string): string | null {
  const raw =
    item.kind === "image"
      ? item.src
      : item.kind === "video"
        ? item.src || item.sources?.[0]?.src || ""
        : "";
  if (!raw) return null;
  try {
    const protocol = new URL(raw, baseURI).protocol;
    if (
      protocol === "http:" ||
      protocol === "https:" ||
      protocol === "blob:" ||
      protocol === "data:"
    ) {
      return raw;
    }
  } catch {
    return null;
  }
  return null;
}

function openLoadErrorFallback(origin: Element, options: OpenMediaViewerOptions): () => void {
  const doc = origin.ownerDocument;
  const item = registeredItems.get(origin)?.();
  const originalUrl = item ? directMediaUrl(item, doc.baseURI) : null;
  const messageText = options.viewerLoadErrorLabel ?? "Unable to open expanded view";
  const closeText = options.closeLabel ?? "Close";
  const openOriginalText = options.openOriginalLabel ?? "Open original";

  const previousFocus = doc.activeElement instanceof HTMLElement ? doc.activeElement : null;
  const restoreShortcuts = options.onViewerOpen?.();

  const backdrop = doc.createElement("div");
  backdrop.className = "kit-media-viewer-fallback";
  backdrop.setAttribute("role", "dialog");
  backdrop.setAttribute("aria-modal", "true");
  backdrop.setAttribute("aria-label", messageText);

  const panel = doc.createElement("div");
  panel.className = "kit-media-viewer-fallback__panel";
  panel.tabIndex = -1;

  const message = doc.createElement("p");
  message.className = "kit-media-viewer-fallback__message";
  message.textContent = messageText;

  const actions = doc.createElement("div");
  actions.className = "kit-media-viewer-fallback__actions";

  if (originalUrl) {
    const link = doc.createElement("a");
    link.className = "kit-media-viewer-fallback__link";
    link.href = originalUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = openOriginalText;
    actions.append(link);
  }

  const closeButton = doc.createElement("button");
  closeButton.type = "button";
  closeButton.className = "kit-media-viewer-fallback__close";
  closeButton.textContent = closeText;
  actions.append(closeButton);

  panel.append(message, actions);
  backdrop.append(panel);

  let closed = false;
  const onKeydown = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    close();
  };
  const close = () => {
    if (closed) return;
    closed = true;
    if (activeViewer?.close === close) activeViewer = null;
    doc.removeEventListener("keydown", onKeydown, true);
    backdrop.remove();
    restoreShortcuts?.();
    if (previousFocus?.isConnected) previousFocus.focus();
    options.onClose?.();
  };

  backdrop.addEventListener("click", (event) => {
    if (event.target === backdrop) close();
  });
  closeButton.addEventListener("click", close);
  doc.addEventListener("keydown", onKeydown, true);
  doc.body.append(backdrop);
  closeButton.focus();

  activeViewer = { close, elements: [origin] };
  return close;
}

/** Open MediaViewer on `origin`, paging through the page's other
 * eligible items. Replaces any viewer that is already open. The viewer
 * component loads on first use; if `origin` is removed or unregistered
 * meanwhile (its owner unmounted or re-rendered), or the user interacts
 * elsewhere before it finishes loading, nothing opens. Resolves to a
 * function that closes this viewer (a no-op once it has closed or never
 * opened). */
export async function openMediaViewerGallery(
  origin: Element,
  options: OpenMediaViewerOptions = {},
): Promise<() => void> {
  clearPendingState();
  const generation = ++openGeneration;
  pendingOrigin = origin;

  const doc = origin.ownerDocument;
  const trigger = options.trigger ?? (origin instanceof HTMLElement ? origin : null);
  if (trigger) {
    trigger.setAttribute(LOADING_ATTRIBUTE, "true");
    trigger.setAttribute("aria-busy", "true");
  }

  const onPointerDown = (event: Event) => {
    if (eventTargetsElement(event, trigger ?? origin)) return;
    cancelPendingOpen();
  };
  const onFocusIn = (event: Event) => {
    if (eventTargetsElement(event, trigger ?? origin)) return;
    cancelPendingOpen();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      cancelPendingOpen();
      return;
    }
    if (isModifierKey(event.key)) return;
    if (
      (event.key === "Enter" || event.key === " ") &&
      eventTargetsElement(event, trigger ?? origin)
    ) {
      return;
    }
    cancelPendingOpen();
  };

  doc.addEventListener("pointerdown", onPointerDown, true);
  doc.addEventListener("focusin", onFocusIn, true);
  doc.addEventListener("keydown", onKeyDown, true);
  cleanupPending = () => {
    doc.removeEventListener("pointerdown", onPointerDown, true);
    doc.removeEventListener("focusin", onFocusIn, true);
    doc.removeEventListener("keydown", onKeyDown, true);
    if (trigger) {
      trigger.removeAttribute(LOADING_ATTRIBUTE);
      trigger.removeAttribute("aria-busy");
    }
  };

  let mount: typeof import("svelte").mount;
  let unmount: typeof import("svelte").unmount;
  let MediaViewer: typeof import("../components/MediaViewer.svelte").default;
  try {
    const [svelteModule, viewerModule] = await Promise.all([
      import("svelte"),
      import("../components/MediaViewer.svelte"),
    ]);
    mount = svelteModule.mount;
    unmount = svelteModule.unmount;
    MediaViewer = viewerModule.default;
  } catch (error: unknown) {
    if (generation !== openGeneration) return () => {};
    clearPendingState();
    if (!origin.isConnected || !registeredItems.has(origin)) return () => {};
    activeViewer?.close();
    options.onError?.(error);
    return openLoadErrorFallback(origin, options);
  }

  // A later open (or a close, or user activity elsewhere) raced this
  // one's dynamic import, or the origin's owner went away while it loaded.
  if (generation !== openGeneration) return () => {};
  clearPendingState();
  if (!origin.isConnected || !registeredItems.has(origin)) return () => {};
  activeViewer?.close();

  // Collected after the load so the set and each item reflect the page now.
  const elements = collectMediaViewerGallery(origin);
  const items = elements.map((element) => registeredItems.get(element)!());
  const {
    onClose,
    trigger: _trigger,
    onError: _onError,
    viewerLoadErrorLabel: _viewerLoadErrorLabel,
    openOriginalLabel: _openOriginalLabel,
    ...viewerProps
  } = options;
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    if (activeViewer?.close === close) activeViewer = null;
    void unmount(instance);
    onClose?.();
  };
  const instance = mount(MediaViewer, {
    target: doc.body,
    props: { ...viewerProps, items, index: elements.indexOf(origin), onclose: close },
  });
  activeViewer = { close, elements };
  return close;
}

/** Close the open gallery viewer and cancel a pending open. With
 * `showing`, only those that involve one of the elements (e.g. diagrams
 * about to be re-rendered): an open viewer whose items include one, or a
 * pending open from one. */
export function closeMediaViewerGallery(showing?: Iterable<Element>): void {
  if (!showing) {
    cancelPendingOpen();
    activeViewer?.close();
    return;
  }
  const elements = Array.from(showing);
  if (pendingOrigin && elements.includes(pendingOrigin)) cancelPendingOpen();
  const shown = activeViewer?.elements;
  if (shown && elements.some((element) => shown.includes(element))) activeViewer?.close();
}

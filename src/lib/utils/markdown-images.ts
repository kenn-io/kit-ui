/**
 * Expand controls for images in rendered markdown, consolidated from
 * Forge's frontend. `initMarkdownImageViewer` watches a root for images
 * matching `selector`, wraps each in a hover expand button, and registers
 * it with the page gallery: expanding one opens the shared MediaViewer,
 * which pages through the page's other images and diagrams.
 *
 * The wrapper and button are imperative DOM, so their styles are global:
 * import `@kenn-io/kit-ui/markdown-images.css` alongside theme.css.
 */

import { loadControlIcons, setControlIcon } from "./control-icons.js";
import {
  openMediaViewerGallery,
  registerMediaViewerItem,
  unregisterMediaViewerItem,
  type MediaViewerLabels,
} from "./media-gallery.js";

export interface MarkdownImageViewerOptions {
  /** Images to enhance under the root. Defaults to images inside kit-ui's
   * `Markdown` component. */
  selector?: string;
  /** Suspend app-level keyboard handling while the expanded view is open
   * (see MediaViewer's `onViewerOpen`). */
  onViewerOpen?: () => () => void;
  expandLabel?: string;
  /** Strings for the expanded view (see MediaViewer's label props). */
  viewerLabels?: MediaViewerLabels;
}

export interface MarkdownImageViewerController {
  /** Enhance matching images now instead of on the next DOM mutation. */
  refresh: () => void;
  /** Stop watching, restore wrapped images, and close a viewer this
   * controller opened. */
  disconnect: () => void;
}

interface ManagedImage {
  image: HTMLImageElement;
  wrapper: HTMLSpanElement | null;
  target: HTMLElement | null;
  button: HTMLButtonElement | null;
  onLoad: () => void;
  resizeObserver: ResizeObserver | null;
}

const DEFAULT_SELECTOR = ".kit-markdown img";
const WRAPPER_CLASS = "kit-markdown-image";
const TOUCH_MEDIA = "(hover: none), (pointer: coarse)";
const DESKTOP_MIN_EXPAND_SIZE = 28;
const TOUCH_MIN_EXPAND_SIZE = 44;

export function initMarkdownImageViewer(
  root?: HTMLElement | Document,
  options: MarkdownImageViewerOptions = {},
): MarkdownImageViewerController {
  // SSR-safe no-op, same contract as initMarkdownMermaidRendering.
  if (typeof document === "undefined") {
    return { refresh: () => {}, disconnect: () => {} };
  }
  const observedRoot = root ?? document;
  const selector = options.selector ?? DEFAULT_SELECTOR;
  const expandLabel = options.expandLabel ?? "Open image in expanded view";
  const managed = new Map<HTMLImageElement, ManagedImage>();
  let disconnected = false;
  let scheduled = false;
  let closeOwnedViewer: (() => void) | null = null;

  const touchQuery =
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia(TOUCH_MEDIA)
      : null;
  const minExpandSize = () =>
    touchQuery?.matches ? TOUCH_MIN_EXPAND_SIZE : DESKTOP_MIN_EXPAND_SIZE;

  const open = async (wrapper: HTMLElement, button: HTMLButtonElement) => {
    const close: () => void = await openMediaViewerGallery(wrapper, {
      ...options.viewerLabels,
      trigger: button,
      onViewerOpen: options.onViewerOpen,
      onClose: () => {
        if (closeOwnedViewer === close) closeOwnedViewer = null;
      },
    });
    // Disconnected while the viewer loaded: it must not outlive us.
    if (disconnected) close();
    else closeOwnedViewer = close;
  };

  const unwrap = (entry: ManagedImage) => {
    const { wrapper, target, button } = entry;
    if (!wrapper) return;
    unregisterMediaViewerItem(wrapper);
    button?.remove();
    if (target && target.parentNode === wrapper && wrapper.parentNode) {
      wrapper.replaceWith(target);
    }
    entry.wrapper = null;
    entry.target = null;
    entry.button = null;
  };

  const sync = (entry: ManagedImage) => {
    if (disconnected) return;
    const { image } = entry;
    if (!image.isConnected || !image.getAttribute("src")) {
      unwrap(entry);
      return;
    }

    const size = measureImageSize(image);
    const minSize = minExpandSize();
    if (size && (size.width < minSize || size.height < minSize)) {
      unwrap(entry);
      return;
    }

    if (entry.wrapper) {
      syncWrapperAlignment(entry.wrapper, image);
      return;
    }

    if (image.closest(`.${WRAPPER_CLASS}`)) return;
    const target = expandableTarget(image);
    if (!target?.parentNode) return;

    const alignment = detectAlignment(target, image);
    const wrapper = document.createElement("span");
    wrapper.className = WRAPPER_CLASS;
    applyAlignmentClass(wrapper, alignment);
    target.before(wrapper);

    const alt = image.getAttribute("alt") ?? "";
    const label = alt.trim() ? `${expandLabel}: ${alt}` : expandLabel;
    const button = document.createElement("button");
    button.type = "button";
    button.className = `${WRAPPER_CLASS}__expand`;
    button.setAttribute("aria-label", label);
    button.title = label;
    setControlIcon(button, "expand");
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      void open(wrapper, button);
    });

    wrapper.append(target, button);
    registerMediaViewerItem(wrapper, () => ({
      kind: "image",
      src: image.currentSrc || image.src,
      alt: image.getAttribute("alt") ?? "",
    }));

    entry.wrapper = wrapper;
    entry.target = target;
    entry.button = button;
  };

  const track = (image: HTMLImageElement) => {
    if (!image.getAttribute("src")) return;
    const existing = managed.get(image);
    if (existing) {
      sync(existing);
      return;
    }
    if (image.closest(`.${WRAPPER_CLASS}`)) return;

    const entry: ManagedImage = {
      image,
      wrapper: null,
      target: null,
      button: null,
      onLoad: () => sync(entry),
      resizeObserver: null,
    };
    managed.set(image, entry);
    image.addEventListener("load", entry.onLoad);
    if (typeof ResizeObserver !== "undefined") {
      entry.resizeObserver = new ResizeObserver(() => sync(entry));
      entry.resizeObserver.observe(image);
    }
    sync(entry);
  };

  const release = (entry: ManagedImage) => {
    entry.image.removeEventListener("load", entry.onLoad);
    entry.resizeObserver?.disconnect();
    unwrap(entry);
    managed.delete(entry.image);
  };

  const enhance = () => {
    if (disconnected) return;
    const currentImages = new Set(observedRoot.querySelectorAll<HTMLImageElement>(selector));
    for (const entry of Array.from(managed.values())) {
      if (!currentImages.has(entry.image)) {
        release(entry);
      }
    }
    for (const image of currentImages) {
      track(image);
    }
  };

  const schedule = () => {
    if (disconnected || scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      if (!disconnected) enhance();
    });
  };

  const onMediaChange = () => {
    if (disconnected) return;
    for (const entry of managed.values()) sync(entry);
  };
  touchQuery?.addEventListener("change", onMediaChange);

  const observer = typeof MutationObserver === "undefined" ? null : new MutationObserver(schedule);
  observer?.observe(
    observedRoot instanceof Document ? observedRoot.documentElement : observedRoot,
    { childList: true, subtree: true },
  );
  // Buttons built before the icon chunk lands show text glyphs; re-icon
  // them once it does.
  void loadControlIcons().then(() => {
    if (disconnected) return;
    for (const entry of managed.values()) {
      if (entry.button) setControlIcon(entry.button, "expand");
    }
  });
  enhance();

  return {
    refresh: enhance,
    disconnect() {
      if (disconnected) return;
      disconnected = true;
      observer?.disconnect();
      touchQuery?.removeEventListener("change", onMediaChange);
      for (const entry of Array.from(managed.values())) {
        release(entry);
      }
      const close = closeOwnedViewer;
      closeOwnedViewer = null;
      close?.();
    },
  };
}

function measureImageSize(image: HTMLImageElement): { width: number; height: number } | null {
  const rect = image.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0) {
    return { width: rect.width, height: rect.height };
  }
  if (image.complete && image.naturalWidth > 0 && image.naturalHeight > 0) {
    return { width: image.naturalWidth, height: image.naturalHeight };
  }
  const attrWidth = Number.parseFloat(image.getAttribute("width") ?? "");
  const attrHeight = Number.parseFloat(image.getAttribute("height") ?? "");
  if (attrWidth > 0 && attrHeight > 0) {
    return { width: attrWidth, height: attrHeight };
  }
  return null;
}

type FloatAlignment = "left" | "right" | null;

function detectAlignment(target: HTMLElement, image: HTMLImageElement): FloatAlignment {
  const alignAttr = image.getAttribute("align")?.trim().toLowerCase();
  if (alignAttr === "left" || alignAttr === "right") return alignAttr;
  if (typeof getComputedStyle === "function") {
    for (const el of target === image ? [image] : [target, image]) {
      const floatValue = getComputedStyle(el).float;
      if (floatValue === "left" || floatValue === "right") return floatValue;
    }
  }
  return null;
}

function applyAlignmentClass(wrapper: HTMLElement, alignment: FloatAlignment): void {
  wrapper.classList.toggle(`${WRAPPER_CLASS}--align-left`, alignment === "left");
  wrapper.classList.toggle(`${WRAPPER_CLASS}--align-right`, alignment === "right");
}

function syncWrapperAlignment(wrapper: HTMLElement, image: HTMLImageElement): void {
  const alignAttr = image.getAttribute("align")?.trim().toLowerCase();
  if (alignAttr === "left" || alignAttr === "right") {
    applyAlignmentClass(wrapper, alignAttr);
  }
}

/** The image (or its `<picture>`), or its link when the link wraps only
 * that image (the button then sits beside the link instead of inside it).
 * Images inside links with other content are left alone. */
function expandableTarget(image: HTMLImageElement): HTMLElement | null {
  const media: HTMLElement =
    image.parentElement instanceof HTMLPictureElement ? image.parentElement : image;
  const parent = media.parentElement;
  if (
    parent instanceof HTMLAnchorElement &&
    parent.querySelectorAll("img").length === 1 &&
    parent.textContent?.trim() === ""
  ) {
    return parent;
  }
  if (media.closest("a")) return null;
  return media;
}

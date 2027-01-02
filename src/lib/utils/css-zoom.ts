/**
 * Effective CSS zoom factor of an element. Engines without
 * `Element.currentCSSZoom` (such as WebKit's Linux ports) fall back to 1.
 */
export function cssZoom(el: Element | null | undefined): number {
  const zoom = el?.currentCSSZoom;
  return typeof zoom === "number" && Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
}

/**
 * Element's bounding rect expressed in the unzoomed CSS pixel coordinates of
 * `reference` (defaulting to `el`).
 */
export function unzoomedRect(el: Element, reference: Element = el): DOMRect {
  const zoom = cssZoom(reference);
  const rect = el.getBoundingClientRect();
  if (zoom === 1) return rect;
  return new DOMRect(rect.x / zoom, rect.y / zoom, rect.width / zoom, rect.height / zoom);
}

/** Viewport dimensions expressed in `el`'s unzoomed CSS pixel coordinates. */
export function unzoomedViewport(el: Element | null | undefined): {
  width: number;
  height: number;
} {
  const zoom = cssZoom(el);
  return {
    width: window.innerWidth / zoom,
    height: window.innerHeight / zoom,
  };
}

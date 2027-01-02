/**
 * Effective CSS zoom factor of an element. Engines without
 * `Element.currentCSSZoom` (such as WebKit's Linux ports) fall back to 1.
 */
export declare function cssZoom(el: Element | null | undefined): number;
/**
 * Element's bounding rect expressed in the unzoomed CSS pixel coordinates of
 * `reference` (defaulting to `el`).
 */
export declare function unzoomedRect(el: Element, reference?: Element): DOMRect;
/** Viewport dimensions expressed in `el`'s unzoomed CSS pixel coordinates. */
export declare function unzoomedViewport(el: Element | null | undefined): {
    width: number;
    height: number;
};

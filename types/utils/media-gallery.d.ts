import type { ImageDiffLabels, ImageDiffMode, ImageDiffSide } from "../components/image-diff.js";
export type MediaViewerItem = {
    kind: "image";
    src: string;
    alt: string;
} | MediaViewerImageDiffItem | {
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
} | MediaViewerVideoItem;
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
    sources?: {
        src: string;
        type?: string;
    }[];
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
/** Mark `element` as an expandable gallery entry. `item` is called at
 * open time, so it can describe the element's current content. */
export declare function registerMediaViewerItem(element: Element, item: () => MediaViewerItem): void;
export declare function unregisterMediaViewerItem(element: Element): void;
/** The eligible registered elements, in document order, for a viewer
 * opened from `origin`. `origin` itself is always included. */
export declare function collectMediaViewerGallery(origin: Element): Element[];
/** Open MediaViewer on `origin`, paging through the page's other
 * eligible items. Replaces any viewer that is already open. The viewer
 * component loads on first use; if `origin` is removed or unregistered
 * meanwhile (its owner unmounted or re-rendered), or the user interacts
 * elsewhere before it finishes loading, nothing opens. Resolves to a
 * function that closes this viewer (a no-op once it has closed or never
 * opened). */
export declare function openMediaViewerGallery(origin: Element, options?: OpenMediaViewerOptions): Promise<() => void>;
/** Close the open gallery viewer and cancel a pending open. With
 * `showing`, only those that involve one of the elements (e.g. diagrams
 * about to be re-rendered): an open viewer whose items include one, or a
 * pending open from one. */
export declare function closeMediaViewerGallery(showing?: Iterable<Element>): void;

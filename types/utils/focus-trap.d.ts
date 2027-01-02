export declare const TABBABLE_SELECTOR: string;
/** An invisible, focusable element at one edge of the surface. */
export declare function focusGuard(onFocus: (event: FocusEvent) => void): HTMLSpanElement;
export declare const SCROLL_KEYS: Set<string>;
/** First (or last) visible, enabled tab stop inside `surface`. */
export declare function firstTabStop(surface: HTMLElement): HTMLElement | null;
/**
 * Restore focus when a non-modal closable surface (FindBar, BottomDock)
 * unmounts. Captures the control that opened the surface on mount and returns
 * focus to it (or the nearest remaining tab stop) on teardown, unless the app
 * already moved focus somewhere else. Does not trap focus or lock body scroll.
 */
export declare function restoreFocusOnClose(surface: HTMLElement): () => void;
/**
 * Keep Tab / Shift+Tab cycling inside an overlaying surface (such as
 * CollapsibleSidebar in overlay mode) without locking body scroll or stealing
 * focus from controls outside the surface. Guards at both edges wrap focus
 * back into the surface when leaving from inside, and enter at the expected
 * end when tabbing in from outside.
 */
export declare function containOverlayFocus(surface: HTMLElement): () => void;
export declare function trapFocus(surface: HTMLElement): () => void;

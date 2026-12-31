export declare const TABBABLE_SELECTOR: string;
/** An invisible, focusable element at one edge of the surface. */
export declare function focusGuard(onFocus: (event: FocusEvent) => void): HTMLSpanElement;
export declare const SCROLL_KEYS: Set<string>;
export declare function trapFocus(surface: HTMLElement): () => void;

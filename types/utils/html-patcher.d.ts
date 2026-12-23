/** Show successive versions of trusted HTML in `root`, keeping the leading
 * top-level nodes that did not change. When a document grows at its end, only
 * the end is parsed, styled, and laid out again, and what an app attached to
 * the earlier blocks (diagrams, image buttons, a text selection) stays.
 *
 * Kept nodes may be wrapped by the app, and nodes it adds inside them are
 * left alone. */
export declare function htmlPatcher(root: HTMLElement): (html: string) => void;

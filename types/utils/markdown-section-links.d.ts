import type { Attachment } from "svelte/attachments";
/** One rendered document, which may span several elements. */
export interface SectionDocument {
    /** In reading order. */
    parts: Iterable<Element>;
    /** A diff's tag for the version this document isn't. */
    omit?: "del" | "ins";
}
/** Scroll to a `#section` link's target instead of changing the page address,
 * which a hash router would take for a route. A link with no target in its
 * document is left to the browser and the app. */
export declare function sectionLinks(documentOf: (link: Element, root: HTMLElement) => SectionDocument | null): Attachment<HTMLElement>;

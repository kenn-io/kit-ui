/**
 * DOM-level HTML diff over already-rendered Markdown blocks.
 *
 * Extracted from Forge's `utils/markdown-diff.ts` with kit-ui sanitization
 * guarantees (`DOMPurify` with `<style>` forbidden, `kenn://` link support,
 * `rel="noopener noreferrer"` hardening on `target`-bearing links, and
 * `data-*`-only attribute allowlisting) plus pre-sanitization rewrite hooks
 * for app-specific link/image rewriting (e.g. documentation previews).
 */
export type MarkdownDiffSide = "unified" | "before" | "after";
export interface MarkdownSplitDiffResult {
    beforeHtml: string;
    afterHtml: string;
}
export interface MarkdownDiffOptions {
    /** Extra `data-*` attributes sanitization should keep on rendered diff nodes.
     * Non-`data-*` entries are ignored with a warning, matching `createMarkdownRenderer`. */
    allowedAttributes?: readonly string[] | undefined;
    /** Rewrite `<a href>` values before final sanitization (e.g. relative docs
     * link rewriting). Return a new href string, or `null`/`undefined` to keep
     * the existing value. */
    rewriteLinkHref?: ((href: string, side: MarkdownDiffSide) => string | null | undefined) | undefined;
    /** Rewrite `<img src>` values before final sanitization (e.g. repository or
     * release-docs image proxying). Return a new src string, or `null`/`undefined`
     * to keep the existing value. */
    rewriteImageSrc?: ((src: string, side: MarkdownDiffSide) => string | null | undefined) | undefined;
    /** Optional DOM post-processor run on each diffed fragment before final
     * sanitization. Runs after `rewriteLinkHref` and `rewriteImageSrc`; DOMPurify
     * always sanitizes the result afterward. */
    transformFragment?: ((root: HTMLElement, side: MarkdownDiffSide) => void) | undefined;
}
/** Run optional link/image/fragment transforms and DOMPurify sanitization on
 * an already-rendered HTML block for a specific side (`"unified"`, `"before"`,
 * or `"after"`). */
export declare function finalizeMarkdownDiffHtml(html: string, side: MarkdownDiffSide, options?: MarkdownDiffOptions): string;
/** One of the three views of a diff, computed on its own. */
export declare function renderMarkdownDiffSide(beforeHtml: string, afterHtml: string, side: MarkdownDiffSide, options?: MarkdownDiffOptions): string;
/** Diff two rendered HTML fragments into one unified sanitized HTML string with
 * `<del>` / `<ins>` annotations and structural change markers. */
export declare function renderMarkdownDiff(beforeHtml: string, afterHtml: string, options?: MarkdownDiffOptions): string;
/** Diff two rendered HTML fragments into aligned `beforeHtml` and `afterHtml`
 * projections for split side-by-side display, inserting hidden placeholders to
 * keep added/removed blocks aligned. */
export declare function renderMarkdownSplitDiff(beforeHtml: string, afterHtml: string, options?: MarkdownDiffOptions): MarkdownSplitDiffResult;

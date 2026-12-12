/**
 * Small DOM helpers for inspecting `@pierre/diffs` shadow-DOM `<pre>` columns.
 * Extracted from Forge's `components/diff/pierre-dom.ts`.
 */
export type RenderedCodeSide = "deletions" | "additions";
export declare function renderedCodeColumns(pre: Element): Element[];
export declare function renderedCodeSide(code: Element): RenderedCodeSide | undefined;

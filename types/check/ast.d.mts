/** Build 0-based start offsets of every line in `source`. */
export function buildLineOffsets(source: any): number[];
/** Map a 0-based character offset to a 1-based line number in O(log N). */
export function offsetToLine(lineOffsets: any, offset: any): number;
/**
 * @typedef {{ message: string, line: number }} ParseErrorInfo
 * @typedef {{
 *   source: string,
 *   filename: string,
 *   ext: string,
 *   lines: string[],
 *   lineOffsets: number[],
 *   lineOf: (offset: number) => number,
 *   svelteAst: Record<string, unknown> | null,
 *   cssAst: Record<string, unknown> | null,
 *   svelteParseError: ParseErrorInfo | null,
 *   cssParseError: ParseErrorInfo | null,
 * }} ParsedFile
 */
/**
 * Parse a Svelte, CSS, or JS/TS file once and return reusable AST + line helpers.
 * @param {string} source
 * @param {string} filename
 * @returns {ParsedFile}
 */
export function parseFile(source: string, filename: string): ParsedFile;
/**
 * @typedef {{ type: string, name?: string, start?: number, end?: number, attributes?: unknown[], fragment?: { nodes?: unknown[] }, [key: string]: unknown }} TemplateNode
 * @typedef {{ declaration: unknown, property: string, value: string, selectorText: string, ownSelectorText: string, isGlobal: boolean, atRules: Array<{ name: string, prelude: string }>, start: number, end: number, line: number }} CssDeclarationInfo
 * @typedef {{ rule: unknown, selectorText: string, ownSelectorText: string, selectors: Array<{ node: unknown, text: string, start: number }>, isGlobal: boolean, atRules: Array<{ name: string, prelude: string }>, start: number, line: number }} CssRuleInfo
 * @typedef {{ atrule: unknown, name: string, prelude: string, atRules: Array<{ name: string, prelude: string }>, line: number }} CssAtruleInfo
 */
/**
 * Depth-first walk over a Svelte 5 modern template AST, passing `(node, ancestors)`.
 * Skips script/css/options branches so visitors only see template nodes.
 * @param {unknown} root
 * @param {(node: TemplateNode, ancestors: TemplateNode[]) => boolean | void} visitor
 */
export function walkTemplate(root: unknown, visitor: (node: TemplateNode, ancestors: TemplateNode[]) => boolean | void): void;
/** Return the attribute node named `name` on a Svelte element or component, or null. */
export function getAttrNode(node: any, name: any): any;
/** Return true if a Svelte element or component carries an attribute named `name`. */
export function hasAttr(node: any, name: any): boolean;
/** Return true if a Svelte element or component carries a directive (e.g. `BindDirective` `this`). */
export function hasDirective(node: any, type: any, name: any): boolean;
/** Return true if a Svelte element carries any `{@attach ...}` attachment tag. */
export function hasAttachment(node: any): boolean;
/**
 * Extract a purely static string value from an attribute node, or `null` if the
 * attribute is missing, boolean shorthand, or contains dynamic expressions.
 * @param {TemplateNode} node
 * @param {string} name
 * @returns {string | null}
 */
export function getStaticAttrValue(node: TemplateNode, name: string): string | null;
/**
 * Extract static class names from a `class` attribute (best-effort: reads all
 * static Text chunks even when mixed with dynamic expressions, plus `class:foo`).
 * @param {TemplateNode} node
 * @returns {Set<string>}
 */
export function getStaticClassNames(node: TemplateNode): Set<string>;
/**
 * Extract purely static visible text inside a node's fragment, or `null` if it
 * contains dynamic expressions or non-text elements.
 * @param {TemplateNode} node
 * @returns {string | null}
 */
export function getStaticInnerText(node: TemplateNode): string | null;
/**
 * Walk every CSS Rule and Declaration in a Svelte/CSS `StyleSheet` AST.
 * @param {ParsedFile} parsedFile
 * @param {{ onRule?: (info: CssRuleInfo) => void, onDeclaration?: (info: CssDeclarationInfo) => void, onAtrule?: (info: CssAtruleInfo) => void }} handlers
 */
export function walkCss(parsedFile: ParsedFile, handlers: {
    onRule?: (info: CssRuleInfo) => void;
    onDeclaration?: (info: CssDeclarationInfo) => void;
    onAtrule?: (info: CssAtruleInfo) => void;
}): void;
export type ParseErrorInfo = {
    message: string;
    line: number;
};
export type ParsedFile = {
    source: string;
    filename: string;
    ext: string;
    lines: string[];
    lineOffsets: number[];
    lineOf: (offset: number) => number;
    svelteAst: Record<string, unknown> | null;
    cssAst: Record<string, unknown> | null;
    svelteParseError: ParseErrorInfo | null;
    cssParseError: ParseErrorInfo | null;
};
export type TemplateNode = {
    type: string;
    name?: string;
    start?: number;
    end?: number;
    attributes?: unknown[];
    fragment?: {
        nodes?: unknown[];
    };
    [key: string]: unknown;
};
export type CssDeclarationInfo = {
    declaration: unknown;
    property: string;
    value: string;
    selectorText: string;
    ownSelectorText: string;
    isGlobal: boolean;
    atRules: Array<{
        name: string;
        prelude: string;
    }>;
    start: number;
    end: number;
    line: number;
};
export type CssRuleInfo = {
    rule: unknown;
    selectorText: string;
    ownSelectorText: string;
    selectors: Array<{
        node: unknown;
        text: string;
        start: number;
    }>;
    isGlobal: boolean;
    atRules: Array<{
        name: string;
        prelude: string;
    }>;
    start: number;
    line: number;
};
export type CssAtruleInfo = {
    atrule: unknown;
    name: string;
    prelude: string;
    atRules: Array<{
        name: string;
        prelude: string;
    }>;
    line: number;
};

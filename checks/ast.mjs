/**
 * Compiler-backed parse-once frontend for kit-ui-check.
 *
 * Parses .svelte files once with `svelte/compiler`'s modern AST (which also
 * parses embedded `<style>` blocks with exact source offsets) and standalone
 * `.css` files with `parseCss`. Never throws on malformed input: syntax errors
 * are recorded on the returned ParsedFile so rules can report or fall back
 * cleanly.
 */

import { extname } from "node:path";
import { parse, parseCss } from "svelte/compiler";

/** Build 0-based start offsets of every line in `source`. */
export function buildLineOffsets(source) {
  const offsets = [0];
  for (let i = 0; i < source.length; i += 1) {
    if (source.charCodeAt(i) === 10) offsets.push(i + 1);
  }
  return offsets;
}

/** Map a 0-based character offset to a 1-based line number in O(log N). */
export function offsetToLine(lineOffsets, offset) {
  const target = Math.max(0, offset);
  let lo = 0;
  let hi = lineOffsets.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (lineOffsets[mid] <= target) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}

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
export function parseFile(source, filename) {
  const lines = source.split("\n");
  const lineOffsets = buildLineOffsets(source);
  const ext = extname(filename).toLowerCase();
  const lineOf = (offset) => offsetToLine(lineOffsets, offset);

  /** @type {Record<string, unknown> | null} */
  let svelteAst = null;
  /** @type {Record<string, unknown> | null} */
  let cssAst = null;
  /** @type {ParseErrorInfo | null} */
  let svelteParseError = null;
  /** @type {ParseErrorInfo | null} */
  let cssParseError = null;

  if (ext === ".svelte") {
    try {
      const ast = /** @type {Record<string, unknown>} */ (
        /** @type {unknown} */ (parse(source, { modern: true }))
      );
      svelteAst = ast;
      cssAst = /** @type {Record<string, unknown> | null} */ (ast.css ?? null);
    } catch (error) {
      const err = /** @type {{ message?: string; start?: { line?: number } }} */ (error);
      svelteParseError = {
        message: err?.message ?? String(error),
        line: err?.start?.line ?? 1,
      };
    }
  } else if (ext === ".css") {
    try {
      cssAst = /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (parseCss(source)));
    } catch (error) {
      const err = /** @type {{ message?: string; start?: { line?: number } }} */ (error);
      cssParseError = {
        message: err?.message ?? String(error),
        line: err?.start?.line ?? 1,
      };
    }
  }

  return {
    source,
    filename,
    ext,
    lines,
    lineOffsets,
    lineOf,
    svelteAst,
    cssAst,
    svelteParseError,
    cssParseError,
  };
}

const TEMPLATE_CHILD_KEYS = [
  "fragment",
  "nodes",
  "body",
  "consequent",
  "alternate",
  "pending",
  "then",
  "catch",
  "fallback",
];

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
export function walkTemplate(root, visitor) {
  if (!root || typeof root !== "object") return;
  const startNode = root.type === "Root" ? root.fragment : root;
  if (!startNode) return;

  const ancestors = [];

  function visit(node) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    if (typeof node.type === "string") {
      const result = visitor(node, ancestors);
      if (result === false) return;
      ancestors.push(node);
    }
    for (const key of TEMPLATE_CHILD_KEYS) {
      const child = node[key];
      if (child) visit(child);
    }
    if (typeof node.type === "string") {
      ancestors.pop();
    }
  }

  visit(startNode);
}

/** Return the attribute node named `name` on a Svelte element or component, or null. */
export function getAttrNode(node, name) {
  for (const attr of node?.attributes ?? []) {
    if (attr?.type === "Attribute" && attr.name === name) return attr;
  }
  return null;
}

/** Return true if a Svelte element or component carries an attribute named `name`. */
export function hasAttr(node, name) {
  return getAttrNode(node, name) !== null;
}

/** Return true if a Svelte element or component carries a directive (e.g. `BindDirective` `this`). */
export function hasDirective(node, type, name) {
  for (const attr of node?.attributes ?? []) {
    if (attr?.type === type && (name === undefined || attr.name === name)) return true;
  }
  return false;
}

/** Return true if a Svelte element carries any `{@attach ...}` attachment tag. */
export function hasAttachment(node) {
  for (const attr of node?.attributes ?? []) {
    if (attr?.type === "AttachTag") return true;
  }
  return false;
}

/**
 * Extract a purely static string value from an attribute node, or `null` if the
 * attribute is missing, boolean shorthand, or contains dynamic expressions.
 * @param {TemplateNode} node
 * @param {string} name
 * @returns {string | null}
 */
export function getStaticAttrValue(node, name) {
  const attr = getAttrNode(node, name);
  if (!attr) return null;
  if (attr.value === true) return null;
  if (typeof attr.value === "string") return attr.value;
  if (Array.isArray(attr.value)) {
    let text = "";
    for (const part of attr.value) {
      if (part?.type === "Text") text += part.data ?? "";
      else return null;
    }
    return text;
  }
  if (attr.value?.type === "Text") return attr.value.data ?? "";
  if (
    attr.value?.type === "ExpressionTag" &&
    attr.value.expression?.type === "Literal" &&
    typeof attr.value.expression.value === "string"
  ) {
    return attr.value.expression.value;
  }
  return null;
}

/**
 * Extract static class names from a `class` attribute (best-effort: reads all
 * static Text chunks even when mixed with dynamic expressions, plus `class:foo`).
 * @param {TemplateNode} node
 * @returns {Set<string>}
 */
export function getStaticClassNames(node) {
  /** @type {Set<string>} */
  const names = new Set();
  for (const attr of node?.attributes ?? []) {
    if (attr?.type === "ClassDirective" && attr.name) {
      names.add(attr.name);
      continue;
    }
    if (attr?.type === "Attribute" && attr.name === "class") {
      if (Array.isArray(attr.value)) {
        for (const part of attr.value) {
          if (part?.type === "Text" && part.data) {
            for (const token of part.data.split(/\s+/)) {
              if (token) names.add(token);
            }
          }
        }
      } else if (attr.value?.type === "Text" && attr.value.data) {
        for (const token of attr.value.data.split(/\s+/)) {
          if (token) names.add(token);
        }
      }
    }
  }
  return names;
}

/**
 * Extract purely static visible text inside a node's fragment, or `null` if it
 * contains dynamic expressions or non-text elements.
 * @param {TemplateNode} node
 * @returns {string | null}
 */
export function getStaticInnerText(node) {
  const nodes = node?.fragment?.nodes;
  if (!Array.isArray(nodes) || nodes.length === 0) return null;
  let out = "";
  for (const child of nodes) {
    if (child?.type === "Text") {
      out += child.data ?? "";
    } else if (
      child?.type === "ExpressionTag" &&
      child.expression?.type === "Literal" &&
      typeof child.expression.value === "string"
    ) {
      out += child.expression.value;
    } else if (child?.type === "Comment") {
      continue;
    } else {
      return null;
    }
  }
  return out;
}

/** Check whether a CSS ComplexSelector AST node contains a `:global(...)` pseudo-class. */
function selectorHasGlobal(selectorNode, selectorText) {
  if (selectorText.includes(":global")) return true;
  for (const rel of selectorNode?.children ?? []) {
    for (const simple of rel?.selectors ?? []) {
      if (simple?.type === "PseudoClassSelector" && simple.name === "global") return true;
    }
  }
  return false;
}

/**
 * Walk every CSS Rule and Declaration in a Svelte/CSS `StyleSheet` AST.
 * @param {ParsedFile} parsedFile
 * @param {{ onRule?: (info: CssRuleInfo) => void, onDeclaration?: (info: CssDeclarationInfo) => void, onAtrule?: (info: CssAtruleInfo) => void }} handlers
 */
export function walkCss(parsedFile, handlers) {
  const cssAst = parsedFile?.cssAst;
  if (!cssAst) return;
  const { source, lineOf } = parsedFile;

  function visitChildren(children, parentSelectors, atRules) {
    if (!Array.isArray(children)) return;
    for (const child of children) {
      if (!child || typeof child !== "object") continue;
      if (child.type === "Atrule") {
        handlers.onAtrule?.({
          atrule: child,
          name: child.name,
          prelude: child.prelude ?? "",
          atRules,
          line: lineOf(child.start),
        });
        if (child.block?.children) {
          visitChildren(child.block.children, parentSelectors, [
            ...atRules,
            { name: child.name, prelude: child.prelude ?? "" },
          ]);
        }
      } else if (child.type === "Rule") {
        const selectors = (child.prelude?.children ?? []).map((sel) => ({
          node: sel,
          text: source.slice(sel.start, sel.end).trim(),
          start: sel.start,
        }));
        const selectorText =
          selectors.length > 0
            ? selectors.map((s) => s.text).join(", ")
            : source.slice(child.prelude.start, child.prelude.end).trim();
        const combinedSelector =
          parentSelectors.length > 0
            ? `${parentSelectors.join(" ")} ${selectorText}`
            : selectorText;
        const isGlobal =
          selectors.some((s) => selectorHasGlobal(s.node, s.text)) ||
          combinedSelector.includes(":global");

        handlers.onRule?.({
          rule: child,
          selectorText: combinedSelector,
          ownSelectorText: selectorText,
          selectors,
          isGlobal,
          atRules,
          start: child.start,
          line: lineOf(child.start),
        });

        const nextParent = [...parentSelectors, selectorText];
        for (const item of child.block?.children ?? []) {
          if (item?.type === "Declaration") {
            handlers.onDeclaration?.({
              declaration: item,
              property: item.property,
              value: item.value,
              selectorText: combinedSelector,
              ownSelectorText: selectorText,
              isGlobal,
              atRules,
              start: item.start,
              end: item.end,
              line: lineOf(item.start),
            });
          } else if (item?.type === "Rule" || item?.type === "Atrule") {
            visitChildren([item], nextParent, atRules);
          }
        }
      }
    }
  }

  visitChildren(cssAst.children, [], []);
}

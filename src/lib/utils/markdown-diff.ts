/**
 * DOM-level HTML diff over already-rendered Markdown blocks.
 *
 * Extracted from Forge's `utils/markdown-diff.ts` with kit-ui sanitization
 * guarantees (`DOMPurify` with `<style>` forbidden, `kenn://` link support,
 * `rel="noopener noreferrer"` hardening on `target`-bearing links, and
 * `data-*`-only attribute allowlisting) plus pre-sanitization rewrite hooks
 * for app-specific link/image rewriting (e.g. documentation previews).
 */

import DOMPurify from "dompurify";
import type { UponSanitizeAttributeHook } from "dompurify";
import { diffSequence, type DiffOp } from "./diff-sequence.js";
import {
  allowedShikiStyle,
  allowKennLinkAttribute,
  filterAllowedDataAttributes,
  hardenMarkdownLinkRel,
} from "./markdown.js";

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
  rewriteLinkHref?:
    | ((href: string, side: MarkdownDiffSide) => string | null | undefined)
    | undefined;
  /** Rewrite `<img src>` values before final sanitization (e.g. repository or
   * release-docs image proxying). Return a new src string, or `null`/`undefined`
   * to keep the existing value. */
  rewriteImageSrc?:
    | ((src: string, side: MarkdownDiffSide) => string | null | undefined)
    | undefined;
  /** Optional DOM post-processor run on each diffed fragment before final
   * sanitization. Runs after `rewriteLinkHref` and `rewriteImageSrc`; DOMPurify
   * always sanitizes the result afterward. */
  transformFragment?: ((root: HTMLElement, side: MarkdownDiffSide) => void) | undefined;
}

type PairedNodeOp = DiffOp<Node> | { kind: "replace"; oldItem: Node; newItem: Node };
type DeleteNodeOp = Extract<DiffOp<Node>, { kind: "delete" }>;
type InsertNodeOp = Extract<DiffOp<Node>, { kind: "insert" }>;
type TextOp = { kind: "equal"; text: string } | { kind: "del" | "ins"; tokens: string[] };

// Past this, a run of nodes or words is shown as replaced as a whole.
const MAX_SEQUENCE_CELLS = 20_000;
/** Tells the diff's own `<del>` / `<ins>` from the author's. */
const MARK_CLASS = "kit-markdown-diff__mark";

function assertBrowserDOM(): void {
  if (typeof document === "undefined") {
    throw new Error(
      "kit-ui markdown diffing is browser-only (DOM diffing and DOMPurify need a DOM); render on the client",
    );
  }
}

function createInertDocument(): Document {
  return document.implementation.createHTMLDocument("");
}

function isElement(node: Node): node is Element {
  return node.nodeType === Node.ELEMENT_NODE;
}

function parseHTMLFragment(doc: Document, html: string): HTMLTemplateElement {
  const template = doc.createElement("template");
  template.innerHTML = html;
  return template;
}

/** Equal for nodes that render the same. */
function nodeKey(node: Node): string {
  return isElement(node) ? node.outerHTML : `text:${node.textContent}`;
}

/** Equal for nodes whose contents can be compared: texts, or elements with
 * the same tag and attributes. */
function shapeKey(node: Node): string {
  if (!isElement(node)) return "text";
  // A task box draws its state from the input beside the mark, so it changes as a whole.
  if (node.classList.contains("kit-checkbox")) return nodeKey(node);
  const attributes = Array.from(node.attributes, (attr) => `${attr.name}=${attr.value}`);
  return JSON.stringify([node.tagName, ...attributes.sort()]);
}

function isFormattingWhitespaceTextNode(node: Node): boolean {
  return node.nodeType === Node.TEXT_NODE && /^[\t\n\f\r ]*$/.test(node.textContent ?? "");
}

function isBlockOrStructuralSibling(node: Node, dir: "previousSibling" | "nextSibling"): boolean {
  for (let cur = node[dir]; cur; cur = cur[dir]) {
    if (!isFormattingWhitespaceTextNode(cur)) {
      return isElement(cur) && (isBlockElement(cur) || isStructuralChildElement(cur));
    }
  }
  return false;
}

function isInterBlockWhitespace(parent: ParentNode, node: Node): boolean {
  if (!isFormattingWhitespaceTextNode(node)) return false;
  if (isElement(parent)) {
    if (parent.matches("pre, code, textarea, script, style") || parent.closest("pre") !== null) {
      return false;
    }
    if (/^(UL|OL|DL|TABLE|THEAD|TBODY|TFOOT|TR)$/.test(parent.tagName)) return true;
    if (!isBlockElement(parent)) return false;
  }
  return (
    isBlockOrStructuralSibling(node, "previousSibling") ||
    isBlockOrStructuralSibling(node, "nextSibling")
  );
}

function diffChildNodes(
  doc: Document,
  oldParent: ParentNode,
  newParent: ParentNode,
  generatedChanges: WeakSet<Element>,
): Node[] {
  const ops = pairCompatibleNodes(
    diffSequence(
      Array.from(oldParent.childNodes),
      Array.from(newParent.childNodes),
      nodeKey,
      MAX_SEQUENCE_CELLS,
    ),
  );
  const output: Node[] = [];
  for (const op of ops) {
    if (op.kind === "equal") {
      output.push(op.oldItem.cloneNode(true));
    } else if (op.kind === "replace") {
      if (
        isInterBlockWhitespace(oldParent, op.oldItem) &&
        isInterBlockWhitespace(newParent, op.newItem)
      ) {
        output.push(op.newItem.cloneNode(true));
        continue;
      }
      output.push(...diffNode(doc, op.oldItem, op.newItem, generatedChanges));
    } else if (op.kind === "delete") {
      if (isInterBlockWhitespace(oldParent, op.oldItem)) continue;
      output.push(wrapChangedNode(doc, "del", op.oldItem, generatedChanges));
    } else {
      if (isInterBlockWhitespace(newParent, op.newItem)) {
        output.push(op.newItem.cloneNode(true));
        continue;
      }
      output.push(wrapChangedNode(doc, "ins", op.newItem, generatedChanges));
    }
  }
  return output;
}

function pairCompatibleNodes(ops: DiffOp<Node>[]): PairedNodeOp[] {
  const paired: PairedNodeOp[] = [];
  for (let i = 0; i < ops.length; i++) {
    const current = ops[i]!;
    if (current.kind !== "delete") {
      paired.push(current);
      continue;
    }

    const deleteRun: DeleteNodeOp[] = [];
    while (ops[i]?.kind === "delete") {
      deleteRun.push(ops[i] as DeleteNodeOp);
      i++;
    }

    const insertRun: InsertNodeOp[] = [];
    while (ops[i]?.kind === "insert") {
      insertRun.push(ops[i] as InsertNodeOp);
      i++;
    }
    i--;

    if (insertRun.length === 0) {
      paired.push(...deleteRun);
      continue;
    }

    paired.push(...pairChangedNodeRun(deleteRun, insertRun));
  }
  return paired;
}

function pairChangedNodeRun(deleteRun: DeleteNodeOp[], insertRun: InsertNodeOp[]): PairedNodeOp[] {
  const aligned = diffSequence<Node>(
    deleteRun.map((op) => op.oldItem),
    insertRun.map((op) => op.newItem),
    shapeKey,
    MAX_SEQUENCE_CELLS,
  );
  return aligned.map((op) => (op.kind === "equal" ? { ...op, kind: "replace" } : op));
}

function diffNode(
  doc: Document,
  oldNode: Node,
  newNode: Node,
  generatedChanges: WeakSet<Element>,
): Node[] {
  if (nodeKey(oldNode) === nodeKey(newNode)) return [oldNode.cloneNode(true)];
  if (oldNode.nodeType === Node.TEXT_NODE && newNode.nodeType === Node.TEXT_NODE) {
    return diffText(doc, oldNode.textContent ?? "", newNode.textContent ?? "", generatedChanges);
  }
  if (isElement(oldNode) && isElement(newNode)) {
    if (shapeKey(oldNode) === shapeKey(newNode)) {
      const clone = oldNode.cloneNode(false) as Element;
      clone.append(...diffChildNodes(doc, oldNode, newNode, generatedChanges));
      markChangedContainer(clone);
      return [clone];
    }
  }
  return [
    wrapChangedNode(doc, "del", oldNode, generatedChanges),
    wrapChangedNode(doc, "ins", newNode, generatedChanges),
  ];
}

function markChangedContainer(element: Element): void {
  if (element.matches("li,tr")) element.classList.add("kit-markdown-diff__changed");
}

function createMark(
  doc: Document,
  tagName: "del" | "ins",
  generatedChanges: WeakSet<Element>,
): HTMLElement {
  const mark = doc.createElement(tagName);
  mark.classList.add(MARK_CLASS);
  generatedChanges.add(mark);
  return mark;
}

function wrapChangedNode(
  doc: Document,
  tagName: "del" | "ins",
  node: Node,
  generatedChanges: WeakSet<Element>,
): Element {
  if (isElement(node) && isStructuralChildElement(node)) {
    return wrapChangedStructuralElement(doc, tagName, node, generatedChanges);
  }

  const wrapper = createMark(doc, tagName, generatedChanges);
  if (isElement(node) && isBlockElement(node)) {
    wrapper.classList.add("kit-markdown-diff__block");
  }
  wrapper.append(node.cloneNode(true));
  return wrapper;
}

function wrapChangedStructuralElement(
  doc: Document,
  tagName: "del" | "ins",
  element: Element,
  generatedChanges: WeakSet<Element>,
): Element {
  const clone = element.cloneNode(false) as Element;
  clone.classList.add("kit-markdown-diff__changed", "kit-markdown-diff__structural");
  clone.setAttribute("data-diff-kind", tagName === "del" ? "delete" : "insert");
  generatedChanges.add(clone);

  if (isTableSectionElement(element)) {
    appendChangedTableSectionChildren(doc, clone, element, tagName, generatedChanges);
  } else if (element.tagName === "TR") {
    appendChangedTableRowChildren(doc, clone, element, tagName, generatedChanges);
  } else {
    clone.append(wrapChangedChildren(doc, tagName, element, generatedChanges));
  }
  return clone;
}

function appendChangedTableSectionChildren(
  doc: Document,
  section: Element,
  source: Element,
  tagName: "del" | "ins",
  generatedChanges: WeakSet<Element>,
): void {
  for (const child of Array.from(source.childNodes)) {
    if (isElement(child) && child.tagName === "TR") {
      section.append(wrapChangedStructuralElement(doc, tagName, child, generatedChanges));
    } else if (!(child.nodeType === Node.TEXT_NODE && /^\s*$/.test(child.textContent ?? ""))) {
      section.append(child.cloneNode(true));
    }
  }
}

function appendChangedTableRowChildren(
  doc: Document,
  row: Element,
  source: Element,
  tagName: "del" | "ins",
  generatedChanges: WeakSet<Element>,
): void {
  for (const child of Array.from(source.childNodes)) {
    if (isElement(child) && /^(TD|TH)$/.test(child.tagName)) {
      const cell = child.cloneNode(false) as Element;
      cell.append(wrapChangedChildren(doc, tagName, child, generatedChanges));
      row.append(cell);
    } else if (!(child.nodeType === Node.TEXT_NODE && /^\s*$/.test(child.textContent ?? ""))) {
      row.append(child.cloneNode(true));
    }
  }
}

function wrapChangedChildren(
  doc: Document,
  tagName: "del" | "ins",
  source: ParentNode,
  generatedChanges: WeakSet<Element>,
): HTMLElement {
  const wrapper = createMark(doc, tagName, generatedChanges);
  wrapper.append(...Array.from(source.childNodes).map((child) => child.cloneNode(true)));
  return wrapper;
}

function isTableSectionElement(node: Element): boolean {
  return /^(THEAD|TBODY|TFOOT)$/.test(node.tagName);
}

function isStructuralChildElement(node: Element): boolean {
  return /^(LI|THEAD|TBODY|TFOOT|TR|TD|TH)$/.test(node.tagName);
}

function isBlockElement(node: Element): boolean {
  return /^(ADDRESS|ARTICLE|ASIDE|BLOCKQUOTE|DIV|DL|FIELDSET|FIGCAPTION|FIGURE|FOOTER|FORM|H[1-6]|HEADER|HR|LI|MAIN|NAV|OL|P|PRE|SECTION|TABLE|UL)$/.test(
    node.tagName,
  );
}

function diffText(
  doc: Document,
  oldText: string,
  newText: string,
  generatedChanges: WeakSet<Element>,
): Node[] {
  const oldTokens = tokenizeText(oldText);
  const newTokens = tokenizeText(newText);
  const ops = coalesceTextOps(
    diffSequence(oldTokens, newTokens, (token) => token, MAX_SEQUENCE_CELLS),
  );
  const output: Node[] = [];
  for (const op of ops) {
    if (op.kind === "equal") {
      output.push(doc.createTextNode(op.text));
    } else {
      const text = op.tokens.join("");
      const wrapper = createMark(doc, op.kind, generatedChanges);
      wrapper.textContent = text;
      output.push(wrapper);
    }
  }
  return output;
}

function coalesceTextOps(ops: DiffOp<string>[]): TextOp[] {
  const output: TextOp[] = [];
  for (const op of ops) {
    if (op.kind === "equal") {
      const previous = output[output.length - 1];
      if (previous?.kind === "equal") previous.text += op.oldItem;
      else output.push({ kind: "equal", text: op.oldItem });
    } else {
      const kind = op.kind === "delete" ? "del" : "ins";
      const token = op.kind === "delete" ? op.oldItem : op.newItem;
      const previous = output[output.length - 1];
      if (previous?.kind === kind) previous.tokens.push(token);
      else output.push({ kind, tokens: [token] });
    }
  }
  return output;
}

function tokenizeText(text: string): string[] {
  return text.match(/\s+|[^\s]+/g) ?? [];
}

function diffHTMLFragment(
  doc: Document,
  beforeHtml: string,
  afterHtml: string,
): { host: HTMLElement; generatedChanges: WeakSet<Element> } {
  const generatedChanges = new WeakSet<Element>();
  const before = parseHTMLFragment(doc, beforeHtml);
  const after = parseHTMLFragment(doc, afterHtml);
  const host = doc.createElement("div");
  host.append(...diffChildNodes(doc, before.content, after.content, generatedChanges));
  return { host, generatedChanges };
}

function applyFragmentTransforms(
  root: HTMLElement,
  side: MarkdownDiffSide,
  options: MarkdownDiffOptions,
): void {
  if (options.rewriteLinkHref) {
    for (const anchor of Array.from(root.querySelectorAll<HTMLAnchorElement>("a[href]"))) {
      const href = anchor.getAttribute("href");
      if (href === null) continue;
      const next = options.rewriteLinkHref(href, side);
      if (typeof next === "string" && next !== href) {
        anchor.setAttribute("href", next);
      }
    }
  }
  if (options.rewriteImageSrc) {
    for (const image of Array.from(root.querySelectorAll<HTMLImageElement>("img[src]"))) {
      const src = image.getAttribute("src");
      if (src === null) continue;
      const next = options.rewriteImageSrc(src, side);
      if (typeof next === "string" && next !== src) {
        image.setAttribute("src", next);
      }
    }
  }
  options.transformFragment?.(root, side);
}

const shikiOnlyStyleSanitizer: UponSanitizeAttributeHook = (node, data) => {
  if (data.attrName !== "style") return;
  const tagName = node.tagName.toLowerCase();
  const isStyledShikiNode =
    (tagName === "pre" && node.classList.contains("shiki")) ||
    (tagName === "span" && node.closest("pre.shiki"));
  const allowed = isStyledShikiNode ? allowedShikiStyle(data.attrValue) : "";
  if (allowed) data.attrValue = allowed;
  else data.keepAttr = false;
};

function sanitizeMarkdownDiff(html: string, allowedAttributes: readonly string[]): string {
  DOMPurify.addHook("uponSanitizeAttribute", allowKennLinkAttribute);
  DOMPurify.addHook("uponSanitizeAttribute", shikiOnlyStyleSanitizer);
  DOMPurify.addHook("afterSanitizeAttributes", hardenMarkdownLinkRel);
  try {
    return DOMPurify.sanitize(html, {
      FORBID_TAGS: ["style"],
      ADD_ATTR: ["class", "aria-hidden", "data-diff-kind", "target", "rel", ...allowedAttributes],
    });
  } finally {
    DOMPurify.removeHook("uponSanitizeAttribute", allowKennLinkAttribute);
    DOMPurify.removeHook("uponSanitizeAttribute", shikiOnlyStyleSanitizer);
    DOMPurify.removeHook("afterSanitizeAttributes", hardenMarkdownLinkRel);
  }
}

/** Run optional link/image/fragment transforms and DOMPurify sanitization on
 * an already-rendered HTML block for a specific side (`"unified"`, `"before"`,
 * or `"after"`). */
export function finalizeMarkdownDiffHtml(
  html: string,
  side: MarkdownDiffSide,
  options: MarkdownDiffOptions = {},
): string {
  assertBrowserDOM();
  const safeAttrs = filterAllowedDataAttributes(
    options.allowedAttributes,
    "[kit-ui markdown-diff]",
  );
  const sanitizedInput = sanitizeMarkdownDiff(html, safeAttrs);
  const needsTransform = Boolean(
    options.rewriteLinkHref || options.rewriteImageSrc || options.transformFragment,
  );
  if (!needsTransform) {
    return sanitizedInput;
  }
  const doc = createInertDocument();
  const host = doc.createElement("div");
  host.append(parseHTMLFragment(doc, sanitizedInput).content.cloneNode(true));
  applyFragmentTransforms(host, side, options);
  return sanitizeMarkdownDiff(host.innerHTML, safeAttrs);
}

function placeholderFor(node: Element): Element {
  const placeholder = node.cloneNode(true) as Element;
  placeholder.classList.add("kit-markdown-diff__placeholder");
  placeholder.setAttribute("aria-hidden", "true");
  return placeholder;
}

function changedStructuralKind(
  node: Element,
  generatedChanges: WeakSet<Element>,
): "delete" | "insert" | null {
  if (!generatedChanges.has(node) || !node.classList.contains("kit-markdown-diff__structural")) {
    return null;
  }
  const kind = node.getAttribute("data-diff-kind");
  return kind === "delete" || kind === "insert" ? kind : null;
}

function projectDiffForSide(
  node: Node,
  side: "before" | "after",
  generatedChanges: WeakSet<Element>,
): Node | null {
  if (isElement(node)) {
    const structuralKind = changedStructuralKind(node, generatedChanges);
    if (
      (structuralKind === "delete" && side === "after") ||
      (structuralKind === "insert" && side === "before")
    ) {
      return placeholderFor(node);
    }

    if (generatedChanges.has(node)) {
      const tagName = node.tagName.toLowerCase();
      if (tagName === "del" && side === "after") {
        return node.classList.contains("kit-markdown-diff__block") ? placeholderFor(node) : null;
      }
      if (tagName === "ins" && side === "before") {
        return node.classList.contains("kit-markdown-diff__block") ? placeholderFor(node) : null;
      }
    }
    const clone = node.cloneNode(false) as Element;
    for (const child of Array.from(node.childNodes)) {
      const projected = projectDiffForSide(child, side, generatedChanges);
      if (projected) clone.append(projected);
    }
    if (clone.tagName === "OL") {
      preserveOrderedListNumbering(clone);
    }
    return clone;
  }
  return node.cloneNode(true);
}

function preserveOrderedListNumbering(list: Element): void {
  const reversed = list.hasAttribute("reversed");
  const startAttr = list.getAttribute("start");
  const parsedStart = startAttr !== null ? Number.parseInt(startAttr, 10) : Number.NaN;
  const items = Array.from(list.children).filter((child) => child.tagName === "LI");
  const hasPlaceholder = items.some((child) =>
    child.classList.contains("kit-markdown-diff__placeholder"),
  );
  if (!hasPlaceholder) return;

  const visibleCount = items.filter(
    (child) => !child.classList.contains("kit-markdown-diff__placeholder"),
  ).length;
  let nextValue = Number.isFinite(parsedStart) ? parsedStart : reversed ? visibleCount : 1;
  const step = reversed ? -1 : 1;
  let sawPlaceholder = false;

  for (const child of items) {
    if (child.classList.contains("kit-markdown-diff__placeholder")) {
      sawPlaceholder = true;
      continue;
    }
    const explicitAttr = child.getAttribute("value");
    const explicitValue = explicitAttr !== null ? Number.parseInt(explicitAttr, 10) : Number.NaN;
    if (Number.isFinite(explicitValue)) {
      nextValue = explicitValue + step;
    } else {
      if (sawPlaceholder || reversed) {
        child.setAttribute("value", String(nextValue));
      }
      nextValue += step;
    }
  }
}

function projectDiffHTML(
  doc: Document,
  host: ParentNode,
  side: "before" | "after",
  options: MarkdownDiffOptions,
  safeAttrs: readonly string[],
  generatedChanges: WeakSet<Element>,
): string {
  const projection = doc.createElement("div");
  for (const child of Array.from(host.childNodes)) {
    const projected = projectDiffForSide(child, side, generatedChanges);
    if (projected) projection.append(projected);
  }
  applyFragmentTransforms(projection, side, options);
  return sanitizeMarkdownDiff(projection.innerHTML, safeAttrs);
}

/** One of the three views of a diff, computed on its own. */
export function renderMarkdownDiffSide(
  beforeHtml: string,
  afterHtml: string,
  side: MarkdownDiffSide,
  options: MarkdownDiffOptions = {},
): string {
  if (side === "unified") return renderMarkdownDiff(beforeHtml, afterHtml, options);
  return splitDiffSides(beforeHtml, afterHtml, [side], options)[0]!;
}

/** Diff two rendered HTML fragments into one unified sanitized HTML string with
 * `<del>` / `<ins>` annotations and structural change markers. */
export function renderMarkdownDiff(
  beforeHtml: string,
  afterHtml: string,
  options: MarkdownDiffOptions = {},
): string {
  assertBrowserDOM();
  if (beforeHtml === afterHtml) {
    return finalizeMarkdownDiffHtml(beforeHtml, "unified", options);
  }
  const safeAttrs = filterAllowedDataAttributes(
    options.allowedAttributes,
    "[kit-ui markdown-diff]",
  );
  const safeBefore = sanitizeMarkdownDiff(beforeHtml, safeAttrs);
  const safeAfter = sanitizeMarkdownDiff(afterHtml, safeAttrs);
  if (safeBefore === safeAfter) {
    return finalizeMarkdownDiffHtml(safeBefore, "unified", options);
  }
  const doc = createInertDocument();
  const { host } = diffHTMLFragment(doc, safeBefore, safeAfter);
  applyFragmentTransforms(host, "unified", options);
  return sanitizeMarkdownDiff(host.innerHTML, safeAttrs);
}

/** Diff two rendered HTML fragments into aligned `beforeHtml` and `afterHtml`
 * projections for split side-by-side display, inserting hidden placeholders to
 * keep added/removed blocks aligned. */
export function renderMarkdownSplitDiff(
  beforeHtml: string,
  afterHtml: string,
  options: MarkdownDiffOptions = {},
): MarkdownSplitDiffResult {
  const [before, after] = splitDiffSides(beforeHtml, afterHtml, ["before", "after"], options);
  return { beforeHtml: before!, afterHtml: after! };
}

function splitDiffSides(
  beforeHtml: string,
  afterHtml: string,
  sides: readonly ("before" | "after")[],
  options: MarkdownDiffOptions,
): string[] {
  assertBrowserDOM();
  const unchanged = (before: string, after: string): string[] =>
    sides.map((side) =>
      finalizeMarkdownDiffHtml(side === "before" ? before : after, side, options),
    );
  if (beforeHtml === afterHtml) return unchanged(beforeHtml, afterHtml);
  const safeAttrs = filterAllowedDataAttributes(
    options.allowedAttributes,
    "[kit-ui markdown-diff]",
  );
  const safeBefore = sanitizeMarkdownDiff(beforeHtml, safeAttrs);
  const safeAfter = sanitizeMarkdownDiff(afterHtml, safeAttrs);
  if (safeBefore === safeAfter) return unchanged(safeBefore, safeAfter);
  const doc = createInertDocument();
  const { host, generatedChanges } = diffHTMLFragment(doc, safeBefore, safeAfter);
  return sides.map((side) =>
    projectDiffHTML(doc, host, side, options, safeAttrs, generatedChanges),
  );
}

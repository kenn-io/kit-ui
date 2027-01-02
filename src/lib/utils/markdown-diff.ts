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
  CUSTOM_CODE_FENCE_ATTR,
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

interface DiffState {
  generatedChanges: WeakSet<Element>;
  /** `<del>` / `<ins>` block wrappers produced by a 1-to-1 atomic replacement
   * (such as a changed Mermaid diagram), which render side-by-side in split
   * view without opposite-side placeholders. */
  pairedAtomicReplacements: WeakSet<Element>;
  /** Original `align` attribute (`null` when absent) for `<td>`/`<th>` cells
   * whose alignment changed, so the split `"before"` pane keeps the old alignment. */
  oldCellAlign: WeakMap<Element, string | null>;
}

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

/** True for elements whose internal markup must stay intact (no inline `<del>`
 * or `<ins>` marks injected inside) and be replaced as a single unit when edited. */
function isAtomicElement(node: Element): boolean {
  if (node.classList.contains("kit-checkbox")) return true;
  if (node.hasAttribute(CUSTOM_CODE_FENCE_ATTR)) return true;
  const localName = node.localName.toLowerCase();
  if (localName === "svg" || localName === "math") return true;
  if (localName === "pre") {
    if (node.classList.contains("mermaid")) return true;
    // Plain `<pre><code>` and Shiki `<pre class="shiki"><code>` support
    // word-level diffing; custom code-fence output (e.g. diagram viewers or
    // `<pre>` blocks without a direct `<code>` child) is replaced whole.
    const hasCustomClass = Array.from(node.classList).some((cls) => cls !== "shiki");
    if (hasCustomClass) return true;
    const hasDirectCodeChild = Array.from(node.children).some((child) => child.tagName === "CODE");
    if (!hasDirectCodeChild) return true;
  }
  return false;
}

/** Equal for nodes whose contents can be compared: texts, or elements with
 * the same tag and attributes. */
function shapeKey(node: Node): string {
  if (!isElement(node)) return "text";
  // A task box draws its state from the input beside the mark, so it changes as a whole.
  if (node.classList.contains("kit-checkbox")) return nodeKey(node);
  // Table cells pair across alignment-only changes so changing column alignment
  // does not duplicate the column in unified view.
  const ignoreAlign = node.tagName === "TD" || node.tagName === "TH";
  const attributes = Array.from(node.attributes)
    .filter((attr) => !(ignoreAlign && attr.name === "align"))
    .map((attr) => `${attr.name}=${attr.value}`);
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
  state: DiffState,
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
      output.push(...diffNode(doc, op.oldItem, op.newItem, state));
    } else if (op.kind === "delete") {
      if (isInterBlockWhitespace(oldParent, op.oldItem)) continue;
      output.push(wrapChangedNode(doc, "del", op.oldItem, state.generatedChanges));
    } else {
      if (isInterBlockWhitespace(newParent, op.newItem)) {
        output.push(op.newItem.cloneNode(true));
        continue;
      }
      output.push(wrapChangedNode(doc, "ins", op.newItem, state.generatedChanges));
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

function diffNode(doc: Document, oldNode: Node, newNode: Node, state: DiffState): Node[] {
  if (nodeKey(oldNode) === nodeKey(newNode)) return [oldNode.cloneNode(true)];
  if (oldNode.nodeType === Node.TEXT_NODE && newNode.nodeType === Node.TEXT_NODE) {
    return diffText(
      doc,
      oldNode.textContent ?? "",
      newNode.textContent ?? "",
      state.generatedChanges,
    );
  }
  if (isElement(oldNode) && isElement(newNode)) {
    if (isAtomicElement(oldNode) || isAtomicElement(newNode)) {
      const del = wrapChangedNode(doc, "del", oldNode, state.generatedChanges);
      const ins = wrapChangedNode(doc, "ins", newNode, state.generatedChanges);
      if (isBlockElement(oldNode) && isBlockElement(newNode)) {
        state.pairedAtomicReplacements.add(del);
        state.pairedAtomicReplacements.add(ins);
      }
      return [del, ins];
    }
    if (shapeKey(oldNode) === shapeKey(newNode)) {
      const clone = newNode.cloneNode(false) as Element;
      if (
        (oldNode.tagName === "TD" || oldNode.tagName === "TH") &&
        oldNode.getAttribute("align") !== newNode.getAttribute("align")
      ) {
        state.oldCellAlign.set(clone, oldNode.getAttribute("align"));
      }
      clone.append(...diffChildNodes(doc, oldNode, newNode, state));
      markChangedContainer(clone);
      return [clone];
    }
  }
  return [
    wrapChangedNode(doc, "del", oldNode, state.generatedChanges),
    wrapChangedNode(doc, "ins", newNode, state.generatedChanges),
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
  return /^(ADDRESS|ARTICLE|ASIDE|BLOCKQUOTE|DETAILS|DIV|DL|FIELDSET|FIGCAPTION|FIGURE|FOOTER|FORM|H[1-6]|HEADER|HR|LI|MAIN|NAV|OL|P|PRE|SECTION|TABLE|UL)$/.test(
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

function hasChangedAncestor(element: Element, generatedChanges: WeakSet<Element>): boolean {
  for (let current = element.parentElement; current; current = current.parentElement) {
    if (generatedChanges.has(current)) return true;
  }
  return false;
}

function hasDetailsBodyContent(details: Element, summary: Element | undefined): boolean {
  return Array.from(details.childNodes).some(
    (child) => child !== summary && (isElement(child) || /\S/.test(child.textContent ?? "")),
  );
}

function openDetailsWithHiddenChanges(root: ParentNode, generatedChanges: WeakSet<Element>): void {
  for (const details of Array.from(root.querySelectorAll("details"))) {
    if (details.hasAttribute("open")) continue;
    const summary = Array.from(details.children).find((child) => child.tagName === "SUMMARY");
    const wholeBlockChanged =
      hasChangedAncestor(details, generatedChanges) && hasDetailsBodyContent(details, summary);
    const hasHiddenChange =
      wholeBlockChanged ||
      Array.from(details.querySelectorAll("*")).some(
        (el) => generatedChanges.has(el) && !(summary && (el === summary || summary.contains(el))),
      );
    if (hasHiddenChange) {
      details.setAttribute("open", "");
    }
  }
}

function diffHTMLFragment(
  doc: Document,
  beforeHtml: string,
  afterHtml: string,
): { host: HTMLElement; state: DiffState } {
  const state: DiffState = {
    generatedChanges: new WeakSet<Element>(),
    pairedAtomicReplacements: new WeakSet<Element>(),
    oldCellAlign: new WeakMap<Element, string | null>(),
  };
  const before = parseHTMLFragment(doc, beforeHtml);
  const after = parseHTMLFragment(doc, afterHtml);
  const host = doc.createElement("div");
  host.append(...diffChildNodes(doc, before.content, after.content, state));
  openDetailsWithHiddenChanges(host, state.generatedChanges);
  return { host, state };
}

/** Rewrite every image candidate URL in an HTML `srcset` attribute while
 * preserving descriptors (`1x`, `2x`, `400w`) and commas inside URLs. */
function rewriteSrcset(
  srcset: string,
  rewrite: (src: string) => string | null | undefined,
): string {
  const candidates: string[] = [];
  let i = 0;
  const len = srcset.length;

  while (i < len) {
    while (i < len && /[\t\n\f\r ,]/.test(srcset[i]!)) i++;
    if (i >= len) break;

    const urlStart = i;
    while (i < len && !/[\t\n\f\r ]/.test(srcset[i]!)) i++;
    let url = srcset.slice(urlStart, i);

    let descriptor = "";
    if (url.endsWith(",")) {
      url = url.replace(/,+$/, "");
    } else {
      while (i < len && /[\t\n\f\r ]/.test(srcset[i]!)) i++;
      const descStart = i;
      let parens = 0;
      while (i < len) {
        const ch = srcset[i]!;
        if (ch === "(") parens++;
        else if (ch === ")" && parens > 0) parens--;
        else if (ch === "," && parens === 0) {
          i++;
          break;
        }
        i++;
      }
      descriptor = srcset.slice(descStart, i).replace(/,\s*$/, "").trim();
    }

    if (!url) continue;
    const next = rewrite(url);
    if (next === "") continue;
    const resolvedUrl = typeof next === "string" ? next : url;
    candidates.push(descriptor ? `${resolvedUrl} ${descriptor}` : resolvedUrl);
  }

  return candidates.join(", ");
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
    const rewriteImage = (src: string) => options.rewriteImageSrc!(src, side);
    for (const image of Array.from(root.querySelectorAll<HTMLImageElement>("img[src]"))) {
      const src = image.getAttribute("src");
      if (src === null) continue;
      const next = rewriteImage(src);
      if (typeof next === "string" && next !== src) {
        image.setAttribute("src", next);
      }
    }
    for (const element of Array.from(root.querySelectorAll("source[srcset], img[srcset]"))) {
      const srcset = element.getAttribute("srcset");
      if (srcset === null) continue;
      const next = rewriteSrcset(srcset, rewriteImage);
      if (next === "") {
        element.removeAttribute("srcset");
      } else if (next !== srcset) {
        element.setAttribute("srcset", next);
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

function sanitizeMarkdownDiff(
  html: string,
  allowedAttributes: readonly string[],
  keepInternalDiffAttrs = false,
): string {
  DOMPurify.addHook("uponSanitizeAttribute", allowKennLinkAttribute);
  DOMPurify.addHook("uponSanitizeAttribute", shikiOnlyStyleSanitizer);
  DOMPurify.addHook("afterSanitizeAttributes", hardenMarkdownLinkRel);
  try {
    return DOMPurify.sanitize(html, {
      FORBID_TAGS: ["style"],
      FORBID_ATTR: keepInternalDiffAttrs ? [] : [CUSTOM_CODE_FENCE_ATTR],
      ADD_ATTR: [
        "class",
        "aria-hidden",
        "data-diff-kind",
        "target",
        "rel",
        ...(keepInternalDiffAttrs ? [CUSTOM_CODE_FENCE_ATTR] : []),
        ...allowedAttributes,
      ],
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
  // Hidden alignment placeholders must not be picked up by Mermaid renderers.
  if (placeholder.matches("pre.mermaid")) placeholder.classList.remove("mermaid");
  for (const mermaid of Array.from(placeholder.querySelectorAll("pre.mermaid"))) {
    mermaid.classList.remove("mermaid");
  }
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

function projectDiffForSide(node: Node, side: "before" | "after", state: DiffState): Node | null {
  if (isElement(node)) {
    const structuralKind = changedStructuralKind(node, state.generatedChanges);
    if (
      (structuralKind === "delete" && side === "after") ||
      (structuralKind === "insert" && side === "before")
    ) {
      return placeholderFor(node);
    }

    if (state.generatedChanges.has(node)) {
      const tagName = node.tagName.toLowerCase();
      if (tagName === "del" && side === "after") {
        if (state.pairedAtomicReplacements.has(node)) return null;
        return node.classList.contains("kit-markdown-diff__block") ? placeholderFor(node) : null;
      }
      if (tagName === "ins" && side === "before") {
        if (state.pairedAtomicReplacements.has(node)) return null;
        return node.classList.contains("kit-markdown-diff__block") ? placeholderFor(node) : null;
      }
    }
    const clone = node.cloneNode(false) as Element;
    if (side === "before" && state.oldCellAlign.has(node)) {
      const previousAlign = state.oldCellAlign.get(node);
      if (previousAlign === null || previousAlign === undefined) clone.removeAttribute("align");
      else clone.setAttribute("align", previousAlign);
    }
    for (const child of Array.from(node.childNodes)) {
      const projected = projectDiffForSide(child, side, state);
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
  state: DiffState,
): string {
  const projection = doc.createElement("div");
  for (const child of Array.from(host.childNodes)) {
    const projected = projectDiffForSide(child, side, state);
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
  const safeBefore = sanitizeMarkdownDiff(beforeHtml, safeAttrs, true);
  const safeAfter = sanitizeMarkdownDiff(afterHtml, safeAttrs, true);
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
  const safeBefore = sanitizeMarkdownDiff(beforeHtml, safeAttrs, true);
  const safeAfter = sanitizeMarkdownDiff(afterHtml, safeAttrs, true);
  if (safeBefore === safeAfter) return unchanged(safeBefore, safeAfter);
  const doc = createInertDocument();
  const { host, state } = diffHTMLFragment(doc, safeBefore, safeAfter);
  return sides.map((side) => projectDiffHTML(doc, host, side, options, safeAttrs, state));
}

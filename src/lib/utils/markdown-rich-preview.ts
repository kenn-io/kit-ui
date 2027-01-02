/**
 * Block-aligned Markdown rich-diff preview builder.
 *
 * Extracted from Forge's `utils/markdown-rich-preview.ts` and the list-anchor
 * helper in `components/diff/DiffRichPreview.svelte`. Decoupled from Forge's
 * repository context and review-thread types so Forge and other Svelte apps
 * can build block-aligned Markdown diffs from either unified diff hunks/patches
 * or raw `{ before, after }` Markdown strings.
 */

import { parseUnifiedDiffHunks, type DiffFileInput, type DiffHunk, type DiffLine } from "./diff.js";
import { diffSequence, type DiffOp } from "./diff-sequence.js";
import {
  extractMarkdownDefinitionLines,
  renderMarkdownBlocks,
  type MarkdownBlockRenderer,
  type RenderedMarkdownBlock,
} from "./markdown.js";
import {
  finalizeMarkdownDiffHtml,
  renderMarkdownDiffSide,
  type MarkdownDiffOptions,
  type MarkdownDiffSide,
} from "./markdown-diff.js";

// Past this, the blocks between the common start and end count as replaced.
const MAX_BLOCK_COMPARISON_SIZE = 4_000_000;

interface MarkdownSideDocument {
  text: string;
  lines: string[];
  lineMap: Array<number | undefined>;
  syntheticLines: boolean[];
  hasSyntheticTableHeader?: boolean;
}

interface MarkdownSideBlock extends RenderedMarkdownBlock {
  sourceStart?: number | undefined;
  sourceEnd?: number | undefined;
  sourceLines: number[];
}

interface ListItemLineGroup {
  startLine: number;
  endLine: number;
  sourceLines: number[];
}

interface ChangedListMarker {
  index: number;
  indent: number;
}

export type { MarkdownBlockRenderer };

export type MarkdownRichPreviewSource =
  | DiffFileInput
  | {
      readonly before: string;
      readonly after: string;
    };

export interface MarkdownRichPreviewBlock {
  key: string;
  oldStart?: number | undefined;
  oldEnd?: number | undefined;
  oldLines?: number[] | undefined;
  newStart?: number | undefined;
  newEnd?: number | undefined;
  newLines?: number[] | undefined;
  /** True when this block differs between the old and new sides. */
  hasChanges: boolean;
  /** Each view is computed when read, so keep the string if you need it often. */
  readonly unifiedHtml: string;
  readonly beforeHtml: string;
  readonly afterHtml: string;
}

export interface MarkdownRichPreview {
  blocks: MarkdownRichPreviewBlock[];
}

export interface MarkdownRichPreviewOptions extends MarkdownDiffOptions {
  /** Block renderer used for both sides. Defaults to kit-ui's default
   * `renderMarkdownBlocks` / `extractMarkdownDefinitionLines`. */
  renderer?: MarkdownBlockRenderer | undefined;
  /** 1-based old-side source line numbers that should split surrounding list
   * blocks so callers can anchor inline UI (e.g. review threads) between items. */
  splitOldLines?: readonly number[] | undefined;
  /** 1-based new-side source line numbers that should split surrounding list
   * blocks. */
  splitNewLines?: readonly number[] | undefined;
}

export interface MarkdownAnchorTarget {
  readonly side: "old" | "new";
  readonly line: number;
}

const defaultBlockRenderer: MarkdownBlockRenderer = {
  renderBlocks: renderMarkdownBlocks,
  extractDefinitionLines: extractMarkdownDefinitionLines,
};

function isDocumentPair(
  source: MarkdownRichPreviewSource,
): source is { readonly before: string; readonly after: string } {
  return "before" in source && "after" in source;
}

function resolveHunks(source: DiffFileInput): readonly DiffHunk[] {
  if (source.hunks != null) return source.hunks;
  if (source.patch) return parseUnifiedDiffHunks(source.patch);
  return [];
}

/** Build a block-aligned rich Markdown diff preview from either a `DiffFileInput`
 * (structured hunks or a unified diff `patch`) or a `{ before, after }` Markdown
 * string pair. */
export function buildMarkdownRichPreview(
  source: MarkdownRichPreviewSource,
  options: MarkdownRichPreviewOptions = {},
): MarkdownRichPreview {
  const renderer = options.renderer ?? defaultBlockRenderer;
  const diffOptions: MarkdownDiffOptions = {
    allowedAttributes: options.allowedAttributes,
    rewriteLinkHref: options.rewriteLinkHref,
    rewriteImageSrc: options.rewriteImageSrc,
    transformFragment: options.transformFragment,
  };
  const splitOldLines = new Set(options.splitOldLines ?? []);
  const splitNewLines = new Set(options.splitNewLines ?? []);

  if (isDocumentPair(source)) {
    const oldDoc = buildFullSideDocument(source.before);
    const newDoc = buildFullSideDocument(source.after);
    const oldBlocks = buildSideBlocks(oldDoc, renderer, splitOldLines);
    const newBlocks = buildSideBlocks(newDoc, renderer, splitNewLines);
    return { blocks: alignBlocks(oldBlocks, newBlocks, diffOptions) };
  }

  // Render and align each patch hunk independently so an unclosed code fence
  // in one hunk never swallows later hunks and a block moved between distant
  // hunks is shown as deleted and inserted rather than aligned as unchanged.
  const hunks = resolveHunks(source);
  if (hunks.length === 0) return { blocks: [] };

  const oldDefinitions: string[] = [];
  const newDefinitions: string[] = [];
  const hunkDocs = hunks.map((hunk) => {
    const oldDoc = buildSingleHunkSideDocument(hunk, "old");
    const newDoc = buildSingleHunkSideDocument(hunk, "new");
    if (oldDoc.text) {
      for (const def of renderer.extractDefinitionLines(oldDoc.text)) {
        oldDefinitions.push(def);
      }
    }
    if (newDoc.text) {
      for (const def of renderer.extractDefinitionLines(newDoc.text)) {
        newDefinitions.push(def);
      }
    }
    return { oldDoc, newDoc };
  });

  const blocks: MarkdownRichPreviewBlock[] = [];
  for (let hunkIndex = 0; hunkIndex < hunkDocs.length; hunkIndex++) {
    const { oldDoc, newDoc } = hunkDocs[hunkIndex]!;
    const oldBlocks = buildHunkSideBlocks(
      oldDoc,
      newDoc,
      renderer,
      splitOldLines,
      oldDefinitions,
      hunkIndex,
    );
    const newBlocks = buildHunkSideBlocks(
      newDoc,
      oldDoc,
      renderer,
      splitNewLines,
      newDefinitions,
      hunkIndex,
    );
    for (const block of alignBlocks(oldBlocks, newBlocks, diffOptions, blocks.length)) {
      blocks.push(block);
    }
  }
  return { blocks };
}

function buildFullSideDocument(markdown: string): MarkdownSideDocument {
  if (!markdown) return { text: "", lines: [], lineMap: [], syntheticLines: [] };
  const normalized = markdown.endsWith("\n") ? markdown.slice(0, -1) : markdown;
  const lines = normalized.split("\n");
  return {
    text: `${lines.join("\n")}\n`,
    lines,
    lineMap: lines.map((_, index) => index + 1),
    syntheticLines: lines.map(() => false),
  };
}

function buildSingleHunkSideDocument(hunk: DiffHunk, side: "old" | "new"): MarkdownSideDocument {
  const lines: Array<{ content: string; sourceLine?: number | undefined; synthetic: boolean }> = [];
  let oldLine = hunk.old_start;
  let newLine = hunk.new_start;
  for (const line of hunk.lines ?? []) {
    if (line.type !== "add") {
      const resolvedOld = line.old_num ?? (oldLine > 0 ? oldLine : undefined);
      if (resolvedOld != null) oldLine = resolvedOld + 1;
      if (side === "old") {
        lines.push({ content: line.content, sourceLine: resolvedOld, synthetic: false });
      }
    }
    if (line.type !== "delete") {
      const resolvedNew = line.new_num ?? (newLine > 0 ? newLine : undefined);
      if (resolvedNew != null) newLine = resolvedNew + 1;
      if (side === "new") {
        lines.push({ content: line.content, sourceLine: resolvedNew, synthetic: false });
      }
    }
  }
  return {
    text: lines.length > 0 ? `${lines.map((line) => line.content).join("\n")}\n` : "",
    lines: lines.map((line) => line.content),
    lineMap: lines.map((line) => line.sourceLine),
    syntheticLines: lines.map((line) => line.synthetic),
  };
}

function splitUnescapedPipes(line: string): string[] | null {
  const trimmed = line.trim();
  if (!trimmed || !trimmed.includes("|")) return null;
  const cells: string[] = [];
  let current = "";
  let pipeCount = 0;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i]!;
    if (ch === "\\" && i + 1 < trimmed.length) {
      current += ch + trimmed[i + 1]!;
      i++;
      continue;
    }
    if (ch === "|") {
      cells.push(current);
      current = "";
      pipeCount++;
      continue;
    }
    current += ch;
  }
  cells.push(current);
  if (pipeCount === 0) return null;
  if (trimmed.startsWith("|")) cells.shift();
  if (trimmed.endsWith("|") && !trimmed.endsWith("\\|")) cells.pop();
  return cells;
}

function isTableDelimiterRow(line: string): boolean {
  const cells = splitUnescapedPipes(line);
  if (!cells || cells.length === 0) return false;
  const trimmed = line.trim();
  if (cells.length === 1 && !(trimmed.startsWith("|") || trimmed.endsWith("|"))) return false;
  return cells.every((cell) => /^\s*:?-{1,}:?\s*$/.test(cell));
}

function tableRowColumnCount(line: string): number | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  if (/^(?:#|```|~~~|>|<|(?:[-+*]|\d+[.)])\s)/.test(trimmed)) return null;
  const cells = splitUnescapedPipes(trimmed);
  if (!cells || cells.length === 0) return null;
  const hasOuterPipe = trimmed.startsWith("|") || trimmed.endsWith("|");
  if (!hasOuterPipe && cells.length < 2) return null;
  return cells.length;
}

function leadingMidTableInfo(
  lines: readonly string[],
): { kind: "delimiter" | "body"; columns: number } | null {
  const first = lines[0];
  if (!first) return null;
  if (isTableDelimiterRow(first)) {
    const cells = splitUnescapedPipes(first);
    return cells && cells.length > 0 ? { kind: "delimiter", columns: cells.length } : null;
  }
  const firstCols = tableRowColumnCount(first);
  if (firstCols == null) return null;
  // Already has a real header + delimiter row.
  if (lines[1] !== undefined && isTableDelimiterRow(lines[1])) return null;

  const trimmedFirst = first.trim();
  const hasBothOuterPipes = trimmedFirst.startsWith("|") && trimmedFirst.endsWith("|");
  let maxCols = firstCols;
  let rowCount = 1;
  for (let i = 1; i < lines.length; i++) {
    const cols = tableRowColumnCount(lines[i]!);
    if (cols == null) break;
    rowCount++;
    if (cols > maxCols) maxCols = cols;
  }
  // Require either explicit `| ... |` borders or at least two consecutive
  // pipe-delimited rows so ordinary prose mentioning a pipe is left alone.
  if (!hasBothOuterPipes && rowCount < 2) return null;
  return { kind: "body", columns: maxCols };
}

function withSyntheticTableHeader(
  doc: MarkdownSideDocument,
  peerDoc: MarkdownSideDocument,
): MarkdownSideDocument | null {
  const info = leadingMidTableInfo(doc.lines);
  if (!info) return null;
  const peerInfo = leadingMidTableInfo(peerDoc.lines);
  // GFM requires the header and delimiter rows to have matching cell counts.
  // When a hunk starts at a delimiter row, size the synthetic header to that
  // side's own delimiter row; share the wider peer count only for body-only hunks.
  const columns =
    info.kind === "delimiter" ? info.columns : Math.max(info.columns, peerInfo?.columns ?? 0);
  const headerRow = `| ${Array.from({ length: columns }, () => "").join(" | ")} |`;
  const prepended =
    info.kind === "delimiter"
      ? [headerRow]
      : [headerRow, `| ${Array.from({ length: columns }, () => "---").join(" | ")} |`];
  const lines = [...prepended, ...doc.lines];
  return {
    text: `${lines.join("\n")}\n`,
    lines,
    lineMap: [...prepended.map(() => undefined), ...doc.lineMap],
    syntheticLines: [...prepended.map(() => false), ...doc.syntheticLines],
    hasSyntheticTableHeader: true,
  };
}

function withExtraDefinitions(
  doc: MarkdownSideDocument,
  allDefinitions: readonly string[],
  renderer: MarkdownBlockRenderer,
): MarkdownSideDocument {
  if (!doc.text || allDefinitions.length === 0) return doc;
  const ownDefinitions = new Set(renderer.extractDefinitionLines(doc.text));
  const extra = allDefinitions.filter((line) => !ownDefinitions.has(line));
  if (extra.length === 0) return doc;
  const appended = ["", ...extra];
  const lines = [...doc.lines, ...appended];
  return {
    text: `${lines.join("\n")}\n`,
    lines,
    lineMap: [...doc.lineMap, ...appended.map(() => undefined)],
    syntheticLines: [...doc.syntheticLines, ...appended.map(() => true)],
    hasSyntheticTableHeader: doc.hasSyntheticTableHeader,
  };
}

function stripSyntheticTableHeader(html: string): string | null {
  if (typeof globalThis.document === "undefined") {
    if (!/^\s*<table\b/i.test(html)) return null;
    return html.replace(/<thead>[\s\S]*?<\/thead>/i, "");
  }
  const template = globalThis.document.createElement("template");
  template.innerHTML = html;
  const table = template.content.firstElementChild;
  if (table?.tagName !== "TABLE") return null;
  table.querySelector(":scope > thead")?.remove();
  return template.innerHTML;
}

function buildHunkSideBlocks(
  doc: MarkdownSideDocument,
  peerDoc: MarkdownSideDocument,
  renderer: MarkdownBlockRenderer,
  splitLines: ReadonlySet<number>,
  allDefinitions: readonly string[],
  hunkIndex: number,
): MarkdownSideBlock[] {
  if (!doc.text) return [];
  const docWithDefs = withExtraDefinitions(doc, allDefinitions, renderer);
  const tableCandidate = withSyntheticTableHeader(docWithDefs, peerDoc);
  let blocks: MarkdownSideBlock[] | null = null;
  if (tableCandidate) {
    const rendered = buildSideBlocks(tableCandidate, renderer, splitLines);
    const first = rendered[0];
    if (first && first.startLine === 1) {
      const stripped = stripSyntheticTableHeader(first.html);
      if (stripped !== null) {
        rendered[0] = { ...first, html: stripped };
        blocks = rendered.filter((block) => block.html.trim() !== "");
      }
    }
  }
  blocks ??= buildSideBlocks(docWithDefs, renderer, splitLines);
  return blocks.map((block) => ({ ...block, key: `h${hunkIndex}:${block.key}` }));
}

function buildSideBlocks(
  document: MarkdownSideDocument,
  renderer: MarkdownBlockRenderer,
  splitLines: ReadonlySet<number>,
): MarkdownSideBlock[] {
  if (!document.text) return [];
  const definitionLines = renderer.extractDefinitionLines(document.text);
  return renderer
    .renderBlocks(document.text)
    .filter((block) => block.html.trim() !== "")
    .flatMap((block) => renderedSideBlocks(block, document, renderer, definitionLines, splitLines));
}

function renderedSideBlocks(
  block: RenderedMarkdownBlock,
  document: MarkdownSideDocument,
  renderer: MarkdownBlockRenderer,
  definitionLines: string[],
  splitLines: ReadonlySet<number>,
): MarkdownSideBlock[] {
  const blockSynthetic = document.syntheticLines.slice(block.startLine - 1, block.endLine);
  if (blockSynthetic.every((isSynthetic) => !isSynthetic)) {
    return sideBlocksForRenderedBlock(block, document, splitLines);
  }

  const blockLineMap = document.lineMap.slice(block.startLine - 1, block.endLine);
  const lines = document.lines
    .slice(block.startLine - 1, block.endLine)
    .map((content, index) => ({
      content,
      sourceLine: blockLineMap[index],
      synthetic: blockSynthetic[index] ?? false,
    }))
    .filter((line) => !line.synthetic);
  if (lines.length === 0) return [];

  const visibleDocument = buildVisibleDocument(lines, definitionLines);
  return renderer
    .renderBlocks(visibleDocument.text)
    .filter((visibleBlock) => visibleBlock.html.trim() !== "")
    .flatMap((visibleBlock) =>
      sideBlocksForRenderedBlock(
        { ...visibleBlock, key: `${block.key}:${visibleBlock.key}` },
        visibleDocument,
        splitLines,
      ),
    );
}

function sideBlocksForRenderedBlock(
  block: RenderedMarkdownBlock,
  document: MarkdownSideDocument,
  splitLines: ReadonlySet<number>,
): MarkdownSideBlock[] {
  const sourceLines = sourceLinesForBlock(block, document.lineMap);
  if (sourceLines.some((line) => splitLines.has(line))) {
    return (
      splitListBlock(block, document, splitLines) ?? [
        sideBlockForRenderedBlock(block, document.lineMap),
      ]
    );
  }
  return [sideBlockForRenderedBlock(block, document.lineMap)];
}

function splitListBlock(
  block: RenderedMarkdownBlock,
  document: MarkdownSideDocument,
  splitLines: ReadonlySet<number>,
): MarkdownSideBlock[] | null {
  if (typeof globalThis.document === "undefined") return null;
  const template = globalThis.document.createElement("template");
  template.innerHTML = block.html;
  const rootElements = Array.from(template.content.children);
  if (rootElements.length !== 1) return null;

  const list = rootElements[0]!;
  if (list.tagName !== "UL" && list.tagName !== "OL") return null;
  const items = Array.from(list.children).filter((child) => child.tagName === "LI");
  if (items.length < 2 || items.length !== list.children.length) return null;

  const groups = listItemLineGroups(block, document);
  if (groups.length !== items.length) return null;

  const breakAfterIndexes = groups
    .map((group, index) => ({ group, index }))
    .filter(({ group }) => group.sourceLines.some((line) => splitLines.has(line)))
    .map(({ index }) => index);
  if (breakAfterIndexes.length === 0) return null;

  const segments: Array<{ startIndex: number; endIndex: number; groups: ListItemLineGroup[] }> = [];
  let startIndex = 0;
  for (const breakAfterIndex of breakAfterIndexes) {
    segments.push({
      startIndex,
      endIndex: breakAfterIndex,
      groups: groups.slice(startIndex, breakAfterIndex + 1),
    });
    startIndex = breakAfterIndex + 1;
  }
  if (startIndex < groups.length) {
    segments.push({
      startIndex,
      endIndex: groups.length - 1,
      groups: groups.slice(startIndex),
    });
  }

  return segments.map((segment) => {
    const sourceLines = segment.groups.flatMap((group) => group.sourceLines);
    const html = listSegmentHtml(list, items, segment.startIndex, segment.endIndex);
    return {
      ...block,
      key: `${block.key}:items:${segment.startIndex}-${segment.endIndex}`,
      startLine: segment.groups[0]!.startLine,
      endLine: segment.groups.at(-1)!.endLine,
      html,
      sourceLines,
      sourceStart: sourceLines[0],
      sourceEnd: sourceLines.at(-1),
    };
  });
}

function listItemLineGroups(
  block: RenderedMarkdownBlock,
  document: MarkdownSideDocument,
): ListItemLineGroup[] {
  const startIndex = block.startLine - 1;
  const endIndex = block.endLine - 1;
  const markerLines: Array<{ index: number; indent: number }> = [];
  for (let index = startIndex; index <= endIndex; index++) {
    const marker = listMarkerIndent(document.lines[index] ?? "");
    if (marker == null) continue;
    markerLines.push({ index, indent: marker });
  }
  if (markerLines.length < 2) return [];

  const topLevelIndent = Math.min(...markerLines.map((line) => line.indent));
  const topLevelMarkers = markerLines.filter((line) => line.indent === topLevelIndent);
  return topLevelMarkers.map((line, index) => {
    const next = topLevelMarkers[index + 1];
    const groupStart = line.index;
    const groupEnd = (next?.index ?? endIndex + 1) - 1;
    const sourceLines = document.lineMap
      .slice(groupStart, groupEnd + 1)
      .filter((sourceLine): sourceLine is number => sourceLine != null);
    return {
      startLine: groupStart + 1,
      endLine: groupEnd + 1,
      sourceLines,
    };
  });
}

function listMarkerIndent(line: string): number | null {
  const match = line.match(/^(\s{0,12})(?:[-+*]|\d+[.)])\s+/);
  if (!match) return null;
  return indentationWidth(match[1]!);
}

function indentationWidth(value: string): number {
  return Array.from(value).reduce((width, char) => width + (char === "\t" ? 4 : 1), 0);
}

function listSegmentHtml(
  list: Element,
  items: Element[],
  startIndex: number,
  endIndex: number,
): string {
  const wrapper = list.cloneNode(false) as Element;
  wrapper.classList.add("kit-markdown-diff__split-list");
  if (wrapper.tagName === "OL") {
    const start = Number.parseInt(list.getAttribute("start") ?? "1", 10);
    if (!Number.isNaN(start)) wrapper.setAttribute("start", String(start + startIndex));
  }
  for (let index = startIndex; index <= endIndex; index++) {
    wrapper.append(items[index]!.cloneNode(true));
  }
  return wrapper.outerHTML;
}

function buildVisibleDocument(
  lines: Array<{ content: string; sourceLine?: number | undefined }>,
  definitionLines: string[],
): MarkdownSideDocument {
  const sourceLines = lines.map((line) => line.content);
  const parserContextLines = definitionLines.length > 0 ? ["", ...definitionLines] : [];
  return {
    text: `${[...sourceLines, ...parserContextLines].join("\n")}\n`,
    lines: [...sourceLines, ...parserContextLines],
    lineMap: [...lines.map((line) => line.sourceLine), ...parserContextLines.map(() => undefined)],
    syntheticLines: [...sourceLines.map(() => false), ...parserContextLines.map(() => true)],
  };
}

function sideBlockForRenderedBlock(
  block: RenderedMarkdownBlock,
  lineMap: Array<number | undefined>,
): MarkdownSideBlock {
  const sourceLines = sourceLinesForBlock(block, lineMap);
  return {
    ...block,
    sourceLines,
    sourceStart: sourceLines[0],
    sourceEnd: sourceLines.at(-1),
  };
}

function sourceLinesForBlock(
  block: RenderedMarkdownBlock,
  lineMap: Array<number | undefined>,
): number[] {
  return lineMap
    .slice(block.startLine - 1, block.endLine)
    .filter((line): line is number => line != null);
}

function alignBlocks(
  oldBlocks: MarkdownSideBlock[],
  newBlocks: MarkdownSideBlock[],
  diffOptions: MarkdownDiffOptions,
  indexOffset = 0,
): MarkdownRichPreviewBlock[] {
  let prefixLength = 0;
  const minLength = Math.min(oldBlocks.length, newBlocks.length);
  while (
    prefixLength < minLength &&
    blocksAlign(oldBlocks[prefixLength]!, newBlocks[prefixLength]!)
  ) {
    prefixLength++;
  }

  let suffixLength = 0;
  while (
    suffixLength < minLength - prefixLength &&
    blocksAlign(
      oldBlocks[oldBlocks.length - 1 - suffixLength]!,
      newBlocks[newBlocks.length - 1 - suffixLength]!,
    )
  ) {
    suffixLength++;
  }

  const blocks: MarkdownRichPreviewBlock[] = [];
  for (let index = 0; index < prefixLength; index++) {
    blocks.push(
      renderBlock(indexOffset + blocks.length, oldBlocks[index], newBlocks[index], diffOptions),
    );
  }

  const middleOld = oldBlocks.slice(prefixLength, oldBlocks.length - suffixLength);
  const middleNew = newBlocks.slice(prefixLength, newBlocks.length - suffixLength);
  if (middleOld.length * middleNew.length > MAX_BLOCK_COMPARISON_SIZE) {
    appendCoarseBlocks(blocks, middleOld, middleNew, diffOptions, indexOffset);
  } else {
    appendAlignedBlocks(blocks, middleOld, middleNew, diffOptions, indexOffset);
  }

  for (let offset = suffixLength - 1; offset >= 0; offset--) {
    blocks.push(
      renderBlock(
        indexOffset + blocks.length,
        oldBlocks[oldBlocks.length - 1 - offset],
        newBlocks[newBlocks.length - 1 - offset],
        diffOptions,
      ),
    );
  }
  return blocks;
}

function appendAlignedBlocks(
  blocks: MarkdownRichPreviewBlock[],
  oldBlocks: MarkdownSideBlock[],
  newBlocks: MarkdownSideBlock[],
  diffOptions: MarkdownDiffOptions,
  indexOffset: number,
): void {
  const ops = diffSequence(
    oldBlocks,
    newBlocks,
    (block) => alignmentHtml(block.html),
    MAX_BLOCK_COMPARISON_SIZE,
  );
  for (let i = 0; i < ops.length; i++) {
    const op = ops[i]!;
    if (op.kind === "equal") {
      blocks.push(renderBlock(indexOffset + blocks.length, op.oldItem, op.newItem, diffOptions));
      continue;
    }
    if (op.kind === "insert") {
      blocks.push(renderBlock(indexOffset + blocks.length, undefined, op.newItem, diffOptions));
      continue;
    }

    const deleteRun: MarkdownSideBlock[] = [];
    while (ops[i]?.kind === "delete") {
      deleteRun.push((ops[i] as Extract<DiffOp<MarkdownSideBlock>, { kind: "delete" }>).oldItem);
      i++;
    }

    const insertRun: MarkdownSideBlock[] = [];
    while (ops[i]?.kind === "insert") {
      insertRun.push((ops[i] as Extract<DiffOp<MarkdownSideBlock>, { kind: "insert" }>).newItem);
      i++;
    }
    i--;

    const pairs = Math.min(deleteRun.length, insertRun.length);
    for (let pair = 0; pair < pairs; pair++) {
      blocks.push(
        renderBlock(indexOffset + blocks.length, deleteRun[pair], insertRun[pair], diffOptions),
      );
    }
    for (let index = pairs; index < deleteRun.length; index++) {
      blocks.push(
        renderBlock(indexOffset + blocks.length, deleteRun[index], undefined, diffOptions),
      );
    }
    for (let index = pairs; index < insertRun.length; index++) {
      blocks.push(
        renderBlock(indexOffset + blocks.length, undefined, insertRun[index], diffOptions),
      );
    }
  }
}

function blocksAlign(oldBlock: MarkdownSideBlock, newBlock: MarkdownSideBlock): boolean {
  return alignmentHtml(oldBlock.html) === alignmentHtml(newBlock.html);
}

function alignmentHtml(html: string): string {
  return html.replace(/<ol\b([^>]*)>/g, (tag: string, attributes: string) => {
    if (!attributes.includes("kit-markdown-diff__split-list")) return tag;
    return `<ol${attributes.replace(/\sstart="\d+"/, "")}>`;
  });
}

function appendCoarseBlocks(
  blocks: MarkdownRichPreviewBlock[],
  oldBlocks: MarkdownSideBlock[],
  newBlocks: MarkdownSideBlock[],
  diffOptions: MarkdownDiffOptions,
  indexOffset: number,
): void {
  for (const oldBlock of oldBlocks) {
    blocks.push(renderBlock(indexOffset + blocks.length, oldBlock, undefined, diffOptions));
  }
  for (const newBlock of newBlocks) {
    blocks.push(renderBlock(indexOffset + blocks.length, undefined, newBlock, diffOptions));
  }
}

function renderBlock(
  index: number,
  oldBlock: MarkdownSideBlock | undefined,
  newBlock: MarkdownSideBlock | undefined,
  diffOptions: MarkdownDiffOptions,
): MarkdownRichPreviewBlock {
  const oldHtml = oldBlock?.html ?? "";
  const newHtml = newBlock?.html ?? "";
  const aligned =
    (oldHtml.trim() === "" && newHtml.trim() === "") ||
    Boolean(oldBlock && newBlock && blocksAlign(oldBlock, newBlock));
  const view = (side: MarkdownDiffSide): string =>
    aligned
      ? finalizeMarkdownDiffHtml(side === "before" ? oldHtml : newHtml, side, diffOptions)
      : renderMarkdownDiffSide(oldHtml, newHtml, side, diffOptions);
  return {
    key: `${index}:${oldBlock?.key ?? ""}:${newBlock?.key ?? ""}`,
    oldStart: oldBlock?.sourceStart,
    oldEnd: oldBlock?.sourceEnd,
    oldLines: oldBlock?.sourceLines,
    newStart: newBlock?.sourceStart,
    newEnd: newBlock?.sourceEnd,
    newLines: newBlock?.sourceLines,
    hasChanges: !aligned,
    // Diffing and sanitizing is most of the work, and a diff shows either the
    // unified view or the split one.
    get unifiedHtml() {
      return view("unified");
    },
    get beforeHtml() {
      return view("before");
    },
    get afterHtml() {
      return view("after");
    },
  };
}

/** Expand a list of `(side, line)` anchor targets (such as inline review thread
 * positions) into paired `splitOldLines` / `splitNewLines` so lists split at
 * aligned item boundaries on both sides of the diff. */
export function resolveMarkdownAnchorSplitLines(
  source: DiffFileInput,
  targets: readonly MarkdownAnchorTarget[],
): { splitOldLines: number[]; splitNewLines: number[] } {
  const hunks = resolveHunks(source);
  const splitOldLines: number[] = [];
  const splitNewLines: number[] = [];
  for (const target of targets) {
    const match = findTargetDiffLine(hunks, target.side, target.line);
    if (!match) {
      if (target.side === "old") addUniqueLine(splitOldLines, target.line);
      else addUniqueLine(splitNewLines, target.line);
      continue;
    }
    addDiffLineNumbers(splitOldLines, splitNewLines, match.lines[match.index]!);
    addListSplitLinesForChangedLine(splitOldLines, splitNewLines, match.lines, match.index);
  }
  return { splitOldLines, splitNewLines };
}

function addUniqueLine(lines: number[], line: number): void {
  if (!lines.includes(line)) lines.push(line);
}

function findTargetDiffLine(
  hunks: readonly DiffHunk[],
  side: "old" | "new",
  targetLine: number,
): { lines: readonly DiffLine[]; index: number } | undefined {
  for (const hunk of hunks) {
    const lines = hunk.lines ?? [];
    const index = lines.findIndex((candidate) => {
      const lineNumber = side === "old" ? candidate.old_num : candidate.new_num;
      return lineNumber === targetLine;
    });
    if (index >= 0) return { lines, index };
  }
  return undefined;
}

function addDiffLineNumbers(oldLines: number[], newLines: number[], line: DiffLine): void {
  if (line.old_num != null) addUniqueLine(oldLines, line.old_num);
  if (line.new_num != null) addUniqueLine(newLines, line.new_num);
}

function addListSplitLinesForChangedLine(
  oldLines: number[],
  newLines: number[],
  lines: readonly DiffLine[],
  targetIndex: number,
): void {
  const target = lines[targetIndex]!;
  if (target.type !== "add" && target.type !== "delete") return;
  const marker = changedListMarker(lines, targetIndex);
  if (!marker) return;

  if (marker.index !== targetIndex) addDiffLineNumbers(oldLines, newLines, lines[marker.index]!);

  const adjacent = adjacentOppositeChangedListMarker(lines, marker);
  if (adjacent) addDiffLineNumbers(oldLines, newLines, adjacent);

  const boundary = comparableListMarkerLine(lines, targetIndex, marker.indent);
  if (boundary) addDiffLineNumbers(oldLines, newLines, boundary);
}

function changedListMarker(
  lines: readonly DiffLine[],
  targetIndex: number,
): ChangedListMarker | null {
  const target = lines[targetIndex]!;
  const targetIndent = listMarkerIndent(target.content);
  if (targetIndent != null) return { index: targetIndex, indent: targetIndent };

  let crossedBlank = false;
  for (let index = targetIndex - 1; index >= 0; index--) {
    const line = lines[index]!;
    if (line.content.trim() === "") {
      crossedBlank = true;
      continue;
    }
    const lineIndent = listMarkerIndent(line.content);
    if (lineIndent == null) continue;
    return isListContinuation(target.content, lineIndent, crossedBlank)
      ? { index, indent: lineIndent }
      : null;
  }
  return null;
}

function adjacentOppositeChangedListMarker(
  lines: readonly DiffLine[],
  marker: ChangedListMarker,
): DiffLine | undefined {
  const target = lines[marker.index]!;
  if (target.type !== "add" && target.type !== "delete") return undefined;
  const oppositeType = target.type === "add" ? "delete" : "add";
  return (
    previousAdjacentOppositeChangedListMarker(lines, marker.index, marker.indent, oppositeType) ??
    nextAdjacentOppositeChangedListMarker(
      lines,
      changedListItemEndIndex(lines, marker.index, marker.indent),
      marker.indent,
      oppositeType,
    )
  );
}

function previousAdjacentOppositeChangedListMarker(
  lines: readonly DiffLine[],
  startIndex: number,
  targetIndent: number,
  oppositeType: DiffLine["type"],
): DiffLine | undefined {
  let crossedBlank = false;
  for (let index = startIndex - 1; index >= 0; index--) {
    const line = lines[index]!;
    if (line.content.trim() === "") {
      crossedBlank = true;
      continue;
    }
    if (line.type !== oppositeType) return undefined;
    const lineIndent = listMarkerIndent(line.content);
    if (lineIndent == null) {
      if (isListContinuation(line.content, targetIndent, crossedBlank)) continue;
      return undefined;
    }
    if (lineIndent < targetIndent) return undefined;
    if (lineIndent === targetIndent) return line;
    crossedBlank = false;
  }
  return undefined;
}

function nextAdjacentOppositeChangedListMarker(
  lines: readonly DiffLine[],
  startIndex: number,
  targetIndent: number,
  oppositeType: DiffLine["type"],
): DiffLine | undefined {
  let crossedBlank = false;
  for (let index = startIndex + 1; index < lines.length; index++) {
    const line = lines[index]!;
    if (line.content.trim() === "") {
      crossedBlank = true;
      continue;
    }
    if (line.type !== oppositeType) return undefined;
    const lineIndent = listMarkerIndent(line.content);
    if (lineIndent == null) {
      if (isListContinuation(line.content, targetIndent, crossedBlank)) continue;
      return undefined;
    }
    if (lineIndent < targetIndent) return undefined;
    if (lineIndent === targetIndent) return line;
    crossedBlank = false;
  }
  return undefined;
}

function changedListItemEndIndex(
  lines: readonly DiffLine[],
  markerIndex: number,
  targetIndent: number,
): number {
  const target = lines[markerIndex]!;
  let endIndex = markerIndex;
  let crossedBlank = false;
  for (let index = markerIndex + 1; index < lines.length; index++) {
    const line = lines[index]!;
    if (line.type !== target.type) return endIndex;
    if (line.content.trim() === "") {
      endIndex = index;
      crossedBlank = true;
      continue;
    }
    const lineIndent = listMarkerIndent(line.content);
    if (lineIndent != null) {
      if (lineIndent <= targetIndent) return endIndex;
      endIndex = index;
      crossedBlank = false;
      continue;
    }
    if (!isListContinuation(line.content, targetIndent, crossedBlank)) return endIndex;
    endIndex = index;
    crossedBlank = false;
  }
  return endIndex;
}

function comparableListMarkerLine(
  lines: readonly DiffLine[],
  targetIndex: number,
  targetIndent: number,
): DiffLine | undefined {
  return (
    previousComparableListMarkerLine(lines, targetIndex, targetIndent) ??
    nextComparableListMarkerLine(lines, targetIndex, targetIndent)
  );
}

function previousComparableListMarkerLine(
  lines: readonly DiffLine[],
  targetIndex: number,
  targetIndent: number,
): DiffLine | undefined {
  let crossedBlank = false;
  for (let index = targetIndex - 1; index >= 0; index--) {
    const line = lines[index]!;
    if (line.content.trim() === "") {
      crossedBlank = true;
      continue;
    }
    const lineIndent = listMarkerIndent(line.content);
    if (lineIndent == null) {
      if (isListContinuation(line.content, targetIndent, crossedBlank)) continue;
      return undefined;
    }
    if (lineIndent < targetIndent) return undefined;
    if (lineIndent === targetIndent && line.old_num != null && line.new_num != null) return line;
    crossedBlank = false;
  }
  return undefined;
}

function nextComparableListMarkerLine(
  lines: readonly DiffLine[],
  targetIndex: number,
  targetIndent: number,
): DiffLine | undefined {
  let crossedBlank = false;
  for (let index = targetIndex + 1; index < lines.length; index++) {
    const line = lines[index]!;
    if (line.content.trim() === "") {
      crossedBlank = true;
      continue;
    }
    const lineIndent = listMarkerIndent(line.content);
    if (lineIndent == null) {
      if (isListContinuation(line.content, targetIndent, crossedBlank)) continue;
      return undefined;
    }
    if (lineIndent < targetIndent) return undefined;
    if (lineIndent === targetIndent && line.old_num != null && line.new_num != null) return line;
    crossedBlank = false;
  }
  return undefined;
}

function isListContinuation(line: string, targetIndent: number, crossedBlank: boolean): boolean {
  const match = line.match(/^(\s*)/);
  const lineIndent = indentationWidth(match?.[1] ?? "");
  return lineIndent > targetIndent || (!crossedBlank && lineIndent === targetIndent);
}

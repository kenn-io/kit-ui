/**
 * Markdown rendering pipeline: marked (GFM) → shiki-highlighted code
 * fences → DOMPurify sanitization. Consolidated from Forge's
 * frontend/src/lib/api/docs/markdown.ts and agentsview's renderer; the app-specific
 * pieces those carried (issue/PR reference linking, bash-wrapper tags,
 * task list actions) stay app-side, injected through the
 * `extensions`, `tokenizer`, `codeFence`, and `perRender` options.
 *
 * Highlighting is dual-theme: shiki emits `--shiki-light`/`--shiki-dark`
 * per-token CSS variables (no baked colors) and the component styles
 * (CodeBlock, Markdown) switch on `html.dark`, so code follows the
 * kit-ui theme without re-rendering.
 *
 * Security model: rendered HTML is DOMPurify-sanitized, and inline `style`
 * attributes are stripped from it. Highlighted fences are sanitized on their
 * own, where only `--shiki-*` custom-property declarations with hex-color
 * values survive. The document pass sees an empty `<pre>` tagged with a
 * per-render nonce in place of each fence, and the fence goes in afterwards,
 * so a crafted document can't smuggle CSS through the highlighter's style
 * channel and a long fence is sanitized once instead of on every render.
 *
 * Strict Content Security Policies work too. Shiki uses its JavaScript
 * regex engine, so no WebAssembly compiles, and `applyShikiStyles`
 * re-applies the token colors through CSSOM after the markup is inserted,
 * because such a policy ignores `style` attributes parsed from markup.
 */

import DOMPurify from "dompurify";
import type { UponSanitizeAttributeHook } from "dompurify";
import {
  Marked,
  type RendererObject,
  type Token,
  type Tokens,
  type TokenizerAndRendererExtension,
  type TokenizerObject,
} from "marked";
import {
  createBundledHighlighter,
  createSingletonShorthands,
  type HighlighterGeneric,
} from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import { bundledLanguages, type BundledLanguage } from "shiki/langs";
import { bundledThemes, type BundledTheme } from "shiki/themes";

export type { RendererObject, TokenizerAndRendererExtension, Tokens };

const SHIKI_LIGHT_THEME = "github-light-default";
const SHIKI_DARK_THEME = "github-dark-default";
const SHIKI_THEMES = { light: SHIKI_LIGHT_THEME, dark: SHIKI_DARK_THEME } as const;
const SHIKI_PLAINTEXT_LANG = "text";
const SHIKI_GENERATED_ATTR = "data-kit-shiki";
const MARKDOWN_CACHE_MAX_SOURCE_CHARACTERS = 8 * 1024 * 1024;
// Highlighted HTML is many times longer than its source.
const FENCE_CACHE_MAX_SOURCE_CHARACTERS = 1024 * 1024;

// Highlighting budgets per document — beyond these, remaining fences
// render as escaped plain text instead of stalling the main thread or
// fetching endless grammar chunks.
export const SHIKI_MAX_HIGHLIGHTED_FENCES = 20;
export const SHIKI_MAX_DISTINCT_LANGUAGES = 8;
export const SHIKI_MAX_HIGHLIGHTED_BYTES = 100_000;

type Highlighter = HighlighterGeneric<BundledLanguage, BundledTheme>;

// Built from shiki/core rather than the "shiki" entry, whose default engine
// imports shiki/wasm. Bundlers emit that import as a chunk holding the
// Oniguruma binary as a large base64 string even when nothing loads it.
//
// WebAssembly needs 'wasm-unsafe-eval' in a page's script-src. The JavaScript
// engine needs nothing; `forgiving` skips the few grammar patterns it cannot
// translate instead of failing the language.
const { getSingletonHighlighter } = createSingletonShorthands(
  createBundledHighlighter<BundledLanguage, BundledTheme>({
    langs: bundledLanguages,
    themes: bundledThemes,
    engine: () => createJavaScriptRegexEngine({ forgiving: true }),
  }),
);

let shikiHighlighter: Highlighter | undefined;
let shikiHighlighterPromise: Promise<Highlighter> | undefined;
let shikiNonceFallbackCounter = 0;

function getShikiHighlighter(): Promise<Highlighter> {
  shikiHighlighterPromise ??= getSingletonHighlighter({
    themes: [SHIKI_LIGHT_THEME, SHIKI_DARK_THEME],
    langs: [],
  }).then(
    (highlighter) => {
      shikiHighlighter = highlighter;
      return highlighter;
    },
    (error: unknown) => {
      // Don't cache a rejection — a later render may retry (transient
      // network failure loading the theme chunks).
      shikiHighlighterPromise = undefined;
      throw error;
    },
  );
  return shikiHighlighterPromise;
}

/** First word of a fence info string, lowercased ("ts {1,3}" → "ts"). */
export function codeFenceLanguage(lang: string | undefined): string {
  return (lang ?? "").trim().split(/\s+/, 1)[0]?.toLowerCase() || SHIKI_PLAINTEXT_LANG;
}

/** Escape a string for embedding in HTML — safe for both text content
 * and (double- or single-quoted) attribute values, so `codeFence`
 * interceptors can use it anywhere they place fence text. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function plainCodeBlock(text: string): string {
  return `<pre><code>${escapeHtml(text)}</code></pre>`;
}

function shikiNonce(): string {
  const crypto = globalThis.crypto;
  if (crypto?.randomUUID) return crypto.randomUUID();
  if (crypto?.getRandomValues) {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  }
  return `${Date.now()}-${shikiNonceFallbackCounter++}`;
}

const SHIKI_STYLE_PROPERTY = /^--shiki-(?:light|dark)(?:-bg)?$/;
const SHIKI_STYLE_VALUE = /^#[0-9a-fA-F]{3,8}$/;

/** The `--shiki-*: #hex` declarations in a style attribute, which are the
 * only inline styles sanitization lets through. Shiki also emits font hints
 * such as `--shiki-light-font-weight:bold` beside a token's colors; those
 * and anything else are dropped, so the colors survive. Empty when nothing
 * is allowed. */
export function allowedShikiStyle(value: string): string {
  return value
    .split(";")
    .map((declaration) => declaration.trim())
    .filter((declaration) => {
      const separator = declaration.indexOf(":");
      if (separator <= 0) return false;
      const property = declaration.slice(0, separator).trim();
      const styleValue = declaration.slice(separator + 1).trim();
      return SHIKI_STYLE_PROPERTY.test(property) && SHIKI_STYLE_VALUE.test(styleValue);
    })
    .join(";");
}

/** Re-apply Shiki's token colors under `root` through CSSOM. A Content
 * Security Policy without 'unsafe-inline' in style-src ignores `style`
 * attributes parsed from markup but allows styles set through CSSOM. Only
 * declarations that `allowedShikiStyle` keeps are applied, so this cannot
 * widen what sanitization let through. Call it after inserting highlighted
 * markup; `Markdown` and `CodeBlock` do. */
export function applyShikiStyles(root: ParentNode): void {
  for (const block of root.querySelectorAll<HTMLElement>("pre.shiki[style]")) {
    // The policy allows the attributes, or an earlier call did this block.
    if (block.style.length > 0) continue;
    for (const element of [block, ...block.querySelectorAll<HTMLElement>("[style]")]) {
      const value = allowedShikiStyle(element.getAttribute("style") ?? "");
      if (value) element.style.cssText = value;
    }
  }
}

/** Least recently used entries, bounded by the total length of their keys. */
class SourceCache<V> {
  private entries = new Map<string, V>();
  private characters = 0;

  constructor(private readonly maxCharacters: number) {}

  get(source: string): V | undefined {
    const value = this.entries.get(source);
    if (value !== undefined) {
      this.entries.delete(source);
      this.entries.set(source, value);
    }
    return value;
  }

  has(source: string): boolean {
    return this.entries.has(source);
  }

  /** A source over the whole budget is left out, keeping the working set. */
  set(source: string, value: V): void {
    this.delete(source);
    if (source.length > this.maxCharacters) return;
    for (const oldest of this.entries.keys()) {
      if (this.characters + source.length <= this.maxCharacters) break;
      this.delete(oldest);
    }
    this.entries.set(source, value);
    this.characters += source.length;
  }

  delete(source: string): void {
    if (this.entries.delete(source)) this.characters -= source.length;
  }
}

function utf8ByteLength(value: string): number {
  let bytes = 0;
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 0x7f) bytes += 1;
    else if (code <= 0x7ff) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff && i + 1 < value.length) {
      const next = value.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4;
        i++;
      } else bytes += 3;
    } else bytes += 3;
  }
  return bytes;
}

interface CodeHighlightPlan {
  tokens: WeakSet<Tokens.Code>;
  languages: string[];
}

function isCodeToken(token: Tokens.Generic): token is Tokens.Code {
  return token.type === "code" && typeof token["text"] === "string";
}

/** Walk lexed tokens and pick which fences get highlighted within the
 * budgets (fence count, distinct languages, total bytes) — exported for
 * tests. */
export function codeHighlightPlan(
  marked: Marked,
  tokens: Tokens.Generic[],
  skip?: (code: string, lang: string) => boolean,
): CodeHighlightPlan {
  const highlightedTokens = new WeakSet<Tokens.Code>();
  const languages = new Set<string>();
  let highlightedFences = 0;
  let highlightedBytes = 0;

  marked.walkTokens(tokens, (token) => {
    if (!isCodeToken(token)) return;
    const lang = codeFenceLanguage(token.lang);
    // Plaintext fences carry no syntax colors, so skip them instead of
    // spending the highlighted-fence or byte budgets on them.
    if (lang === SHIKI_PLAINTEXT_LANG) return;
    if (skip?.(token.text, lang)) return;
    if (highlightedFences >= SHIKI_MAX_HIGHLIGHTED_FENCES) return;

    const textBytes = utf8ByteLength(token.text);
    if (highlightedBytes + textBytes > SHIKI_MAX_HIGHLIGHTED_BYTES) return;

    if (!languages.has(lang) && languages.size >= SHIKI_MAX_DISTINCT_LANGUAGES) {
      return;
    }

    highlightedTokens.add(token);
    highlightedFences++;
    highlightedBytes += textBytes;
    languages.add(lang);
  });

  return { tokens: highlightedTokens, languages: [...languages] };
}

/** Returns `true` when every bundled language in `languages` loaded cleanly,
 * or `false` when highlighter/grammar loading failed and a later render should
 * retry instead of reusing a plain-text cached render. */
async function loadCodeFenceLanguages(languages: string[]): Promise<boolean> {
  if (languages.length === 0) return true;
  let highlighter: Highlighter;
  try {
    highlighter = shikiHighlighter ?? (await getShikiHighlighter());
  } catch {
    // Highlighter init failed (offline, failed theme chunk) — the render
    // proceeds with every fence as escaped plain text.
    return false;
  }
  let complete = true;
  for (const lang of languages) {
    if (lang === SHIKI_PLAINTEXT_LANG) continue;
    let resolved = lang;
    try {
      resolved = highlighter.resolveLangAlias(lang);
      if (highlighter.getLoadedLanguages().includes(resolved)) continue;
      await highlighter.loadLanguage(lang as BundledLanguage);
    } catch {
      // Unknown fence info strings permanently render as plain text; a load
      // error on a bundled language means its grammar chunk failed to load.
      if (Object.hasOwn(bundledLanguages, lang) || Object.hasOwn(bundledLanguages, resolved)) {
        complete = false;
      }
    }
  }
  return complete;
}

/**
 * Highlight one code block (dual-theme, budgeted) for direct component
 * use (CodeBlock). Resolves to the shiki `<pre class="shiki">…` HTML, or
 * null for unknown languages / over-budget content — callers fall back
 * to escaped plain text. The HTML is sanitized, so it is safe for `{@html}`.
 */
export async function highlightCode(code: string, lang: string): Promise<string | null> {
  const language = codeFenceLanguage(lang);
  if (language === SHIKI_PLAINTEXT_LANG) return null;
  if (utf8ByteLength(code) > SHIKI_MAX_HIGHLIGHTED_BYTES) return null;
  // Never rejects: highlighter/theme init failures (offline, failed
  // chunk) degrade to the caller's plain rendering, same as unknown
  // languages.
  try {
    const highlighter = await getShikiHighlighter();
    const resolved = highlighter.resolveLangAlias(language);
    if (!highlighter.getLoadedLanguages().includes(resolved)) {
      await highlighter.loadLanguage(language as BundledLanguage);
    }
    return highlightedFence(highlighter, code, language);
  } catch {
    return null;
  }
}

const fenceCache = new SourceCache<string>(FENCE_CACHE_MAX_SOURCE_CHARACTERS);

/** Sanitized shiki HTML for one fence whose grammar is loaded. Highlighting
 * is the slowest step of a render, and a document that streams in repeats its
 * finished fences on every update. */
function highlightedFence(highlighter: Highlighter, code: string, lang: string): string {
  const key = `${lang}\n${code}`;
  let html = fenceCache.get(key);
  if (html === undefined) {
    html = sanitizeFence(
      highlighter.codeToHtml(code, { lang, themes: SHIKI_THEMES, defaultColor: false }),
    );
    fenceCache.set(key, html);
  }
  return html;
}

/** GitHub alert kinds: a blockquote whose first line is `[!NOTE]`,
 * `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, or `[!CAUTION]`. */
export type MarkdownAlertKind = "note" | "tip" | "important" | "warning" | "caution";

export const DEFAULT_MARKDOWN_ALERT_LABELS: Record<MarkdownAlertKind, string> = {
  note: "Note",
  tip: "Tip",
  important: "Important",
  warning: "Warning",
  caution: "Caution",
};

/*! @license GitHub's alert icons: the 16px info, light-bulb, report, alert,
 * and stop paths from Octicons.
 *
 * MIT License
 *
 * Copyright (c) 2026 GitHub Inc.
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
const MARKDOWN_ALERT_ICONS: Record<MarkdownAlertKind, string> = {
  note: "M0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8Zm8-6.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM6.5 7.75A.75.75 0 0 1 7.25 7h1a.75.75 0 0 1 .75.75v2.75h.25a.75.75 0 0 1 0 1.5h-2a.75.75 0 0 1 0-1.5h.25v-2h-.25a.75.75 0 0 1-.75-.75ZM8 6a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z",
  tip: "M8 1.5c-2.363 0-4 1.69-4 3.75 0 .984.424 1.625.984 2.304l.214.253c.223.264.47.556.673.848.284.411.537.896.621 1.49a.75.75 0 0 1-1.484.211c-.04-.282-.163-.547-.37-.847a8.456 8.456 0 0 0-.542-.68c-.084-.1-.173-.205-.268-.32C3.201 7.75 2.5 6.766 2.5 5.25 2.5 2.31 4.863 0 8 0s5.5 2.31 5.5 5.25c0 1.516-.701 2.5-1.328 3.259-.095.115-.184.22-.268.319-.207.245-.383.453-.541.681-.208.3-.33.565-.37.847a.751.751 0 0 1-1.485-.212c.084-.593.337-1.078.621-1.489.203-.292.45-.584.673-.848.075-.088.147-.173.213-.253.561-.679.985-1.32.985-2.304 0-2.06-1.637-3.75-4-3.75ZM5.75 12h4.5a.75.75 0 0 1 0 1.5h-4.5a.75.75 0 0 1 0-1.5ZM6 15.25a.75.75 0 0 1 .75-.75h2.5a.75.75 0 0 1 0 1.5h-2.5a.75.75 0 0 1-.75-.75Z",
  important:
    "M0 1.75C0 .784.784 0 1.75 0h12.5C15.216 0 16 .784 16 1.75v9.5A1.75 1.75 0 0 1 14.25 13H8.06l-2.573 2.573A1.458 1.458 0 0 1 3 14.543V13H1.75A1.75 1.75 0 0 1 0 11.25Zm1.75-.25a.25.25 0 0 0-.25.25v9.5c0 .138.112.25.25.25h2a.75.75 0 0 1 .75.75v2.19l2.72-2.72a.749.749 0 0 1 .53-.22h6.5a.25.25 0 0 0 .25-.25v-9.5a.25.25 0 0 0-.25-.25Zm7 2.25v2.5a.75.75 0 0 1-1.5 0v-2.5a.75.75 0 0 1 1.5 0ZM9 9a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z",
  warning:
    "M6.457 1.047c.659-1.234 2.427-1.234 3.086 0l6.082 11.378A1.75 1.75 0 0 1 14.082 15H1.918a1.75 1.75 0 0 1-1.543-2.575Zm1.763.707a.25.25 0 0 0-.44 0L1.698 13.132a.25.25 0 0 0 .22.368h12.164a.25.25 0 0 0 .22-.368Zm.53 3.996v2.5a.75.75 0 0 1-1.5 0v-2.5a.75.75 0 0 1 1.5 0ZM9 11a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z",
  caution:
    "M4.47.22A.749.749 0 0 1 5 0h6c.199 0 .389.079.53.22l4.25 4.25c.141.14.22.331.22.53v6a.749.749 0 0 1-.22.53l-4.25 4.25A.749.749 0 0 1 11 16H5a.749.749 0 0 1-.53-.22L.22 11.53A.749.749 0 0 1 0 11V5c0-.199.079-.389.22-.53Zm.84 1.28L1.5 5.31v5.38l3.81 3.81h5.38l3.81-3.81V5.31L10.69 1.5ZM8 4a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 8 4Zm0 8a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z",
};

// The marker must sit alone on the blockquote's first line, as on GitHub;
// `> [!NOTE] text` stays an ordinary quote.
const MARKDOWN_ALERT_MARKER = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*(?:\n|$)/i;

type AlertBlockquote = Tokens.Blockquote & { kitAlert?: MarkdownAlertKind };

/** Turn top-level alert blockquotes into alert tokens: tag the kind and
 * drop the marker. GitHub renders alerts only at the top level, so quotes
 * nested in lists or other quotes are left alone. The marker is cut from
 * the already-lexed inline tokens rather than re-lexing the paragraph, so
 * reference links resolved against the whole document keep working.
 * Exported for tests. */
export function applyMarkdownAlerts(tokens: Token[]): void {
  for (const token of tokens) {
    if (token.type !== "blockquote") continue;
    const quote = token as AlertBlockquote;
    const first = quote.tokens[0];
    if (first?.type !== "paragraph") continue;
    const match = MARKDOWN_ALERT_MARKER.exec(first.raw);
    if (!match) continue;
    const paragraph = first as Tokens.Paragraph;
    const lead = paragraph.tokens[0];
    const marker = `[!${match[1]}]`;
    if (
      lead?.type !== "text" ||
      lead.raw.slice(0, marker.length).toUpperCase() !== marker.toUpperCase()
    ) {
      continue;
    }
    quote.kitAlert = match[1]!.toLowerCase() as MarkdownAlertKind;
    // With `breaks`, the marker line ends in its own `br` token; without,
    // the newline is part of the lead text.
    const rest = lead.raw.slice(marker.length).replace(/^[ \t]*\n?/, "");
    if (rest) {
      lead.raw = rest;
      (lead as Tokens.Text).text = rest;
    } else {
      paragraph.tokens.shift();
      if (paragraph.tokens[0]?.type === "br") paragraph.tokens.shift();
    }
    paragraph.raw = paragraph.raw.slice(match[0].length);
    paragraph.text = paragraph.text.replace(MARKDOWN_ALERT_MARKER, "");
    if (paragraph.tokens.length === 0) quote.tokens.shift();
  }
}

// A missing, undefined, or blank override keeps the English default, so a
// partial label map can never leave an alert without a title.
function alertLabel(
  labels: MarkdownRendererOptions["alertLabels"],
  kind: MarkdownAlertKind,
): string {
  return labels?.[kind]?.trim() || DEFAULT_MARKDOWN_ALERT_LABELS[kind];
}

/** The `blockquote` renderer that draws tokens `applyMarkdownAlerts` marked
 * as alerts. It returns false for any other quote. */
export function markdownAlertRenderer(
  labels?: MarkdownRendererOptions["alertLabels"],
): RendererObject {
  return {
    blockquote(token) {
      const kind = (token as AlertBlockquote).kitAlert;
      if (!kind) return false;
      return (
        `<div class="kit-markdown-alert kit-markdown-alert--${kind}" role="note">` +
        `<p class="kit-markdown-alert__title">` +
        `<svg class="kit-markdown-alert__icon" viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true">` +
        `<path d="${MARKDOWN_ALERT_ICONS[kind]}"></path></svg>` +
        `${escapeHtml(alertLabel(labels, kind))}</p>\n` +
        `${this.parser.parse(token.tokens)}</div>\n`
      );
    },
  };
}

/** The `data-task-index` attribute for an element an app draws itself, such
 * as a drag handle. Call it from a `perRender` renderer override.
 * Sanitization drops any `data-task-index` not written by this or
 * `markdownCheckboxHtml`, so source HTML can't pose as a task. */
export function markdownTaskIndexAttribute(taskIndex: number): string {
  return `data-task-index="${renderState.nonce}:${taskIndex}"`;
}

/** The `.kit-checkbox` markup rendered for a task list item. With a
 * `taskIndex` the box is clickable and carries it as `data-task-index`, for
 * the app to handle; without one the box is disabled. */
export function markdownCheckboxHtml(checked: boolean, taskIndex?: number): string {
  const readOnly = taskIndex === undefined;
  return (
    `<label class="kit-checkbox kit-checkbox--task${readOnly ? " kit-checkbox--disabled" : ""}">` +
    `<input class="kit-checkbox__input" type="checkbox" aria-label="Task"${checked ? " checked" : ""}` +
    `${readOnly ? " disabled" : ` ${markdownTaskIndexAttribute(taskIndex)}`}>` +
    `<span class="kit-checkbox__box" aria-hidden="true">` +
    `<svg class="kit-checkbox__glyph kit-checkbox__glyph--check" viewBox="0 0 16 16" fill="none">` +
    `<path d="M4 8.5l2.6 2.6L12 5.4"></path></svg></span></label>`
  );
}

/** Every token of `raw`, nested ones included, in document order, for reading
 * source text such as task lines. */
export function lexMarkdown(raw: string): Tokens.Generic[] {
  const marked = new Marked({ gfm: true });
  const tokens: Tokens.Generic[] = [];
  void marked.walkTokens(marked.lexer(raw), (token) => {
    tokens.push(token as Tokens.Generic);
  });
  return tokens;
}

/** Overrides and state for one rendered document. */
export interface MarkdownPerRender {
  /** Marked renderer overrides, applied over kit-ui's own; return false to
   * fall back to them. Output is still sanitized. */
  renderer?: RendererObject;
  extensions?: TokenizerAndRendererExtension[];
  /** Change the sanitized document in place; `renderBlocks` calls it once per
   * block. What it writes isn't sanitized again, so the app owns any URL or
   * markup it sets. */
  afterSanitize?: (root: HTMLElement) => void;
}

export interface MarkdownRendererOptions {
  /** Turn source newlines into hard breaks (default true). Set false
   * for standard Markdown soft breaks in prose. */
  breaks?: boolean;
  /** Custom marked tokenizer/renderer extensions — the injection point
   * for app-specific syntax (issue references, wrapper tags). */
  extensions?: TokenizerAndRendererExtension[];
  /** Built-in marked tokenizer overrides (paragraph, html, etc.). Use
   * method syntax for Marked's native `this` context; return false to
   * fall back to the built-in tokenizer (undefined skips it). Output
   * is still sanitized.
   * Callback errors reject `render` or throw from `renderSync`. */
  tokenizer?: TokenizerObject;
  /** Intercept specific fences (mermaid diagrams, custom viewers):
   * return HTML for the block or undefined to fall through to
   * highlighting. Contract: the returned string is markup, so the
   * interceptor MUST escape the user-authored fence text itself (use
   * `escapeHtml`) — sanitization strips dangerous nodes but cannot know
   * that `<img>` in a fence was meant as source text. Must be pure and
   * deterministic: it's called once during highlight planning and once
   * during rendering. */
  codeFence?: (code: string, lang: string) => string | undefined;
  /** Extra attributes sanitization should keep (e.g. `data-*` attributes
   * your extensions emit). `target` is always allowed. */
  allowedAttributes?: string[];
  /** Render GitHub alert blockquotes (`> [!NOTE]`) as toned callouts
   * (default true). Set false to keep them as plain quotes. */
  alerts?: boolean;
  /** Visible alert titles, for localization. Missing kinds keep the
   * English default. */
  alertLabels?: Partial<Record<MarkdownAlertKind, string>>;
  /** Called once per rendered document, so the overrides it returns can keep
   * state such as a task counter. Renders are cached by source, so the result
   * must depend only on the source and on what is fixed for this renderer. */
  perRender?: () => MarkdownPerRender;
}

export interface RenderedMarkdownBlock {
  key: string;
  startLine: number;
  endLine: number;
  html: string;
}

export interface MarkdownRenderer {
  /** Render with shiki-highlighted fences (loads grammars on demand). */
  render(raw: string): Promise<string>;
  /** Render synchronously. Fences are highlighted only when their
   * grammar is already loaded from an earlier `render`; otherwise they
   * fall back to escaped plain text. */
  renderSync(raw: string): string;
}

export interface MarkdownBlockRenderer {
  /** Render synchronously into top-level blocks tagged with 1-based source
   * line ranges (used by `buildMarkdownRichPreview`). Fences stay plain so
   * output never depends on prior async grammar loads. */
  renderBlocks(raw: string): RenderedMarkdownBlock[];
  /** Extract reference link definition lines (`[id]: url`) from `raw` so
   * sliced subsets of a document can resolve references accurately. */
  extractDefinitionLines(raw: string): string[];
}

export const CUSTOM_CODE_FENCE_ATTR = "data-kit-code-fence";
const CUSTOM_CODE_FENCE_SLOT_ATTR = "data-kit-code-fence-slot";

// Per-render state for the code renderer. Marked parses synchronously on
// a single thread, so a module-level slot is safe.
let renderState: {
  highlightedCodeTokens: WeakSet<Tokens.Code> | undefined;
  nonce: string;
  /** Sanitized HTML of each highlighted fence, by placeholder number. */
  fences: string[];
  codeFence: MarkdownRendererOptions["codeFence"];
  markCustomFences: boolean;
} = {
  highlightedCodeTokens: undefined,
  nonce: "",
  fences: [],
  codeFence: undefined,
  markCustomFences: false,
};

const codeRenderer: RendererObject = {
  checkbox(token: Tokens.Checkbox): string {
    return markdownCheckboxHtml(token.checked);
  },
  code(token: Tokens.Code): string {
    const lang = codeFenceLanguage(token.lang);
    const intercepted = renderState.codeFence?.(token.text, lang);
    if (intercepted !== undefined) {
      return renderState.markCustomFences
        ? `<div ${CUSTOM_CODE_FENCE_SLOT_ATTR}="${renderState.nonce}">${intercepted}</div>`
        : intercepted;
    }
    if (!shikiHighlighter || !renderState.highlightedCodeTokens?.has(token)) {
      return plainCodeBlock(token.text);
    }
    try {
      const fence = highlightedFence(shikiHighlighter, token.text, lang);
      const id = `${renderState.nonce}:${renderState.fences.push(fence) - 1}`;
      return `<pre ${SHIKI_GENERATED_ATTR}="${id}"></pre>`;
    } catch {
      return plainCodeBlock(token.text);
    }
  },
};

const shikiStyleSanitizer: UponSanitizeAttributeHook = (_node, data) => {
  if (data.attrName !== "style") return;
  const allowed = allowedShikiStyle(data.attrValue);
  if (allowed) data.attrValue = allowed;
  else data.keepAttr = false;
};

// Only task numbers written during this render carry its nonce. This reads
// nothing from the element, whose methods a form's inputs can shadow.
const taskIndexSanitizer: UponSanitizeAttributeHook = (_node, data) => {
  if (data.attrName !== "data-task-index") return;
  const prefix = `${renderState.nonce}:`;
  if (data.attrValue.startsWith(prefix)) data.attrValue = data.attrValue.slice(prefix.length);
  else data.keepAttr = false;
};

function sanitizeFence(html: string): string {
  DOMPurify.addHook("uponSanitizeAttribute", shikiStyleSanitizer);
  try {
    return DOMPurify.sanitize(html);
  } finally {
    DOMPurify.removeHook("uponSanitizeAttribute", shikiStyleSanitizer);
  }
}

// Any element that keeps a target (e.g. target="_blank" emitted by an
// extension) must not leak an opener reference to the linked page.
export function hardenMarkdownLinkRel(node: Element): void {
  if (node.tagName === "A" && node.hasAttribute("target")) {
    node.setAttribute("rel", "noopener noreferrer");
  }
}

// Serialized HTML escapes `<` in text and `"` in attributes, so this matches
// only real elements. Sharing a `g`-flagged regex is safe with replaceAll:
// Symbol.replace resets lastIndex before matching.
const FENCE_PLACEHOLDER = new RegExp(`<pre ${SHIKI_GENERATED_ATTR}="([^":]*):(\\d+)"></pre>`, "g");
const SHIKI_GENERATED_ATTR_STRIPPER = new RegExp(`\\s${SHIKI_GENERATED_ATTR}="[^"]*"`, "g");

export const allowKennLinkAttribute: UponSanitizeAttributeHook = (node, data) => {
  if (
    node.tagName === "A" &&
    data.attrName === "href" &&
    /^kenn:\/\/[a-z0-9]/i.test(data.attrValue)
  ) {
    data.forceKeepAttr = true;
  }
};

/** Filter an app-supplied `allowedAttributes` list to inert `data-*` names.
 * Shared by `createMarkdownRenderer` and `markdown-diff` so sanitization rules
 * never diverge. */
const RESERVED_INTERNAL_DATA_ATTRS = new Set([
  SHIKI_GENERATED_ATTR,
  CUSTOM_CODE_FENCE_ATTR,
  CUSTOM_CODE_FENCE_SLOT_ATTR,
]);

export function filterAllowedDataAttributes(
  names: readonly string[] | undefined,
  logPrefix = "[kit-ui markdown]",
): string[] {
  return (names ?? []).filter((name) => {
    const normalized = name.toLowerCase();
    if (/^data-[\w-]+$/.test(name) && !RESERVED_INTERNAL_DATA_ATTRS.has(normalized)) return true;
    console.warn(
      `${logPrefix} ignoring allowedAttributes entry "${name}" — only non-reserved data-* attributes may be allowlisted`,
    );
    return false;
  });
}

// <style> elements pass DOMPurify defaults but would let untrusted markdown
// inject document-wide CSS, and so would style attributes for their own element.
const markdownPolicy = { FORBID_TAGS: ["style"], FORBID_ATTR: ["style", CUSTOM_CODE_FENCE_ATTR] };

// Scan whole HTML blocks. Consume unfinished declarations and comments to
// the end so each nested opener doesn't rescan the rest of the block.
// Browsers allow adjacent attributes after a quoted value.
const htmlTag =
  /<!--(?:-?>|[\s\S]*?(?:-->|$))|<\?[\s\S]*?(?:\?>|$)|<![a-z][\s\S]*?(?:>|$)|<!\[CDATA\[[\s\S]*?(?:\]\]>|$)|<\/[a-z][\w:-]*\s*>|<(script|style|iframe|noscript|noembed|noframes|title|xmp)(?=[\s/>])(?:"[^"]*"|'[^']*'|[^"'<>])*>[\s\S]*?(?=<\/\1[\s/>]|$)|<[a-z][\w-]*(?=[\s/>])(?:"[^"]*"|'[^']*'|[^"'<>])*>|</gi;

// Leave closed blocks intact so DOMPurify drops their contents with them.
const hiddenBlocks = new Set([
  "script",
  "style",
  "iframe",
  "noscript",
  "noembed",
  "noframes",
  "title",
  "xmp",
]);

/** Turn unsupported and unmatched HTML tags in `tokens`, lexed by `marked`,
 * into literal text, so `<ref>` shows as typed. Browser-only. */
export function keepLiteralTags(marked: Marked, tokens: Token[]): void {
  const kinds = new Map<string, "void" | "paired" | "literal">();
  const open = new Map<string, [spelling: string, index: number][]>();
  const keep = new Set<number>();
  const relevant: Token[] = [];
  void marked.walkTokens(tokens, (token) => {
    if (token.type === "html" || token.type === "text" || token.type === "link")
      relevant.push(token);
  });

  let index = 0;
  for (const token of relevant) {
    if (token.type !== "html" || typeof token.text !== "string") continue;
    for (const [tag] of token.text.matchAll(htmlTag)) {
      index++;
      const rawName = /^<\/?([\w-]+)/.exec(tag)?.[1];
      if (!rawName) {
        if (tag.startsWith("<!--") && tag.endsWith("-->")) keep.add(index);
        continue;
      }
      const name = rawName.toLowerCase();
      let kind = kinds.get(name);
      if (!kind) {
        const element =
          name === "svg"
            ? document.createElementNS("http://www.w3.org/2000/svg", name)
            : name === "math"
              ? document.createElementNS("http://www.w3.org/1998/Math/MathML", name)
              : document.createElement(name);
        kind =
          !hiddenBlocks.has(name) && !DOMPurify.sanitize(element, markdownPolicy)
            ? "literal"
            : element.outerHTML.includes("</")
              ? "paired"
              : "void";
        kinds.set(name, kind);
      }
      if (kind === "literal") continue;
      if (kind === "void") {
        if (
          name === "br" ||
          (!tag.startsWith("</") && (name === "hr" || name === "wbr" || tag.includes("=")))
        )
          keep.add(index);
      } else if (tag.startsWith("</")) {
        // Prefer the opener spelled like the closer, so `<b>Promise<B></b>`
        // leaves `<B>` as text; otherwise take the newest in any case.
        const stack = open.get(name) ?? [];
        let same = stack.length - 1;
        while (same >= 0 && stack[same]?.[0] !== rawName) same--;
        const [start] = stack.splice(same, 1);
        if (start) keep.add(start[1]).add(index);
      } else {
        const stack = open.get(name) ?? [];
        if (!stack.length || !hiddenBlocks.has(name)) stack.push([rawName, index]);
        open.set(name, stack);
      }
    }
  }
  // Pair across block boundaries before changing any token.
  index = 0;
  let foreign = 0;
  let verbatim = 0;
  for (const token of relevant) {
    if (token.type === "html" && typeof token.text === "string") {
      token.text = token.text.replace(htmlTag, (tag: string) => {
        if (!keep.has(++index)) return foreign ? tag : escapeHtml(tag);
        const delta = tag.startsWith("</") ? -1 : 1;
        if (/^<\/?(?:svg|math)(?=[\s/>])/i.test(tag)) foreign += delta;
        if (/^<\/?(?:pre|code|kbd)(?=[\s/>])/i.test(tag)) verbatim += delta;
        return tag;
      });
    } else if (
      verbatim &&
      token.type === "link" &&
      token.raw === token.href &&
      /^kenn:\/\//i.test(token.raw)
    ) {
      Object.assign(token, { type: "text", tokens: undefined });
    } else if (!verbatim && token.type === "text" && token.escaped && token.text === token.raw) {
      // An unmatched raw opener leaves Marked in raw mode even in later paragraphs.
      token.escaped = false;
    }
  }
}

function sanitizeMarkdownHtml(
  html: string,
  allowedAttributes: string[],
  { afterSanitize }: MarkdownPerRender = {},
): string {
  DOMPurify.addHook("uponSanitizeAttribute", allowKennLinkAttribute);
  DOMPurify.addHook("uponSanitizeAttribute", taskIndexSanitizer);
  DOMPurify.addHook("afterSanitizeAttributes", hardenMarkdownLinkRel);
  let root: Element | null;
  try {
    root = DOMPurify.sanitize(html, {
      ...markdownPolicy,
      ADD_ATTR: [
        "target",
        "rel",
        SHIKI_GENERATED_ATTR,
        CUSTOM_CODE_FENCE_SLOT_ATTR,
        ...allowedAttributes,
      ],
      RETURN_DOM: true,
    });
  } finally {
    DOMPurify.removeHook("uponSanitizeAttribute", allowKennLinkAttribute);
    DOMPurify.removeHook("uponSanitizeAttribute", taskIndexSanitizer);
    DOMPurify.removeHook("afterSanitizeAttributes", hardenMarkdownLinkRel);
  }
  if (!(root instanceof HTMLElement)) {
    throw new Error("DOMPurify returned a non-element document root");
  }
  const { nonce, fences } = renderState;
  for (const slot of Array.from(root.querySelectorAll(`[${CUSTOM_CODE_FENCE_SLOT_ATTR}]`))) {
    if (slot.getAttribute(CUSTOM_CODE_FENCE_SLOT_ATTR) === nonce) {
      for (const child of Array.from(slot.children)) {
        child.setAttribute(CUSTOM_CODE_FENCE_ATTR, "");
      }
      slot.replaceWith(...Array.from(slot.childNodes));
    } else {
      slot.removeAttribute(CUSTOM_CODE_FENCE_SLOT_ATTR);
    }
  }
  if (afterSanitize) {
    // The app's code sees the fences as they will show, not their markers.
    for (const marker of root.querySelectorAll(`pre[${SHIKI_GENERATED_ATTR}^="${nonce}:"]`)) {
      const index = marker.getAttribute(SHIKI_GENERATED_ATTR)!.slice(nonce.length + 1);
      marker.outerHTML = fences[Number(index)] ?? "";
    }
    afterSanitize(root);
  }
  return insertFences(root.innerHTML, nonce, fences);
}

/** Put the highlighted fences where the sanitized document marks them, and
 * drop any marker the document's author wrote. */
function insertFences(html: string, nonce: string, fences: string[]): string {
  if (!html.includes(SHIKI_GENERATED_ATTR)) return html;
  return html
    .replaceAll(SHIKI_GENERATED_ATTR_STRIPPER, (marker) => (marker.includes(nonce) ? marker : ""))
    .replaceAll(FENCE_PLACEHOLDER, (_placeholder, _nonce, index) => fences[Number(index)] ?? "");
}

function visibleTokenLineCount(raw: string): number {
  if (!raw) return 0;
  const visibleRaw = raw.endsWith("\n") ? raw.slice(0, -1) : raw;
  if (!visibleRaw) return 0;
  return visibleRaw.split("\n").length;
}

function tokenLineBreakCount(raw: string): number {
  return raw.match(/\n/g)?.length ?? 0;
}

function tokenRendersVisibleBlock(token: Tokens.Generic): boolean {
  return token.type !== "space" && token.type !== "def";
}

function detailsDepthDelta(token: Tokens.Generic): number {
  if (token.type !== "html") return 0;
  let depth = 0;
  for (const match of token.raw.matchAll(/<\/?details\b[^>]*>/gi)) {
    depth += match[0].startsWith("</") ? -1 : 1;
  }
  return depth;
}

function opensDetailsBlock(token: Tokens.Generic): boolean {
  return detailsDepthDelta(token) > 0;
}

function tokenRaw(tokens: Tokens.Generic[]): string {
  return tokens.map((token) => token.raw).join("");
}

const KENN_TRAILING_PUNCTUATION = "].,!?;:'\"*~";
const KENN_CHAR_REF = /&(?:amp;)*(?:#\d{1,7}|#x[\da-f]{1,6}|[a-z][a-z\d]{1,31});/gi;

/** Length of the address once trailing punctuation is trimmed. A character
 * reference's closing `;` is kept; only the last reference can end the address
 * because it begins with `&`, which is never trimmed. */
function kennTrimmedLength(address: string): number {
  let refEnd = -1;
  for (const m of address.matchAll(KENN_CHAR_REF)) refEnd = m.index + m[0].length;
  let unmatched = 0;
  for (const c of address) unmatched += c === ")" ? 1 : c === "(" ? -1 : 0;
  let end = address.length;
  for (;;) {
    const c = address[end - 1]!;
    if (c === ")" && unmatched > 0) unmatched--;
    else if (!KENN_TRAILING_PUNCTUATION.includes(c) || end === refEnd) break;
    end--;
  }
  return end;
}

const kennAddressLink: TokenizerAndRendererExtension = {
  name: "kennAddressLink",
  level: "inline",
  start(src) {
    return src.search(/kenn:\/\//i);
  },
  tokenizer(src, tokens) {
    if (this.lexer.state.inLink) return;
    if (/[\p{L}\p{N}_.+-]$/u.test(tokens.at(-1)?.raw ?? "")) return;
    const address = /^kenn:\/\/[a-z0-9][^\s<`[\\]*/i.exec(src)?.[0];
    if (!address) return;
    const raw = address.slice(0, kennTrimmedLength(address));
    return { type: "link", raw, href: raw, text: raw, tokens: [{ type: "text", raw, text: raw }] };
  },
};

/** Build a renderer with app-specific options. Create one per app (or
 * per distinct option set) and reuse it — each instance owns a Marked
 * instance and an LRU render cache bounded by 8 * 1024 * 1024 source
 * characters, measured by string.length in UTF-16 code units. */
export function createMarkdownRenderer(
  options: MarkdownRendererOptions = {},
): MarkdownRenderer & MarkdownBlockRenderer {
  const alerts = options.alerts ?? true;

  function buildMarked({ renderer, extensions }: MarkdownPerRender = {}): Marked {
    const marked = new Marked({ gfm: true, breaks: options.breaks ?? true });
    marked.use({ extensions: [kennAddressLink] });
    if (options.extensions?.length) {
      marked.use({ extensions: options.extensions });
    }
    if (options.tokenizer === undefined) {
      marked.use({ renderer: codeRenderer });
    } else {
      marked.use({ tokenizer: options.tokenizer, renderer: codeRenderer });
    }
    if (alerts) {
      marked.use({
        renderer: markdownAlertRenderer(options.alertLabels),
      });
    }
    if (extensions?.length) marked.use({ extensions });
    if (renderer) marked.use({ renderer });
    return marked;
  }

  const sharedMarked = buildMarked();
  // Enforce the documented constraint: only inert data-* attributes may
  // widen the sanitizer. URL-bearing or style attributes here would
  // reopen exactly the holes sanitization exists to close.
  const allowedAttributes = filterAllowedDataAttributes(options.allowedAttributes);
  const cache = new SourceCache<Promise<string>>(MARKDOWN_CACHE_MAX_SOURCE_CHARACTERS);
  let latestSource = "";

  function lexDocument(raw: string) {
    if (typeof window === "undefined") {
      // DOMPurify needs a DOM and unsanitized output must never escape —
      // fail loudly instead of returning unsafe HTML in SSR/tests.
      throw new Error(
        "kit-ui markdown rendering is browser-only (DOMPurify needs a DOM); render on the client",
      );
    }
    const perRender = options.perRender?.();
    const marked =
      perRender?.renderer || perRender?.extensions ? buildMarked(perRender) : sharedMarked;
    const tokens = marked.lexer(raw) as Tokens.Generic[];
    if (alerts) applyMarkdownAlerts(tokens);
    keepLiteralTags(marked, tokens);
    return { marked, perRender, tokens };
  }

  function renderTokens(
    { marked, perRender }: ReturnType<typeof lexDocument>,
    tokens: Tokens.Generic[],
    highlightedCodeTokens?: WeakSet<Tokens.Code>,
    markCustomFences = false,
  ): string {
    renderState = {
      highlightedCodeTokens,
      nonce: shikiNonce(),
      fences: [],
      codeFence: options.codeFence,
      markCustomFences,
    };
    return sanitizeMarkdownHtml(marked.parser(tokens) as string, allowedAttributes, perRender);
  }

  return {
    async render(raw: string): Promise<string> {
      if (!raw) return "";
      const cached = cache.get(raw);
      if (cached !== undefined) return cached;
      let complete = true;
      const html = (async () => {
        const doc = lexDocument(raw);
        const skip = options.codeFence
          ? (code: string, lang: string) => options.codeFence!(code, lang) !== undefined
          : undefined;
        const plan = codeHighlightPlan(doc.marked, doc.tokens, skip);
        complete = await loadCodeFenceLanguages(plan.languages);
        return renderTokens(doc, doc.tokens, plan.tokens);
      })();
      // A document that streams in replaces its previous state, which would
      // otherwise fill the cache with copies nobody asks for again.
      if (latestSource && raw.startsWith(latestSource)) cache.delete(latestSource);
      cache.set(raw, html);
      latestSource = cache.has(raw) ? raw : "";
      void html.then(
        () => {
          // Don't retain a document whose highlighter or grammar download failed
          // so a subsequent render retries coloring it.
          if (!complete && cache.get(raw) === html) {
            cache.delete(raw);
            if (latestSource === raw) latestSource = "";
          }
        },
        () => {
          // An evicted render may fail after the same source was cached again.
          if (cache.get(raw) === html) {
            cache.delete(raw);
            if (latestSource === raw) latestSource = "";
          }
        },
      );
      return html;
    },

    renderSync(raw: string): string {
      if (!raw) return "";
      const doc = lexDocument(raw);
      const skip = options.codeFence
        ? (code: string, lang: string) => options.codeFence!(code, lang) !== undefined
        : undefined;
      const plan = shikiHighlighter ? codeHighlightPlan(doc.marked, doc.tokens, skip) : undefined;
      return renderTokens(doc, doc.tokens, plan?.tokens);
    },

    renderBlocks(raw: string): RenderedMarkdownBlock[] {
      if (!raw) return [];
      const doc = lexDocument(raw);
      const { tokens } = doc;
      const blocks: RenderedMarkdownBlock[] = [];
      let line = 1;
      for (let i = 0; i < tokens.length; i++) {
        const token = tokens[i]!;
        const startLine = line;
        if (opensDetailsBlock(token)) {
          const groupedTokens = [token];
          let depth = detailsDepthDelta(token);
          while (depth > 0 && i + 1 < tokens.length) {
            const next = tokens[++i]!;
            groupedTokens.push(next);
            depth += detailsDepthDelta(next);
          }
          const combinedRaw = tokenRaw(groupedTokens);
          const lineCount = visibleTokenLineCount(combinedRaw);
          if (lineCount > 0) {
            const html = renderTokens(doc, groupedTokens, undefined, true);
            if (html.trim() !== "") {
              blocks.push({
                key: `${blocks.length}:details:${startLine}`,
                startLine,
                endLine: startLine + lineCount - 1,
                html,
              });
            }
          }
          line += tokenLineBreakCount(combinedRaw);
          continue;
        }
        const lineCount = visibleTokenLineCount(token.raw);
        if (tokenRendersVisibleBlock(token) && lineCount > 0) {
          const html = renderTokens(doc, [token], undefined, true);
          if (html.trim() !== "") {
            blocks.push({
              key: `${blocks.length}:${token.type}:${startLine}`,
              startLine,
              endLine: startLine + lineCount - 1,
              html,
            });
          }
        }
        line += tokenLineBreakCount(token.raw);
      }
      return blocks;
    },

    extractDefinitionLines(raw: string): string[] {
      if (!raw) return [];
      const tokens = sharedMarked.lexer(raw) as Tokens.Generic[];
      const lines: string[] = [];
      for (const token of tokens) {
        if (token.type !== "def" || !token.raw) continue;
        const trimmed = token.raw.endsWith("\n") ? token.raw.slice(0, -1) : token.raw;
        if (trimmed) lines.push(...trimmed.split("\n"));
      }
      return lines;
    },
  };
}

let defaultRenderer: (MarkdownRenderer & MarkdownBlockRenderer) | undefined;

/** Render markdown with the default (no app extensions) renderer. */
export function renderMarkdown(raw: string): Promise<string> {
  defaultRenderer ??= createMarkdownRenderer();
  return defaultRenderer.render(raw);
}

/** Synchronous variant of {@link renderMarkdown} — see
 * {@link MarkdownRenderer.renderSync} for the highlighting caveat. */
export function renderMarkdownSync(raw: string): string {
  defaultRenderer ??= createMarkdownRenderer();
  return defaultRenderer.renderSync(raw);
}

/** Render markdown synchronously into line-mapped blocks using the default
 * renderer. */
export function renderMarkdownBlocks(raw: string): RenderedMarkdownBlock[] {
  defaultRenderer ??= createMarkdownRenderer();
  return defaultRenderer.renderBlocks(raw);
}

/** Extract reference link definition lines using the default renderer. */
export function extractMarkdownDefinitionLines(raw: string): string[] {
  defaultRenderer ??= createMarkdownRenderer();
  return defaultRenderer.extractDefinitionLines(raw);
}

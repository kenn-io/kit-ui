/**
 * Compiler-backed AST lockdown rules for kit-ui-check:
 * - Upstreamed consumer shadow linter rules (native-select, raw-button,
 *   heading-look, table-look, side-stripe, undefined-css-token)
 * - Layout & token lockdown (no-layout-css, no-component-margin, no-raw-px,
 *   no-inline-layout-style, no-layout-div, no-global-kit-override,
 *   no-custom-scrollbar, no-font-display-swap)
 * - Locked container & control invariants (no-nested-card, locked-slot-children,
 *   no-ascii-bracket-controls, icon-button-requires-label,
 *   no-single-option-dropdown, no-uppercase-literal)
 * - Copy & anti-narration lockdown (button-label-max-words,
 *   no-unexempted-subtitle, redundant-button-title, banned-narration-boilerplate)
 */

import { readdirSync, readFileSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  getAttrNode,
  getStaticAttrValue,
  getStaticClassNames,
  getStaticInnerText,
  hasAttachment,
  hasAttr,
  hasDirective,
  parseFile,
  walkCss,
  walkTemplate,
} from "./ast.mjs";

/** @typedef {import("./ast.mjs").ParsedFile} ParsedFile */
/** @typedef {import("./ast.mjs").TemplateNode} TemplateNode */
/** @typedef {{ rule: string, line: number, message: string, fingerprint?: string }} Finding */
/** @typedef {{ definedTokens?: Set<string>, isThemeFile?: boolean }} LockdownContext */

const LIB_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "lib");
const TOKEN_DEF_PATTERNS = [
  /(?<![\w-])(--[\w-]+)\s*:/g,
  /style:(--[\w-]+)/g,
  /setProperty\(\s*["'](--[\w-]+)["']/g,
];
const TOKEN_USAGE_RE = /var\(\s*(--[\w-]+)\s*([,)])/g;

/** Collect all CSS custom property definitions (`--foo: ...`, `style:--foo`, `setProperty("--foo")`).
 * @param {string} source
 * @returns {Set<string>} */
export function collectCssTokenDefinitions(source) {
  /** @type {Set<string>} */
  const names = new Set();
  for (const pattern of TOKEN_DEF_PATTERNS) {
    pattern.lastIndex = 0;
    for (const match of source.matchAll(pattern)) {
      if (match[1]) names.add(match[1]);
    }
  }
  return names;
}

/** @type {Set<string> | null} */
let cachedKitUiTokens = null;

/** Collect all CSS custom properties defined by `@kenn-io/kit-ui` itself (cached).
 * @returns {Set<string>} */
export function getKitUiDefinedTokens() {
  if (cachedKitUiTokens) return cachedKitUiTokens;
  /** @type {Set<string>} */
  const defs = new Set();
  const validExt = new Set([".css", ".svelte", ".ts"]);
  /** @param {string} dir */
  function scan(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) scan(full);
      else if (validExt.has(extname(entry.name))) {
        const text = readFileSync(full, "utf8");
        for (const name of collectCssTokenDefinitions(text)) defs.add(name);
      }
    }
  }
  scan(LIB_DIR);
  cachedKitUiTokens = defs;
  return defs;
}

/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {ParsedFile} */
function ensureParsed(source, filename, parsed) {
  return parsed ?? parseFile(source, filename);
}

/** @param {TemplateNode} node @param {ParsedFile} file */
function nodeLine(node, file) {
  return file.lineOf(typeof node.start === "number" ? node.start : 0);
}

/** @param {TemplateNode[]} ancestors */
function enclosingComponentName(ancestors) {
  for (let i = ancestors.length - 1; i >= 0; i -= 1) {
    const a = ancestors[i];
    if (a?.type === "Component" && typeof a.name === "string") return a.name;
  }
  return "root";
}

function isAppThemeFile(filename, context) {
  return Boolean(context?.isThemeFile) || /(^|\/)app\.css$/.test(filename);
}

// ---------------------------------------------------------------------------
// 1. Upstreamed Shadow Linter Rules
// ---------------------------------------------------------------------------

/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkNativeSelect(source, filename, parsed) {
  if (!filename.endsWith(".svelte")) return [];
  const file = ensureParsed(source, filename, parsed);
  if (!file.svelteAst) return [];
  /** @type {Finding[]} */
  const findings = [];
  walkTemplate(file.svelteAst, (node, ancestors) => {
    if (node.type === "RegularElement" && node.name === "select") {
      const line = nodeLine(node, file);
      findings.push({
        rule: "native-select",
        line,
        message: "raw <select> element — use SelectDropdown or Typeahead from @kenn-io/kit-ui",
        fingerprint: `select|${enclosingComponentName(ancestors)}|${(file.lines[line - 1] ?? "").trim()}`,
      });
    }
  });
  return findings;
}

/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkRawButton(source, filename, parsed) {
  if (!filename.endsWith(".svelte")) return [];
  const file = ensureParsed(source, filename, parsed);
  if (!file.svelteAst) return [];
  /** @type {Finding[]} */
  const findings = [];
  walkTemplate(file.svelteAst, (node, ancestors) => {
    if (node.type !== "RegularElement" || node.name !== "button") return;
    const classes = getStaticClassNames(node);
    if (classes.has("kit-control-states") || hasAttachment(node)) return;
    const line = nodeLine(node, file);
    findings.push({
      rule: "raw-button",
      line,
      message: "raw <button> element — use Button, IconButton, or Action from @kenn-io/kit-ui",
      fingerprint: `button|${enclosingComponentName(ancestors)}|${(file.lines[line - 1] ?? "").trim()}`,
    });
  });
  return findings;
}

/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @param {LockdownContext} [context] @returns {Finding[]} */
export function checkHeadingLook(source, filename, parsed, context) {
  const file = ensureParsed(source, filename, parsed);
  /** @type {Finding[]} */
  const findings = [];

  if (file.svelteAst) {
    walkTemplate(file.svelteAst, (node, ancestors) => {
      if (
        node.type === "RegularElement" &&
        typeof node.name === "string" &&
        /^h[1-3]$/.test(node.name)
      ) {
        const line = nodeLine(node, file);
        findings.push({
          rule: "heading-look",
          line,
          message: `<${node.name}> draws its own heading — use PageHeader or SectionHeading from @kenn-io/kit-ui`,
          fingerprint: `${node.name}|${enclosingComponentName(ancestors)}|${(file.lines[line - 1] ?? "").trim()}`,
        });
      }
      if (node.type === "Component" && node.name === "PageHeader") {
        const sizeAttr = getAttrNode(node, "size");
        if (sizeAttr) {
          const line = file.lineOf(typeof sizeAttr.start === "number" ? sizeAttr.start : 0);
          findings.push({
            rule: "heading-look",
            line,
            message: "PageHeader keeps one canonical size — remove the size prop",
            fingerprint: `PageHeader|size`,
          });
        }
      }
    });
  }

  const theme = isAppThemeFile(filename, context);
  walkCss(file, {
    onRule({ ownSelectorText, selectorText, line, rule }) {
      const local = ownSelectorText.replace(/:global\((?:[^()]|\([^()]*\))*\)/g, "");
      if (/(^|[\s>+~,(])h[1-3](?=$|[\s:.)[,>+~])/.test(local)) {
        findings.push({
          rule: "heading-look",
          line,
          message: `${ownSelectorText} styles a heading — use PageHeader or SectionHeading as they are`,
          fingerprint: `heading-css|${selectorText}`,
        });
      }
      const decls =
        /** @type {{ block?: { children?: Array<{ type?: string, property?: string, value?: string }> } }} */ (
          rule
        ).block?.children ?? [];
      const headerBaselineOnly =
        theme &&
        /^(?::root\s+body\s+)?\.kit-page-header$/.test(ownSelectorText) &&
        decls.length === 1 &&
        decls[0]?.property === "align-items" &&
        decls[0]?.value?.trim() === "baseline";

      if (/kit-page-header|section-heading/.test(ownSelectorText) && !headerBaselineOnly) {
        findings.push({
          rule: "heading-look",
          line,
          message: `${ownSelectorText} restyles PageHeader or SectionHeading`,
          fingerprint: `heading-restyle|${selectorText}`,
        });
      }
    },
    onDeclaration({ property, selectorText, line }) {
      if (!theme && property.startsWith("--kit-page-header-")) {
        findings.push({
          rule: "heading-look",
          line,
          message: `${property} belongs in the app theme stylesheet, not in a component`,
          fingerprint: `${selectorText}|${property}`,
        });
      }
    },
  });

  return findings;
}

const WRAPPER_CHROME_RE = /^(border(-[a-z-]+)?|box-shadow|background(-color)?)$/;
const CELL_CHROME_RE = /^(padding|font-size)$/;
const BOX_CLASS_RE = /(^|\s)([\w-]*-)?(card|sheet|panel)(\s|$)/;

/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkTableLook(source, filename, parsed) {
  const file = ensureParsed(source, filename, parsed);
  /** @type {Finding[]} */
  const findings = [];
  /** @type {Set<string>} */
  const reported = new Set();
  /** @param {number} line @param {string} message @param {string} fingerprint */
  const report = (line, message, fingerprint) => {
    const key = `${line}|${fingerprint}`;
    if (reported.has(key)) return;
    reported.add(key);
    findings.push({ rule: "table-look", line, message, fingerprint });
  };

  /** @type {Set<string>} */
  const clippingClasses = new Set();
  walkCss(file, {
    onDeclaration({ ownSelectorText, selectorText, property, value, line }) {
      if (/^overflow(-[a-z]+)?$/.test(property) && value.trim() !== "visible") {
        for (const part of ownSelectorText.split(",")) {
          const m = part.trim().match(/^\.([\w-]+)$/);
          if (m?.[1]) clippingClasses.add(m[1]);
        }
      }
      if (/rendered-note/.test(selectorText)) return;
      const isWrapper = /kit-table-wrapper/.test(selectorText);
      const cellMatch = [
        ...ownSelectorText.matchAll(/(?:^|[\s>+~(,])(?:td|th|\.kit-th)(?=$|[\s:.)[,])/g),
      ].at(-1);
      const isCell =
        Boolean(cellMatch) &&
        !/[\s>+~][\w.#[*]/.test(
          ownSelectorText
            .slice((cellMatch?.index ?? 0) + (cellMatch?.[0].length ?? 0))
            .replace(/\([^()]*\)|\)/g, ""),
        );
      const cleared = /^0(px|rem)?$/.test(value.trim());
      if (
        (isWrapper && WRAPPER_CHROME_RE.test(property)) ||
        (isCell && CELL_CHROME_RE.test(property) && !cleared)
      ) {
        report(
          line,
          `${property}: ${value.trim()} restyles the table look — size or align the column instead`,
          `${selectorText}|${property}|${value.trim()}`,
        );
      }
    },
  });

  if (file.svelteAst) {
    /** @type {Map<string, TemplateNode>} */
    const snippets = new Map();
    walkTemplate(file.svelteAst, (node) => {
      if (node.type === "SnippetBlock") {
        const expr = /** @type {{ name?: string }} */ (node.expression);
        if (typeof expr?.name === "string") snippets.set(expr.name, node);
      }
    });

    const isTable = (/** @type {TemplateNode} */ node) =>
      node.type === "Component" &&
      typeof node.name === "string" &&
      /^(Virtual|Record)?Table$/.test(node.name);

    /** @param {unknown} node @param {boolean} boxed @param {boolean} clipped @param {string[]} rendering */
    function visit(node, boxed, clipped, rendering) {
      if (!node || typeof node !== "object") return;
      if (Array.isArray(node)) {
        for (const item of node) visit(item, boxed, clipped, rendering);
        return;
      }
      const n = /** @type {TemplateNode} */ (node);
      if (isTable(n)) {
        if (boxed || clipped) {
          report(
            nodeLine(n, file),
            boxed
              ? "A Table is its own sheet — move it out of the card, sheet, or panel"
              : "A Table scrolls itself — a clipping or scrolling wrapper cuts its border and shadow",
            `table-wrapper|${n.name}|${boxed ? "boxed" : "clipped"}`,
          );
        }
        const zebra = getAttrNode(n, "zebra");
        if (zebra) {
          report(
            file.lineOf(typeof zebra.start === "number" ? zebra.start : 0),
            "Tables have no zebra stripes — remove zebra",
            `table-zebra|${n.name}`,
          );
        }
      }

      if (n.type === "RenderTag") {
        const rawExpr =
          /** @type {{ type?: string, expression?: unknown, callee?: { name?: string } }} */ (
            n.expression
          );
        const call =
          rawExpr?.type === "ChainExpression"
            ? /** @type {{ callee?: { name?: string } }} */ (rawExpr.expression)
            : rawExpr;
        const name = call?.callee?.name;
        if (name && snippets.has(name) && !rendering.includes(name)) {
          visit(snippets.get(name)?.body, boxed, clipped, [...rendering, name]);
        }
      }

      let nextBoxed = boxed;
      let nextClipped = clipped;
      if (n.type === "Component" && n.name === "Card") nextBoxed = true;
      if (n.type === "RegularElement" || n.type === "Component") {
        const classes = getStaticClassNames(n);
        if (classes.has("kenn-table")) {
          report(
            nodeLine(n, file),
            "kenn-table is retired — kit-ui Table already carries the table look",
            `kenn-table|${n.name ?? "el"}`,
          );
        }
        if (n.type === "RegularElement") {
          const classText = [...classes].join(" ");
          if (BOX_CLASS_RE.test(classText)) nextBoxed = true;
          if ([...classes].some((c) => clippingClasses.has(c))) nextClipped = true;
        }
      }

      for (const key of [
        "fragment",
        "nodes",
        "body",
        "consequent",
        "alternate",
        "pending",
        "then",
        "catch",
        "fallback",
      ]) {
        if (n[key]) visit(n[key], nextBoxed, nextClipped, rendering);
      }
    }

    visit(file.svelteAst.fragment, false, false, []);
  }

  return findings;
}

/** Unsuppressible side-stripe ban: thick side borders or sideways inset box-shadows.
 * @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkSideStripe(source, filename, parsed) {
  const file = ensureParsed(source, filename, parsed);
  /** @type {Finding[]} */
  const findings = [];
  walkCss(file, {
    onDeclaration({ selectorText, property, value, line }) {
      if (/\bblockquote\b/.test(selectorText)) return;
      const isSideBorder = /^border-(?:left|right|inline-start|inline-end)(?:-width)?$/.test(
        property,
      );
      if (!isSideBorder && property !== "box-shadow") return;
      const trimmed = value.trim();
      const stripe =
        property === "box-shadow"
          ? [...trimmed.matchAll(/\binset\s+(-?[\d.]+)px\s+0(?:px)?\s+0\b/g)].some(
              ([, x]) => Math.abs(Number(x)) >= 2,
            )
          : /\b(?:medium|thick)\b/.test(trimmed) ||
            [...trimmed.matchAll(/(?<![\w-])([\d.]+)(px|rem|em)\b/g)].some(
              ([, size, unit]) => Number(size) * (unit === "px" ? 1 : 16) >= 2,
            );
      if (stripe) {
        findings.push({
          rule: "side-stripe",
          line,
          message: `${property}: ${trimmed} draws a side stripe — use Notice from @kenn-io/kit-ui for status callouts`,
          fingerprint: `${selectorText}|${property}|${trimmed}`,
        });
      }
    },
  });
  return findings;
}

/** Flag `var(--token)` references without a fallback when `--token` is not defined
 * in kit-ui or the project's stylesheets/components.
 * @param {string} source @param {string} filename @param {ParsedFile} [parsed] @param {LockdownContext} [context] @returns {Finding[]} */
export function checkUndefinedCssToken(source, filename, parsed, context) {
  const file = ensureParsed(source, filename, parsed);
  const defined = new Set(getKitUiDefinedTokens());
  if (context?.definedTokens) {
    for (const token of context.definedTokens) defined.add(token);
  }
  for (const local of collectCssTokenDefinitions(source)) defined.add(local);

  /** @type {Finding[]} */
  const findings = [];
  TOKEN_USAGE_RE.lastIndex = 0;
  for (const match of source.matchAll(TOKEN_USAGE_RE)) {
    const name = match[1];
    const next = match[2];
    if (!name || next === "," || defined.has(name)) continue;
    const line = file.lineOf(match.index ?? 0);
    findings.push({
      rule: "undefined-css-token",
      line,
      message: `undefined CSS variable ${name} — define it or use a token from @kenn-io/kit-ui/theme.css`,
      fingerprint: `var(${name})`,
    });
  }
  return findings;
}

// ---------------------------------------------------------------------------
// 2. Layout & Token Lockdown (D3)
// ---------------------------------------------------------------------------

const LAYOUT_PROPERTIES = new Set([
  "flex-direction",
  "justify-content",
  "align-items",
  "grid-template-columns",
]);

/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @param {LockdownContext} [context] @returns {Finding[]} */
export function checkNoLayoutCss(source, filename, parsed, context) {
  if (isAppThemeFile(filename, context)) return [];
  const file = ensureParsed(source, filename, parsed);
  /** @type {Finding[]} */
  const findings = [];
  walkCss(file, {
    onDeclaration({ selectorText, property, value, line }) {
      const trimmed = value.trim();
      const isLayoutDisplay =
        property === "display" && /^(?:inline-)?(?:flex|grid)\b/.test(trimmed);
      if (isLayoutDisplay || LAYOUT_PROPERTIES.has(property)) {
        findings.push({
          rule: "no-layout-css",
          line,
          message: `${property}: ${trimmed} hand-rolls layout — use VStack, HStack, Spread, AutoGrid, or SplitPane`,
          fingerprint: `${selectorText}|${property}|${trimmed}`,
        });
      }
    },
  });
  return findings;
}

const MARGIN_PROP_RE = /^margin(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?$/;
const RESET_ELEMENT_SELECTOR_RE = /^(?:ul|ol|dl|fieldset|p|h[1-6]|figure|blockquote)$/;

/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @param {LockdownContext} [context] @returns {Finding[]} */
export function checkNoComponentMargin(source, filename, parsed, context) {
  if (isAppThemeFile(filename, context)) return [];
  const file = ensureParsed(source, filename, parsed);
  /** @type {Finding[]} */
  const findings = [];
  walkCss(file, {
    onDeclaration({ ownSelectorText, selectorText, property, value, line }) {
      if (!MARGIN_PROP_RE.test(property)) return;
      const trimmed = value.trim();
      const isZeroReset = /^(?:0(?:px|rem|em)?(?:\s+0(?:px|rem|em)?){0,3})$/.test(trimmed);
      if (isZeroReset) {
        const allResetTags = ownSelectorText
          .split(",")
          .every((part) => RESET_ELEMENT_SELECTOR_RE.test(part.trim()));
        if (allResetTags) return;
      }
      findings.push({
        rule: "no-component-margin",
        line,
        message: `${property}: ${trimmed} adds ad-hoc margin — space siblings with VStack/HStack gap tokens instead`,
        fingerprint: `${selectorText}|${property}|${trimmed}`,
      });
    },
  });
  return findings;
}

const RAW_PX_PROP_RE =
  /^(?:padding|margin)(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?$|^gap$|^row-gap$|^column-gap$|^font-size$|^border(?:-(?:top|bottom|start|end)-(?:left|right|start|end))?-radius$/;

/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @param {LockdownContext} [context] @returns {Finding[]} */
export function checkNoRawPx(source, filename, parsed, context) {
  if (isAppThemeFile(filename, context)) return [];
  const file = ensureParsed(source, filename, parsed);
  /** @type {Finding[]} */
  const findings = [];
  walkCss(file, {
    onDeclaration({ selectorText, property, value, line }) {
      if (!RAW_PX_PROP_RE.test(property)) return;
      const trimmed = value.trim();
      // Strip var(...) fallbacks so `var(--space-2, 4px)` does not false-positive.
      const withoutVar = trimmed.replace(/var\([^)]*\)/g, "");
      const pxMatches = [...withoutVar.matchAll(/(?<![\w.-])([\d.]+)px\b/g)];
      const bad = pxMatches.find(([, raw]) => {
        const n = Number(raw);
        if (n === 0) return false;
        if (property.includes("radius") && n >= 999) return false;
        return true;
      });
      if (bad) {
        findings.push({
          rule: "no-raw-px",
          line,
          message: `${property}: ${trimmed} uses raw px — use --space-*, --font-size-*, or --radius-* tokens`,
          fingerprint: `${selectorText}|${property}|${trimmed}`,
        });
      }
    },
  });
  return findings;
}

const INLINE_LAYOUT_STYLE_RE =
  /\b(?:display\s*:\s*(?:inline-)?(?:flex|grid)|flex(?:-direction)?|grid-template|margin|padding|gap)\s*:/i;

/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkNoInlineLayoutStyle(source, filename, parsed) {
  if (!filename.endsWith(".svelte")) return [];
  const file = ensureParsed(source, filename, parsed);
  if (!file.svelteAst) return [];
  /** @type {Finding[]} */
  const findings = [];
  walkTemplate(file.svelteAst, (node, ancestors) => {
    if (node.type !== "RegularElement" && node.type !== "Component") return;
    const styleVal = getStaticAttrValue(node, "style");
    if (styleVal && INLINE_LAYOUT_STYLE_RE.test(styleVal)) {
      const line = nodeLine(node, file);
      findings.push({
        rule: "no-inline-layout-style",
        line,
        message: `inline style="${styleVal.trim()}" sets layout or spacing — use VStack, HStack, Spread, AutoGrid, or SplitPane`,
        fingerprint: `inline-style|${node.name ?? "el"}|${enclosingComponentName(ancestors)}|${styleVal.trim()}`,
      });
    }
  });
  return findings;
}

const EXEMPT_DIV_ROLES = new Set([
  "presentation",
  "img",
  "application",
  "region",
  "status",
  "alert",
  "dialog",
  "listbox",
  "menu",
  "tabpanel",
]);

/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkNoLayoutDiv(source, filename, parsed) {
  if (!filename.endsWith(".svelte")) return [];
  const file = ensureParsed(source, filename, parsed);
  if (!file.svelteAst) return [];
  /** @type {Finding[]} */
  const findings = [];
  walkTemplate(file.svelteAst, (node, ancestors) => {
    if (node.type !== "RegularElement" || node.name !== "div") return;
    if (hasDirective(node, "BindDirective", "this") || hasAttachment(node)) return;
    const role = getStaticAttrValue(node, "role");
    if (role && EXEMPT_DIV_ROLES.has(role)) return;
    if (!hasAttr(node, "class") && !hasAttr(node, "style")) return;
    const classes = getStaticClassNames(node);
    if (classes.has("kit-popover-card") || classes.has("kit-sr-only")) return;
    const line = nodeLine(node, file);
    findings.push({
      rule: "no-layout-div",
      line,
      message:
        "styled <div> hand-rolls container layout — use VStack, HStack, Spread, AutoGrid, SplitPane, Card, ScrollBox, or ActionBar",
      fingerprint: `div|${enclosingComponentName(ancestors)}|${[...classes].sort().join(".") || "style"}`,
    });
  });
  return findings;
}

/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @param {LockdownContext} [context] @returns {Finding[]} */
export function checkNoGlobalKitOverride(source, filename, parsed, context) {
  if (isAppThemeFile(filename, context)) return [];
  const file = ensureParsed(source, filename, parsed);
  /** @type {Finding[]} */
  const findings = [];
  walkCss(file, {
    onRule({ ownSelectorText, selectorText, line }) {
      if (/:global\([^)]*\.kit-[\w-]+/.test(ownSelectorText)) {
        findings.push({
          rule: "no-global-kit-override",
          line,
          message: `${ownSelectorText} reaches into internal kit-ui markup via :global — use component props or theme tokens instead`,
          fingerprint: `global-kit|${selectorText}`,
        });
      }
    },
  });
  return findings;
}

/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkNoCustomScrollbar(source, filename, parsed) {
  const file = ensureParsed(source, filename, parsed);
  /** @type {Finding[]} */
  const findings = [];
  walkCss(file, {
    onRule({ ownSelectorText, selectorText, line }) {
      if (/::-webkit-scrollbar/.test(ownSelectorText)) {
        findings.push({
          rule: "no-custom-scrollbar",
          line,
          message: `${ownSelectorText} hand-rolls scrollbar styling — use ScrollBox or overlayScrollbars from @kenn-io/kit-ui`,
          fingerprint: `scrollbar|${selectorText}`,
        });
      }
    },
    onDeclaration({ selectorText, property, value, line }) {
      if (property === "scrollbar-width" || property === "scrollbar-color") {
        findings.push({
          rule: "no-custom-scrollbar",
          line,
          message: `${property}: ${value.trim()} hand-rolls scrollbar styling — use ScrollBox or overlayScrollbars from @kenn-io/kit-ui`,
          fingerprint: `${selectorText}|${property}|${value.trim()}`,
        });
      }
    },
  });
  return findings;
}

/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkNoFontDisplaySwap(source, filename, parsed) {
  const file = ensureParsed(source, filename, parsed);
  /** @type {Finding[]} */
  const findings = [];
  walkCss(file, {
    onAtrule({ name, atrule, line }) {
      if (name !== "font-face") return;
      const decls =
        /** @type {{ block?: { children?: Array<{ type?: string, property?: string, value?: string, start?: number }> } }} */ (
          atrule
        ).block?.children ?? [];
      for (const decl of decls) {
        if (
          decl?.type === "Declaration" &&
          decl.property === "font-display" &&
          decl.value?.trim() === "swap"
        ) {
          findings.push({
            rule: "no-font-display-swap",
            line: typeof decl.start === "number" ? file.lineOf(decl.start) : line,
            message:
              "font-display: swap causes visible font flash — use @kenn-io/kit-ui/fonts.css or font-display: optional/block",
            fingerprint: "font-face|font-display|swap",
          });
        }
      }
    },
  });
  return findings;
}

// ---------------------------------------------------------------------------
// 3. Locked Container & Control Invariants
// ---------------------------------------------------------------------------

/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkNoNestedCard(source, filename, parsed) {
  if (!filename.endsWith(".svelte")) return [];
  const file = ensureParsed(source, filename, parsed);
  if (!file.svelteAst) return [];
  /** @type {Finding[]} */
  const findings = [];
  walkTemplate(file.svelteAst, (node, ancestors) => {
    if (node.type !== "Component" || node.name !== "Card") return;
    const insideCard = ancestors.some((a) => a.type === "Component" && a.name === "Card");
    if (!insideCard) return;
    if (getStaticAttrValue(node, "level") === "inset") return;
    const line = nodeLine(node, file);
    findings.push({
      rule: "no-nested-card",
      line,
      message:
        'nested <Card> inside <Card> creates double borders — omit the inner Card or pass level="inset"',
      fingerprint: `nested-card|${(file.lines[line - 1] ?? "").trim()}`,
    });
  });
  return findings;
}

const ACTION_BAR_ALLOWED = new Set([
  "Action",
  "Button",
  "IconButton",
  "Menu",
  "SegmentedControl",
  "CopyButton",
]);

/** Collect direct rendered Element/Component children, unwrapping control-flow blocks.
 * @param {unknown} fragment @returns {TemplateNode[]} */
function directRenderedChildren(fragment) {
  /** @type {TemplateNode[]} */
  const out = [];
  /** @param {unknown} node */
  function unwrap(node) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const item of node) unwrap(item);
      return;
    }
    const n = /** @type {TemplateNode} */ (node);
    if (n.type === "Fragment") {
      unwrap(n.nodes);
    } else if (n.type === "IfBlock") {
      unwrap(n.consequent);
      unwrap(n.alternate);
    } else if (n.type === "EachBlock") {
      unwrap(n.body);
      unwrap(n.fallback);
    } else if (n.type === "KeyBlock") {
      unwrap(n.fragment);
    } else if (n.type === "AwaitBlock") {
      unwrap(n.pending);
      unwrap(n.then);
      unwrap(n.catch);
    } else if (n.type === "RegularElement" || n.type === "Component") {
      out.push(n);
    }
  }
  unwrap(fragment);
  return out;
}

/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkLockedSlotChildren(source, filename, parsed) {
  if (!filename.endsWith(".svelte")) return [];
  const file = ensureParsed(source, filename, parsed);
  if (!file.svelteAst) return [];
  /** @type {Finding[]} */
  const findings = [];

  walkTemplate(file.svelteAst, (node) => {
    if (node.type === "Component" && node.name === "ActionBar") {
      for (const child of node.fragment?.nodes ?? []) {
        const c = /** @type {TemplateNode} */ (child);
        if (c?.type !== "SnippetBlock") continue;
        const slotName = /** @type {{ name?: string }} */ (c.expression)?.name;
        if (slotName !== "secondary" && slotName !== "primary") continue;
        for (const rendered of directRenderedChildren(c.body)) {
          if (
            rendered.type === "Component" &&
            typeof rendered.name === "string" &&
            ACTION_BAR_ALLOWED.has(rendered.name)
          ) {
            continue;
          }
          const line = nodeLine(rendered, file);
          findings.push({
            rule: "locked-slot-children",
            line,
            message: `<${rendered.name ?? "element"}> is not allowed inside ActionBar's ${slotName} slot — use Action, Button, IconButton, Menu, SegmentedControl, or CopyButton`,
            fingerprint: `ActionBar.${slotName}|${rendered.name ?? "element"}`,
          });
        }
      }
    }

    if (node.type === "Component" && node.name === "StructuredList") {
      for (const rendered of directRenderedChildren(node.fragment)) {
        if (rendered.type === "Component" && rendered.name === "StructuredListRow") continue;
        const line = nodeLine(rendered, file);
        findings.push({
          rule: "locked-slot-children",
          line,
          message: `<${rendered.name ?? "element"}> is not allowed directly inside StructuredList — render StructuredListRow children`,
          fingerprint: `StructuredList|${rendered.name ?? "element"}`,
        });
      }
    }
  });

  return findings;
}

const ASCII_BRACKET_RE = /^\[[-+xX×]\]$/;

/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkNoAsciiBracketControls(source, filename, parsed) {
  if (!filename.endsWith(".svelte")) return [];
  const file = ensureParsed(source, filename, parsed);
  if (!file.svelteAst) return [];
  /** @type {Finding[]} */
  const findings = [];
  walkTemplate(file.svelteAst, (node) => {
    const isControl =
      (node.type === "RegularElement" && (node.name === "button" || node.name === "a")) ||
      (node.type === "Component" && (node.name === "Button" || node.name === "Action"));
    if (!isControl) return;
    const labelProp = getStaticAttrValue(node, "label")?.trim() ?? "";
    const inner = getStaticInnerText(node)?.trim() ?? "";
    const bad = ASCII_BRACKET_RE.test(labelProp)
      ? labelProp
      : ASCII_BRACKET_RE.test(inner)
        ? inner
        : null;
    if (bad) {
      const line = nodeLine(node, file);
      findings.push({
        rule: "no-ascii-bracket-controls",
        line,
        message: `ASCII bracket control "${bad}" — use <Action presentation="symbol" icon={...} label="..." /> instead`,
        fingerprint: `ascii-control|${node.name}|${bad}`,
      });
    }
  });
  return findings;
}

/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkIconButtonRequiresLabel(source, filename, parsed) {
  if (!filename.endsWith(".svelte")) return [];
  const file = ensureParsed(source, filename, parsed);
  if (!file.svelteAst) return [];
  /** @type {Finding[]} */
  const findings = [];
  walkTemplate(file.svelteAst, (node) => {
    if (node.type === "Component" && node.name === "IconButton") {
      const staticLabel = getStaticAttrValue(node, "ariaLabel");
      if (!hasAttr(node, "ariaLabel") || (staticLabel !== null && !staticLabel.trim())) {
        const line = nodeLine(node, file);
        findings.push({
          rule: "icon-button-requires-label",
          line,
          message: "<IconButton> requires a non-empty ariaLabel",
          fingerprint: `IconButton|missing-ariaLabel|${(file.lines[line - 1] ?? "").trim()}`,
        });
      }
    }
    if (
      node.type === "Component" &&
      node.name === "Action" &&
      getStaticAttrValue(node, "presentation") === "symbol"
    ) {
      const staticLabel = getStaticAttrValue(node, "label");
      if (!hasAttr(node, "label") || (staticLabel !== null && !staticLabel.trim())) {
        const line = nodeLine(node, file);
        findings.push({
          rule: "icon-button-requires-label",
          line,
          message:
            '<Action presentation="symbol"> requires a non-empty label for accessible naming',
          fingerprint: `Action.symbol|missing-label|${(file.lines[line - 1] ?? "").trim()}`,
        });
      }
      if (!hasAttr(node, "icon")) {
        const line = nodeLine(node, file);
        findings.push({
          rule: "icon-button-requires-label",
          line,
          message: '<Action presentation="symbol"> requires an icon prop',
          fingerprint: `Action.symbol|missing-icon|${(file.lines[line - 1] ?? "").trim()}`,
        });
      }
    }
  });
  return findings;
}

/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkNoSingleOptionDropdown(source, filename, parsed) {
  if (!filename.endsWith(".svelte")) return [];
  const file = ensureParsed(source, filename, parsed);
  if (!file.svelteAst) return [];
  /** @type {Finding[]} */
  const findings = [];
  walkTemplate(file.svelteAst, (node) => {
    if (node.type !== "Component" || node.name !== "SelectDropdown") return;
    const attr = getAttrNode(node, "options");
    const expr =
      /** @type {{ value?: { type?: string, expression?: { type?: string, elements?: Array<{ type?: string } | null> } } }} */ (
        attr
      )?.value?.expression;
    if (expr?.type !== "ArrayExpression") return;
    const elements = expr.elements ?? [];
    if (elements.some((el) => el?.type === "SpreadElement")) return;
    if (elements.length <= 1) {
      const line = nodeLine(node, file);
      findings.push({
        rule: "no-single-option-dropdown",
        line,
        message: `<SelectDropdown> has only ${elements.length} static option(s) — omit the dropdown or render static text`,
        fingerprint: `SelectDropdown|single-option|${elements.length}`,
      });
    }
  });
  return findings;
}

/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkNoUppercaseLiteral(source, filename, parsed) {
  const file = ensureParsed(source, filename, parsed);
  /** @type {Finding[]} */
  const findings = [];
  walkCss(file, {
    onDeclaration({ selectorText, property, value, line }) {
      if (property === "text-transform" && value.trim().toLowerCase() === "uppercase") {
        findings.push({
          rule: "no-uppercase-literal",
          line,
          message: "text-transform: uppercase creates shouting labels — keep sentence case",
          fingerprint: `${selectorText}|text-transform|uppercase`,
        });
      }
    },
  });
  return findings;
}

// ---------------------------------------------------------------------------
// 4. Copy & Anti-Narration Lockdown (D4)
// ---------------------------------------------------------------------------

/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkButtonLabelMaxWords(source, filename, parsed) {
  if (!filename.endsWith(".svelte")) return [];
  const file = ensureParsed(source, filename, parsed);
  if (!file.svelteAst) return [];
  /** @type {Finding[]} */
  const findings = [];
  walkTemplate(file.svelteAst, (node) => {
    if (node.type !== "Component") return;
    const isTextButton =
      node.name === "Button" ||
      (node.name === "Action" && getStaticAttrValue(node, "presentation") !== "symbol");
    if (!isTextButton) return;
    const text = (getStaticAttrValue(node, "label") ?? getStaticInnerText(node) ?? "").trim();
    if (!text) return;
    const words = text.split(/\s+/).filter(Boolean);
    if (words.length > 3) {
      const line = nodeLine(node, file);
      findings.push({
        rule: "button-label-max-words",
        line,
        message: `button label "${text}" has ${words.length} words (max 3) — shorten to a concise verb or verb-noun`,
        fingerprint: `${node.name}|label|${text}`,
      });
    }
  });
  return findings;
}

const SUBTITLE_LOCKED_COMPONENTS = new Set(["SettingsSection", "PageHeader", "EmptyState"]);

/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkNoUnexemptedSubtitle(source, filename, parsed) {
  if (!filename.endsWith(".svelte")) return [];
  const file = ensureParsed(source, filename, parsed);
  if (!file.svelteAst) return [];
  /** @type {Finding[]} */
  const findings = [];
  walkTemplate(file.svelteAst, (node) => {
    if (node.type !== "Component" || !SUBTITLE_LOCKED_COMPONENTS.has(node.name ?? "")) return;
    for (const propName of ["description", "subtitle"]) {
      const attr = getAttrNode(node, propName);
      if (!attr) continue;
      const val = getStaticAttrValue(node, propName);
      if (val !== null && !val.trim()) continue;
      const line = file.lineOf(typeof attr.start === "number" ? attr.start : nodeLine(node, file));
      findings.push({
        rule: "no-unexempted-subtitle",
        line,
        message: `<${node.name} ${propName}=...> adds narration copy — omit it or record a reviewed exemption in kit-ui-check.json`,
        fingerprint: `${node.name}|${propName}|${val ?? (file.lines[line - 1] ?? "").trim()}`,
      });
    }
  });
  return findings;
}

/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkRedundantButtonTitle(source, filename, parsed) {
  if (!filename.endsWith(".svelte")) return [];
  const file = ensureParsed(source, filename, parsed);
  if (!file.svelteAst) return [];
  /** @type {Finding[]} */
  const findings = [];
  walkTemplate(file.svelteAst, (node) => {
    if (node.type !== "Component" || (node.name !== "Button" && node.name !== "Action")) return;
    if (node.name === "Action" && getStaticAttrValue(node, "presentation") === "symbol") return;
    const title = getStaticAttrValue(node, "title")?.trim();
    const label = (getStaticAttrValue(node, "label") ?? getStaticInnerText(node))?.trim();
    if (title && label && title.toLowerCase() === label.toLowerCase()) {
      const line = nodeLine(node, file);
      findings.push({
        rule: "redundant-button-title",
        line,
        message: `title="${title}" repeats the visible button label — remove the redundant title`,
        fingerprint: `${node.name}|redundant-title|${title}`,
      });
    }
  });
  return findings;
}

const BANNED_NARRATION_PATTERNS = [
  /\bclick here to\b/i,
  /\bto get started\b/i,
  /\bthis section allows you to\b/i,
  /\bnumbers below come from\b/i,
  /\bhere you can\b/i,
  /\bmanage your\s+\w+/i,
];

/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkBannedNarrationBoilerplate(source, filename, parsed) {
  if (!filename.endsWith(".svelte")) return [];
  const file = ensureParsed(source, filename, parsed);
  if (!file.svelteAst) return [];
  /** @type {Finding[]} */
  const findings = [];

  /** @param {string} text @param {number} offset @param {string} kind */
  function scanText(text, offset, kind) {
    for (const pattern of BANNED_NARRATION_PATTERNS) {
      const match = pattern.exec(text);
      if (!match) continue;
      const line = file.lineOf(offset + match.index);
      findings.push({
        rule: "banned-narration-boilerplate",
        line,
        message: `agent narration boilerplate "${match[0]}" — remove filler copy and let controls speak for themselves`,
        fingerprint: `narration|${kind}|${match[0].toLowerCase()}`,
      });
      break;
    }
  }

  walkTemplate(file.svelteAst, (node) => {
    if (node.type === "Text" && typeof node.data === "string") {
      scanText(node.data, typeof node.start === "number" ? node.start : 0, "text");
    }
    if (node.type === "Component" || node.type === "RegularElement") {
      for (const propName of ["description", "subtitle", "hint", "placeholder"]) {
        const val = getStaticAttrValue(node, propName);
        if (val) {
          const attr = getAttrNode(node, propName);
          scanText(val, typeof attr?.start === "number" ? attr.start : 0, propName);
        }
      }
    }
  });

  return findings;
}

export const LOCKDOWN_RULES = {
  "native-select": checkNativeSelect,
  "raw-button": checkRawButton,
  "heading-look": checkHeadingLook,
  "table-look": checkTableLook,
  "side-stripe": checkSideStripe,
  "undefined-css-token": checkUndefinedCssToken,
  "no-layout-css": checkNoLayoutCss,
  "no-component-margin": checkNoComponentMargin,
  "no-raw-px": checkNoRawPx,
  "no-inline-layout-style": checkNoInlineLayoutStyle,
  "no-layout-div": checkNoLayoutDiv,
  "no-global-kit-override": checkNoGlobalKitOverride,
  "no-custom-scrollbar": checkNoCustomScrollbar,
  "no-font-display-swap": checkNoFontDisplaySwap,
  "no-nested-card": checkNoNestedCard,
  "locked-slot-children": checkLockedSlotChildren,
  "no-ascii-bracket-controls": checkNoAsciiBracketControls,
  "icon-button-requires-label": checkIconButtonRequiresLabel,
  "no-single-option-dropdown": checkNoSingleOptionDropdown,
  "no-uppercase-literal": checkNoUppercaseLiteral,
  "button-label-max-words": checkButtonLabelMaxWords,
  "no-unexempted-subtitle": checkNoUnexemptedSubtitle,
  "redundant-button-title": checkRedundantButtonTitle,
  "banned-narration-boilerplate": checkBannedNarrationBoilerplate,
};

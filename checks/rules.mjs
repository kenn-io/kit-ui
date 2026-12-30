/**
 * Rules for kit-ui-check: scan Svelte/CSS sources in a consuming project for
 * hand-rolled equivalents of kit-ui components and design-token violations.
 *
 * Each rule is a pure function of (source, filename) returning findings:
 *   { rule, line, message }
 *
 * Suppress a finding by putting `kit-ui-check-ignore` in a comment on the
 * offending line or the line above it.
 */

// Keep in sync with src/lib/breakpoints.ts. ±1px complements (759, 899, …)
// are allowed so non-overlapping min/max pairs don't get flagged.
export const STANDARD_BREAKPOINTS = [640, 760, 900];

const IGNORE_MARKER = "kit-ui-check-ignore";

function lineOfIndex(source, index) {
  let line = 1;
  for (let i = 0; i < index && i < source.length; i += 1) {
    if (source[i] === "\n") line += 1;
  }
  return line;
}

function isIgnored(lines, line) {
  const current = lines[line - 1] ?? "";
  const previous = lines[line - 2] ?? "";
  return current.includes(IGNORE_MARKER) || previous.includes(IGNORE_MARKER);
}

/** Extract the contents of <style> blocks from a .svelte file, preserving
 * offsets so line numbers stay correct. For .css files, the whole file is one
 * block at offset 0. */
export function styleBlocks(source, filename) {
  if (filename.endsWith(".css")) {
    return [{ css: source, offset: 0 }];
  }
  const blocks = [];
  const re = /<style[^>]*>([\s\S]*?)<\/style>/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    blocks.push({ css: match[1], offset: match.index + match[0].indexOf(match[1]) });
  }
  return blocks;
}

/** @media widths must come from the shared breakpoint set. */
export function checkBreakpoints(source, filename) {
  const findings = [];
  for (const { css, offset } of styleBlocks(source, filename)) {
    const mediaRe = /@media[^{]+/g;
    let media;
    while ((media = mediaRe.exec(css)) !== null) {
      const widthRe = /\((?:max|min)-width:\s*([0-9.]+)(px|rem|em)\)/g;
      let width;
      while ((width = widthRe.exec(media[0])) !== null) {
        const value = Number(width[1]);
        const unit = width[2];
        const ok = unit === "px" && STANDARD_BREAKPOINTS.some((bp) => Math.abs(value - bp) <= 1);
        if (!ok) {
          findings.push({
            rule: "nonstandard-breakpoint",
            line: lineOfIndex(source, offset + media.index + width.index),
            message: `@media width ${width[1]}${unit} is not a shared breakpoint — use one of ${STANDARD_BREAKPOINTS.join("/")}px (BREAKPOINTS from @kenn-io/kit-ui)`,
          });
        }
      }
    }
  }
  return findings;
}

/** Raw colors in styles should be theme tokens. Colors inside var()
 * fallbacks are allowed; inside color-mix() only the pure #000/#fff shade
 * constants are (mixing arbitrary palette hex would dodge the contract). */
export function checkRawColors(source, filename) {
  const findings = [];
  for (const { css, offset } of styleBlocks(source, filename)) {
    const colorRe = /#[0-9a-fA-F]{3,8}\b|\brgba?\(/g;
    let match;
    while ((match = colorRe.exec(css)) !== null) {
      // Scan the whole prefix (not just the current line) so multiline
      // color-mix()/var() formatting is handled. Find the innermost
      // still-unclosed var()/color-mix() — check every occurrence, since an
      // inner var() may have closed while the outer color-mix() is still
      // open, and vice versa.
      const prefix = css.slice(0, match.index);
      const fnRe = /(?:var|color-mix)\(/g;
      let fn;
      let innermostOpenFn = null;
      while ((fn = fnRe.exec(prefix)) !== null) {
        const between = prefix.slice(fn.index);
        const open = (between.match(/\(/g) ?? []).length;
        const close = (between.match(/\)/g) ?? []).length;
        if (open > close) innermostOpenFn = fn[0];
      }
      if (innermostOpenFn === "var(") continue;
      if (innermostOpenFn === "color-mix(") {
        if (/^#(?:000|000000|fff|ffffff)$/i.test(match[0])) continue;
        findings.push({
          rule: "raw-color",
          line: lineOfIndex(source, offset + match.index),
          message: `raw color ${match[0].replace("(", "(…)")} inside color-mix() — only #000/#fff shade constants are allowed there; mix a theme token instead`,
        });
        continue;
      }
      findings.push({
        rule: "raw-color",
        line: lineOfIndex(source, offset + match.index),
        message: `raw color ${match[0].replace("(", "(…)")} — use a kit-ui theme token (var(--accent-*, --bg-*, --text-*, --border-*))`,
      });
    }
  }
  return findings;
}

function selectorTargetsControlState(selector, state) {
  const lastCompound =
    selector
      .replace(/:not\([^()]*\)/g, "")
      .trim()
      .split(/[\s>+~]+/)
      .at(-1) ?? "";
  if (state === "disabled") {
    return lastCompound.includes(":disabled") || lastCompound.includes("[aria-disabled");
  }
  return lastCompound.includes(":active");
}

/** Return leaf CSS rules with source offsets in one pass. Leaf rules match the
 * old `selector { declarations }` behavior while also working inside at-rules.
 * Comments, strings, and escapes cannot contribute structural braces. */
function leafCssRules(css) {
  const rules = [];
  const stack = [];
  let segmentStart = 0;
  let i = 0;

  while (i < css.length) {
    const ch = css[i];
    if (ch === "\\") {
      i += 2;
      continue;
    }
    if (ch === "/" && css[i + 1] === "*") {
      const close = css.indexOf("*/", i + 2);
      i = close === -1 ? css.length : close + 2;
      continue;
    }
    if (ch === '"' || ch === "'") {
      let j = i + 1;
      while (j < css.length && css[j] !== ch) {
        if (css[j] === "\\") j += 1;
        j += 1;
      }
      i = Math.min(j + 1, css.length);
      continue;
    }
    if (ch === "{") {
      if (stack.length > 0) stack[stack.length - 1].hasChild = true;
      stack.push({
        selector: css.slice(segmentStart, i),
        bodyStart: i + 1,
        hasChild: false,
      });
      segmentStart = i + 1;
    } else if (ch === "}") {
      const rule = stack.pop();
      if (rule && !rule.hasChild) {
        rules.push({
          selector: rule.selector,
          body: css.slice(rule.bodyStart, i),
          bodyStart: rule.bodyStart,
        });
      }
      segmentStart = i + 1;
    }
    i += 1;
  }

  return rules;
}

/** Literal disabled opacity drifts from the shared state token. Only inspect
 * selectors that target the disabled control itself; dimming a descendant is
 * a separate visual treatment. */
export function checkHandRolledDisabledState(source, filename) {
  const findings = [];
  for (const { css, offset } of styleBlocks(source, filename)) {
    for (const rule of leafCssRules(css)) {
      const selectors = rule.selector.split(",");
      if (!selectors.some((selector) => selectorTargetsControlState(selector, "disabled"))) {
        continue;
      }
      const opacity = rule.body.match(/opacity:\s*([0-9]*\.?[0-9]+%?)/);
      if (!opacity) continue;
      findings.push({
        rule: "hand-rolled-disabled-state",
        line: lineOfIndex(source, offset + rule.bodyStart + opacity.index),
        message: `literal disabled opacity ${opacity[1]} — add kit-control-states to the native control or use var(--opacity-disabled) for a deliberate local rule`,
      });
    }
  }
  return findings;
}

/** Custom transforms on the active control bypass the shared press motion. */
export function checkHandRolledPressState(source, filename) {
  const findings = [];
  for (const { css, offset } of styleBlocks(source, filename)) {
    for (const rule of leafCssRules(css)) {
      const selectors = rule.selector.split(",");
      if (!selectors.some((selector) => selectorTargetsControlState(selector, "active"))) continue;
      const transform = rule.body.match(/transform:\s*([^;}]+)/);
      if (!transform || transform[1].trim() === "var(--press-transform)") continue;
      findings.push({
        rule: "hand-rolled-press-state",
        line: lineOfIndex(source, offset + rule.bodyStart + transform.index),
        message: `custom active transform ${transform[1].trim()} — add kit-control-states to the native control or use var(--press-transform)`,
      });
    }
  }
  return findings;
}

/** A fixed full-viewport overlay is almost always a hand-rolled modal. */
export function checkHandRolledModal(source, filename) {
  const findings = [];
  for (const { css, offset } of styleBlocks(source, filename)) {
    const hasFixed = /position:\s*fixed/.test(css);
    const insetMatch = css.match(/inset:\s*0/);
    if (hasFixed && insetMatch) {
      findings.push({
        rule: "hand-rolled-modal",
        line: lineOfIndex(source, offset + insetMatch.index),
        message: "full-viewport fixed overlay — use Modal (or FlashBanner) from @kenn-io/kit-ui",
      });
    }
  }
  return findings;
}

/** The browser's own confirm() blocks the page and cannot name its answers or
 * show a request that is running. A file that has a confirm of its own means
 * that one. */
export function checkNativeConfirm(source) {
  const findings = [];
  const ownConfirm =
    /\bfunction confirm\b|\b(?:const|let|var) confirm\b|\bimport\b[^;]*\bconfirm\b[^;]*\bfrom\b|[{,]\s*confirm\s*[,}=:]/.test(
      source,
    );
  const re = ownConfirm
    ? /\b(?:window|globalThis)\.confirm\(/g
    : /\b(?:window|globalThis)\.confirm\(|(?<![\w.$])confirm\(/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "native-confirm",
      line: lineOfIndex(source, match.index),
      message: "browser confirm() — use ConfirmDialog from @kenn-io/kit-ui",
    });
  }
  return findings;
}

/** dismissable + floatingPopoverStyle around a role="dialog" panel is what
 * Popover does. Menus and listboxes use the same helpers with other roles. */
export function checkHandRolledPopover(source) {
  const panel = source.search(/role="dialog"/);
  if (panel === -1) return [];
  if (!/\bdismissable\(/.test(source) || !/\bfloatingPopoverStyle\(/.test(source)) return [];
  return [
    {
      rule: "hand-rolled-popover",
      line: lineOfIndex(source, panel),
      message:
        "anchored dialog panel with its own dismissal and position — use Popover from @kenn-io/kit-ui",
    },
  ];
}

/** A rotate-to-360 keyframe is a hand-rolled spinner. */
export function checkHandRolledSpinner(source, filename) {
  const findings = [];
  for (const { css, offset } of styleBlocks(source, filename)) {
    const re = /@keyframes[\s\S]{0,300}?rotate\(360deg\)/g;
    let match;
    while ((match = re.exec(css)) !== null) {
      findings.push({
        rule: "hand-rolled-spinner",
        line: lineOfIndex(source, offset + match.index),
        message: "spin keyframes — use Spinner from @kenn-io/kit-ui",
      });
    }
  }
  return findings;
}

/** The popover card chrome (border-default + radius-md + shadow-lg on one
 * rule) is the library's floating-surface identity — theme.css ships it as
 * .kit-popover-card, so a hand-written copy should use the class instead.
 * Matching needs all three in one rule block: shadow-lg alone is also the
 * drawer/flash chrome, and border+radius alone is any card. */
export function checkHandRolledPopoverCard(source, filename) {
  const findings = [];
  for (const { css, offset } of styleBlocks(source, filename)) {
    const ruleRe = /\{[^{}]*\}/g;
    let match;
    while ((match = ruleRe.exec(css)) !== null) {
      const body = match[0];
      if (
        /border:[^;]*var\(--border-default\)/.test(body) &&
        /border-radius:\s*var\(--radius-md\)/.test(body) &&
        /box-shadow:\s*var\(--shadow-lg\)/.test(body)
      ) {
        findings.push({
          rule: "hand-rolled-popover-card",
          line: lineOfIndex(source, offset + match.index),
          message:
            "popover card chrome (border-default + radius-md + shadow-lg) — use the kit-popover-card class from @kenn-io/kit-ui/theme.css",
        });
      }
    }
  }
  return findings;
}

/** The three Card hierarchy recipes (inset / default / raised). Matching is
 * signature-exact — background + border + radius (+ shadow-sm for raised)
 * in one rule — so near-misses like TextInput's wrapper (bg-surface +
 * border-DEFAULT + radius-md) stay clean. The popover chrome (shadow-lg)
 * is the separate hand-rolled-popover-card rule. */
export function checkHandRolledCard(source, filename) {
  const findings = [];
  const levels = [
    {
      level: "inset",
      bg: "--bg-inset",
      border: "--border-muted",
      radius: "--radius-sm",
      shadow: null,
    },
    {
      level: "default",
      bg: "--bg-surface",
      border: "--border-muted",
      radius: "--radius-md",
      shadow: null,
    },
    {
      level: "raised",
      bg: "--bg-surface",
      border: "--border-default",
      radius: "--radius-lg",
      shadow: "--shadow-sm",
    },
  ];
  for (const { css, offset } of styleBlocks(source, filename)) {
    const ruleRe = /\{[^{}]*\}/g;
    let match;
    while ((match = ruleRe.exec(css)) !== null) {
      const body = match[0];
      for (const { level, bg, border, radius, shadow } of levels) {
        if (
          new RegExp(`background:[^;]*var\\(${bg}\\)`).test(body) &&
          new RegExp(`border:[^;]*var\\(${border}\\)`).test(body) &&
          new RegExp(`border-radius:\\s*var\\(${radius}\\)`).test(body) &&
          (shadow === null || new RegExp(`box-shadow:\\s*var\\(${shadow}\\)`).test(body))
        ) {
          findings.push({
            rule: "hand-rolled-card",
            line: lineOfIndex(source, offset + match.index),
            message: `card chrome (${bg.slice(2)} + ${border.slice(2)} + ${radius.slice(2)}) — use <Card level="${level}"> from @kenn-io/kit-ui`,
          });
          break;
        }
      }
    }
  }
  return findings;
}

/** Direct clipboard writes should go through copyToClipboard / CopyButton
 * (they handle the non-secure-context fallback). */
export function checkClipboard(source) {
  const findings = [];
  const re = /navigator\.clipboard\.writeText|execCommand\(\s*["']copy["']\s*\)/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "hand-rolled-clipboard",
      line: lineOfIndex(source, match.index),
      message: "direct clipboard write — use copyToClipboard or CopyButton from @kenn-io/kit-ui",
    });
  }
  return findings;
}

/** Custom combobox/listbox markup duplicates the dropdown components. */
export function checkCombobox(source) {
  const findings = [];
  const re = /role="(combobox|listbox)"/g;
  // A listbox in a file with a <textarea> is usually a mention/reference
  // autocomplete rather than a select — steer to the editor primitive too.
  const nearTextarea = /<textarea[\s>]/.test(source);
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "hand-rolled-dropdown",
      line: lineOfIndex(source, match.index),
      message: nearTextarea
        ? `role="${match[1]}" markup — use SelectDropdown, Typeahead, FilterDropdown, or MentionTextarea from @kenn-io/kit-ui`
        : `role="${match[1]}" markup — use SelectDropdown, Typeahead, or FilterDropdown from @kenn-io/kit-ui`,
    });
  }
  return findings;
}

/** Raw <kbd> elements duplicate KbdBadge. */
export function checkKbd(source) {
  const findings = [];
  const re = /<kbd[\s>]/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "hand-rolled-kbd",
      line: lineOfIndex(source, match.index),
      message: "raw <kbd> element — use KbdBadge from @kenn-io/kit-ui",
    });
  }
  return findings;
}

/** A pane-resize cursor in styles is a hand-rolled pane splitter. */
export function checkHandRolledSplitter(source, filename) {
  const findings = [];
  for (const { css, offset } of styleBlocks(source, filename)) {
    const re = /cursor:\s*(?:col|row)-resize/g;
    let match;
    while ((match = re.exec(css)) !== null) {
      findings.push({
        rule: "hand-rolled-splitter",
        line: lineOfIndex(source, offset + match.index),
        message:
          "pane-resize divider — use SplitResizeHandle (or CollapsibleSidebar) from @kenn-io/kit-ui",
      });
    }
  }
  return findings;
}

/** A segmented-control/seg-btn pattern that consumer apps repeat inline. Matches
 * only class attributes and CSS selectors, not prose or identifiers. */
export function checkHandRolledSegmented(source) {
  const findings = [];
  const re = /class="[^"]*\b(?:segmented-control|seg-btn)\b|\.(?:segmented-control|seg-btn)\b/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "hand-rolled-segmented",
      line: lineOfIndex(source, match.index),
      message: "segmented-control markup — use SegmentedControl from @kenn-io/kit-ui",
    });
  }
  return findings;
}

/** Hand-rolled hover tooltips duplicate Tooltip. role="tooltip" is the
 * reliable marker: any conformant custom tooltip must carry it. */
export function checkHandRolledTooltip(source) {
  const findings = [];
  const re = /role="tooltip"/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "hand-rolled-tooltip",
      line: lineOfIndex(source, match.index),
      message: 'role="tooltip" markup — use Tooltip from @kenn-io/kit-ui',
    });
  }
  return findings;
}

/** Hand-rolled `<details>` disclosures duplicate Disclosure, which adds
 * the chevron, focus ring, deep-link anchors, and Accordion grouping on
 * the same native element. Matches the opening tag only. */
export function checkHandRolledDisclosure(source) {
  const findings = [];
  const re = /<details[\s>]/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "hand-rolled-disclosure",
      line: lineOfIndex(source, match.index),
      message: "<details> markup — use Disclosure (or Accordion for a group) from @kenn-io/kit-ui",
    });
  }
  return findings;
}

/** Hand-rolled tab strips duplicate Tabs. role="tablist" is the reliable
 * marker: a conformant custom tab strip must carry it. */
export function checkHandRolledTabs(source) {
  const findings = [];
  const re = /role="tablist"/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "hand-rolled-tabs",
      line: lineOfIndex(source, match.index),
      message: 'role="tablist" markup — use Tabs from @kenn-io/kit-ui',
    });
  }
  return findings;
}

/** Hand-rolled bottom status bars duplicate StatusBar. Matches the class
 * name both apps converged on; kit-status-bar (the library's own class,
 * e.g. in retheming CSS) is exempt. */
export function checkHandRolledStatusBar(source) {
  const findings = [];
  const re = /class="[^"]*(?<!kit-)\bstatus-bar\b|\.(?<!kit-)status-bar\b/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "hand-rolled-status-bar",
      line: lineOfIndex(source, match.index),
      message: "status-bar markup — use StatusBar from @kenn-io/kit-ui",
    });
  }
  return findings;
}

/** Hand-rolled app header bars duplicate TopBar. Matches the class names
 * both apps' AppHeaders converged on (app-header / header-left /
 * header-right); kit-top-bar is exempt. */
export function checkHandRolledTopBar(source) {
  const findings = [];
  const re =
    /class="[^"]*\b(?:app-header|header-left|header-right)\b|\.(?:app-header|header-left|header-right)\b/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "hand-rolled-top-bar",
      line: lineOfIndex(source, match.index),
      message: "app-header markup — use TopBar from @kenn-io/kit-ui",
    });
  }
  return findings;
}

/** Hand-rolled page headers duplicate PageHeader, and the copies tend to draw
 * a rule under the title that doubles with the first bordered block below.
 * Matches page-header / page-heading class names; kit-page-header is exempt. */
export function checkHandRolledPageHeader(source) {
  const findings = [];
  const re = /class="[^"]*(?<!kit-)\bpage-head(?:er|ing)\b|\.(?<!kit-)page-head(?:er|ing)\b/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "hand-rolled-page-header",
      line: lineOfIndex(source, match.index),
      message: "page-header markup — use PageHeader from @kenn-io/kit-ui",
    });
  }
  return findings;
}

/** Hand-rolled square icon buttons duplicate IconButton. Matches the
 * icon-btn / icon-button class names both apps converged on;
 * kit-icon-button is exempt. */
export function checkHandRolledIconButton(source) {
  const findings = [];
  // (?!-) keeps suffixed names like .icon-button-group from matching.
  const re =
    /class=["'][^"']*(?<!kit-)\bicon-(?:btn|button)(?!-)\b|\.(?<!kit-)icon-(?:btn|button)(?!-)\b/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "hand-rolled-icon-button",
      line: lineOfIndex(source, match.index),
      message: "icon-button markup — use IconButton from @kenn-io/kit-ui",
    });
  }
  return findings;
}

/** Hand-rolled code-block cards duplicate CodeBlock. Matches the
 * .code-block class both apps converged on (a pre wrapper with copy
 * button + language label); kit-code-block is exempt. */
export function checkHandRolledCodeBlock(source) {
  const findings = [];
  // (?!-) keeps suffixed names like .code-block-list from matching.
  const re = /class=["'][^"']*(?<!kit-)\bcode-block(?!-)\b|\.(?<!kit-)code-block(?!-)\b/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "hand-rolled-code-block",
      line: lineOfIndex(source, match.index),
      message: "code-block markup — use CodeBlock from @kenn-io/kit-ui",
    });
  }
  return findings;
}

/** Commands beside copy controls can use the shared row. */
const COPY_CODE = String.raw`<(?<tag>code|pre)\b[^>]*>(?:(?!<(?:code|pre)\b|<\/\k<tag>\s*>)[\s\S])*<\/\k<tag>\s*>`;
const COPY_ATTRS = String.raw`(?:[^>{]|\{[^{}]*\})*`;
const COPY_CONTROL = String.raw`(?:<CopyButton\b${COPY_ATTRS}\/>|<(?<btn>Button|button)\b${COPY_ATTRS}(?:\blabel=["']Copy["']${COPY_ATTRS}\/>|\b(?:aria-label|ariaLabel)=["']Copy[^"']*["']${COPY_ATTRS}\/>|>\s*Copy\s*<\/\k<btn>\s*>))`;
const COPY_PATTERNS = [
  new RegExp(String.raw`${COPY_CODE}\s*${COPY_CONTROL}`, "g"),
  new RegExp(String.raw`${COPY_CONTROL}\s*${COPY_CODE}`, "g"),
];

export function checkHandRolledCopyCommand(source) {
  const code = blankComments(source);
  const lines = new Set();
  for (const pattern of COPY_PATTERNS) {
    for (const match of code.matchAll(pattern)) lines.add(lineOfIndex(source, match.index));
  }
  return [...lines].map((line) => ({
    rule: "hand-rolled-copy-command",
    line,
    message:
      "code beside a copy button — use CopyCommand (or CopyValue inside a sentence, CodeBlock for a file excerpt) from @kenn-io/kit-ui",
  }));
}

/** Hand-rolled empty/placeholder states duplicate EmptyState. `missing-data`
 * is the name such a block often has for a whole page. */
export function checkHandRolledEmptyState(source) {
  const findings = [];
  const re =
    /class="[^"]*(?<!kit-)\b(empty-state|missing-data)\b|\.(?<!kit-)(empty-state|missing-data)\b/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "hand-rolled-empty-state",
      line: lineOfIndex(source, match.index),
      message:
        'empty-state markup — use EmptyState from @kenn-io/kit-ui (align="top" for a whole page or panel under its header)',
    });
  }
  return findings;
}

/** Hand-rolled failed-load messages duplicate LoadError. */
export function checkHandRolledLoadError(source) {
  const findings = [];
  const re =
    /class=["'][^"']*(?<![\w-])(load-error|load-failed)(?![\w-])|\.(load-error|load-failed)(?![\w-])/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "hand-rolled-load-error",
      line: lineOfIndex(source, match.index),
      message:
        'failed-load markup — use LoadError from @kenn-io/kit-ui (align="top" for a whole page or panel under its header)',
    });
  }
  return findings;
}

/** Hand-rolled image preview panels duplicate ImagePreview. Matches
 * image-preview class names (including prefixed diff-image-preview);
 * kit-image-preview is exempt. */
export function checkHandRolledImagePreview(source) {
  const findings = [];
  // [\w-]* lets prefixed selectors like .diff-image-preview match too.
  const re = /class=["'][^"']*(?<!kit-)\bimage-preview\b|\.[\w-]*(?<!kit-)\bimage-preview\b/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "hand-rolled-image-preview",
      line: lineOfIndex(source, match.index),
      message: "image preview markup — use ImagePreview from @kenn-io/kit-ui",
    });
  }
  return findings;
}

/** Native `<video controls>` players duplicate VideoPlayer, whose control
 * bar adds expanding into MediaViewer; the browser's controls can't take
 * that button. Matches a `<video>` tag with a `controls` attribute, unless
 * it is `controls={false}`. */
const NATIVE_VIDEO_CONTROLS = /<video\b[^>]*\scontrols(?!\s*=\s*\{\s*false\s*\})\b/gi;

export function checkHandRolledVideoPlayer(source) {
  const findings = [];
  for (const match of source.matchAll(NATIVE_VIDEO_CONTROLS)) {
    findings.push({
      rule: "hand-rolled-video-player",
      line: lineOfIndex(source, match.index),
      message: "native video controls — use VideoPlayer from @kenn-io/kit-ui",
    });
  }
  return findings;
}

/** Hand-rolled lightboxes (expanded image/diagram overlays) duplicate
 * MediaViewer, which adds pan/zoom and paging through the page's other
 * media. Matches a `lightbox` class token (whole, or a hyphenated segment
 * like `image-lightbox`) in class attributes and `className` assignments,
 * and as a class selector (`.lightbox`, `div.image-lightbox`) in
 * stylesheets — CSS files and `<style>` blocks, outside comments and
 * quoted values — and inside string literals (`querySelector(".lightbox")`).
 * Script code outside strings is never matched, so property access such
 * as `settings.lightbox` is not a finding. */
const LIGHTBOX_CLASS_ATTRIBUTE =
  /class(?:Name)?\s*=\s*["'`](?:[^"'`]*[\s-])?lightbox(?![a-z0-9])/gi;
const LIGHTBOX_SELECTOR = /\.(?:[\w-]*-)?lightbox(?![a-z0-9])/gi;
// The file types kit-ui-check's directory walk yields.
const STYLESHEET_FILE = /\.css$/i;
const STYLE_BLOCK = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
// A complete string literal, escapes included: quotes on one line,
// template literals across lines.
const STRING_LITERAL = /(["'])((?:\\.|(?!\1)[^\\\n])*)\1|`((?:\\.|[^\\`])*)`/g;
// Stylesheet text that holds no selectors: comments and quoted values.
const CSS_NON_SELECTOR = /\/\*[\s\S]*?\*\/|(["'])(?:\\.|(?!\1)[^\\\n])*\1/g;

export function checkHandRolledLightbox(source, filename = "") {
  const starts = new Set();
  for (const match of source.matchAll(LIGHTBOX_CLASS_ATTRIBUTE)) starts.add(match.index);
  const scan = (text, offset) => {
    for (const match of text.matchAll(LIGHTBOX_SELECTOR)) starts.add(offset + match.index);
  };
  // Blank out comments and quoted values, keeping offsets (and lines).
  const scanStylesheet = (text, offset) =>
    scan(
      text.replace(CSS_NON_SELECTOR, (match) => match.replace(/[^\n]/g, " ")),
      offset,
    );
  if (STYLESHEET_FILE.test(filename)) {
    scanStylesheet(source, 0);
  } else {
    for (const match of source.matchAll(STYLE_BLOCK)) {
      scanStylesheet(match[1], match.index + match[0].indexOf(">") + 1);
    }
    // Strings in script and markup; style blocks were scanned above.
    const outsideStyles = source.replace(STYLE_BLOCK, (match) => match.replace(/[^\n]/g, " "));
    for (const match of outsideStyles.matchAll(STRING_LITERAL)) {
      scan(match[2] ?? match[3], match.index + 1);
    }
  }
  return [...starts]
    .sort((a, b) => a - b)
    .map((index) => ({
      rule: "hand-rolled-lightbox",
      line: lineOfIndex(source, index),
      message:
        "hand-rolled lightbox — use MediaViewer, ImagePreview, or initMarkdownImageViewer from @kenn-io/kit-ui (pan/zoom, paging)",
    }));
}

/** Custom sortable table headers duplicate TableHeaderCell. */
export function checkHandRolledTableSort(source) {
  const findings = [];
  const re = /aria-sort=/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "hand-rolled-table-sort",
      line: lineOfIndex(source, match.index),
      message: "hand-rolled sortable header — use Table + TableHeaderCell from @kenn-io/kit-ui",
    });
  }
  return findings;
}

/** End of the tag that opens at `start` (index just past its `>`), skipping
 * `>` inside quoted attribute values and `{…}` expressions. */
function tagEnd(source, start) {
  let depth = 0;
  let quote = null;
  for (let i = start; i < source.length; i += 1) {
    const char = source[i];
    if (quote) {
      if (char === quote) quote = null;
    } else if (char === "{") depth += 1;
    else if (char === "}") depth = Math.max(0, depth - 1);
    else if (depth === 0 && (char === '"' || char === "'")) quote = char;
    else if (depth === 0 && char === ">") return i + 1;
  }
  return source.length;
}

/** A tag's attributes by name, read from the text between its name and its
 * `>`: true for a bare `name` or a `{name}` shorthand, otherwise the raw
 * value with its quotes or braces. Spreads are skipped. */
function parseAttrs(attrs) {
  const found = new Map();
  let i = 0;
  const skipSpace = () => {
    while (i < attrs.length && /\s/.test(attrs[i])) i += 1;
  };
  const skipBraces = () => {
    let depth = 0;
    for (; i < attrs.length; i += 1) {
      if (attrs[i] === "{") depth += 1;
      else if (attrs[i] === "}" && --depth === 0) {
        i += 1;
        return;
      }
    }
  };
  for (skipSpace(); i < attrs.length; skipSpace()) {
    const start = i;
    if (attrs[i] === "{") {
      skipBraces();
      const shorthand = /^\{\s*([\w$]+)\s*\}$/.exec(attrs.slice(start, i));
      if (shorthand) found.set(shorthand[1], true);
      continue;
    }
    const name = /^[^\s=/>{"']+/.exec(attrs.slice(i))?.[0];
    if (!name) {
      i += 1;
      continue;
    }
    i += name.length;
    skipSpace();
    if (attrs[i] !== "=") {
      found.set(name, true);
      continue;
    }
    i += 1;
    skipSpace();
    const valueStart = i;
    if (attrs[i] === "{") skipBraces();
    else if (attrs[i] === '"' || attrs[i] === "'") {
      const close = attrs.indexOf(attrs[i], i + 1);
      i = close < 0 ? attrs.length : close + 1;
    } else while (i < attrs.length && !/[\s/>]/.test(attrs[i])) i += 1;
    found.set(name, attrs.slice(valueStart, i));
  }
  return found;
}

/** The text of a static attribute value (`"x"`, `'x'`, `{"x"}`, or bare
 * `x`), or null for an expression, a bare attribute, or no attribute. */
function literal(value) {
  if (typeof value !== "string") return null;
  const quoted = /^(["'])([^]*)\1$/.exec(value) ?? /^\{\s*(["'`])([^"'`\\$]*)\1\s*\}$/.exec(value);
  if (quoted) return quoted[2];
  return /^[^"'{]/.test(value) ? value : null;
}

/** The text a header's children show: markup tags, Svelte block tags
 * (`{#if}`, `{:else}`, `{/if}`), `{@const}` declarations, and `kit-sr-only`
 * elements removed. Tags end with tagEnd, so a `>` inside an attribute
 * expression stays inside its tag. */
function visibleText(content) {
  let text = "";
  for (let i = 0; i < content.length;) {
    if (content[i] === "<" && /[A-Za-z/!]/.test(content[i + 1] ?? "")) {
      const end = tagEnd(content, i + 1);
      const tag = content.slice(i, end);
      const name = /^<([A-Za-z][\w.-]*)/.exec(tag)?.[1];
      i = end;
      const classes = name && literal(parseAttrs(tag.slice(name.length + 1, -1)).get("class"));
      if (name && !tag.endsWith("/>") && classes?.split(/\s+/).includes("kit-sr-only")) {
        const close = content.indexOf(`</${name}>`, i);
        i = close < 0 ? content.length : close + name.length + 3;
      }
    } else {
      text += content[i];
      i += 1;
    }
  }
  return text.replace(/\{(?:[#:/]|@const\s)[^}]*\}/g, "").trim();
}

/** Every table with a header must sort. A labeled TableHeaderCell needs
 * `sort={…} column="…"` (TableSort) or `sortable`; a raw `<th>` with visible
 * text cannot sort at all. The one exception is a `<Table unsorted>` (or
 * `<VirtualTable unsorted>`), which opts out explicitly. Headers with no
 * visible text (a checkbox or actions column) and row headers
 * (`scope="row"`) are exempt. */
export function checkUnsortedTableHeader(source, filename) {
  if (!filename.endsWith(".svelte")) return [];
  // Blank out comments so commented-out markup is not checked.
  const code = source.replace(/<!--[\s\S]*?-->/g, (comment) => comment.replace(/[^\n]/g, " "));
  const findings = [];
  const re = /<(TableHeaderCell|th)(?=[\s/>])/g;
  let match;
  while ((match = re.exec(code)) !== null) {
    const name = match[1];
    const end = tagEnd(code, match.index + match[0].length);
    const attrs = code.slice(match.index + match[0].length, end - 1);
    let content = "";
    if (!attrs.trimEnd().endsWith("/")) {
      const close = code.indexOf(`</${name}>`, end);
      content = code.slice(end, close < 0 ? end : close);
    }
    const attributes = parseAttrs(attrs);
    const sortable =
      name === "TableHeaderCell" &&
      (attributes.has("sort") ||
        (attributes.has("sortable") &&
          !/^\{\s*false\s*\}$/.test(String(attributes.get("sortable")))));
    if (sortable) continue;
    const scope = literal(attributes.get("scope"));
    if (scope === "row" || scope === "rowgroup") continue;
    const visible =
      (attributes.has("label") && literal(attributes.get("label")) !== "") ||
      visibleText(content) !== "";
    if (!visible) continue;
    const before = code.slice(0, match.index);
    const opening = [...before.matchAll(/<(?:Virtual)?Table(?=[\s>])/g)].at(-1);
    const tableAt = opening?.index ?? -1;
    if (opening && !/<\/(?:Virtual)?Table>/.test(before.slice(tableAt))) {
      const tableStart = tableAt + opening[0].length;
      const tableAttrs = code.slice(tableStart, tagEnd(code, tableStart) - 1);
      const unsorted = parseAttrs(tableAttrs).get("unsorted");
      if (unsorted !== undefined && !/^\{\s*false\s*\}$/.test(String(unsorted))) continue;
    }
    findings.push({
      rule: "unsorted-table-header",
      line: lineOfIndex(source, match.index),
      message:
        name === "th"
          ? "table header that cannot sort — use Table + TableHeaderCell with TableSort from @kenn-io/kit-ui"
          : 'table header without sorting — pass sort={tableSort} column="…" (TableSort) or sortable; or opt the table out with <Table unsorted>',
    });
  }
  return findings;
}

/** Hand-rolled search inputs duplicate SearchInput. type="search" is the
 * reliable marker; the class names are established consumer patterns.
 * kit-search-input (the library's own class) is exempt. */
export function checkHandRolledSearchInput(source) {
  const findings = [];
  const re =
    /type="search"|class=["'][^"']*(?<!kit-)\bsearch-(?:input|box|field)\b|\.(?<!kit-)search-(?:input|box|field)\b/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "hand-rolled-search-input",
      line: lineOfIndex(source, match.index),
      message: "search input markup — use SearchInput from @kenn-io/kit-ui",
    });
  }
  return findings;
}

/** Native date inputs duplicate the calendar components (and render
 * platform chrome that ignores the theme). */
export function checkHandRolledDateInput(source) {
  const findings = [];
  const re = /type="(date|datetime-local)"/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "hand-rolled-date-input",
      line: lineOfIndex(source, match.index),
      message: `type="${match[1]}" input — use DatePicker (one date), DateRangePicker, or Calendar from @kenn-io/kit-ui`,
    });
  }
  return findings;
}

/** Native number inputs duplicate NumberInput: they render platform
 * spinner buttons and size themselves apart from the other fields. */
export function checkHandRolledNumberInput(source) {
  const findings = [];
  const re = /type=(["'])number\1/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "hand-rolled-number-input",
      line: lineOfIndex(source, match.index),
      message: 'type="number" input — use NumberInput from @kenn-io/kit-ui',
    });
  }
  return findings;
}

/** Native color inputs render unthemed platform chrome and offer no hex
 * entry or quick picks. */
export function checkHandRolledColorInput(source) {
  const findings = [];
  const re = /type="color"/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "hand-rolled-color-input",
      line: lineOfIndex(source, match.index),
      message: 'type="color" input — use ColorInput from @kenn-io/kit-ui',
    });
  }
  return findings;
}

/** Hand-rolled toasts/snackbars duplicate FlashBanner + the flash store.
 * \b also matches inside compounds like undo-toast. */
export function checkHandRolledToast(source) {
  const findings = [];
  const re = /class=["'][^"']*\b(?:toast|snackbar)\b|\.(?:[a-z-]+-)?(?:toast|snackbar)\b/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "hand-rolled-toast",
      line: lineOfIndex(source, match.index),
      message: "toast/snackbar markup — use FlashBanner and the flash store from @kenn-io/kit-ui",
    });
  }
  return findings;
}

/** Hand-rolled slide-in drawers and explicit inline bottom-panel patterns
 * duplicate DetailDrawer, BottomDock or, for app navigation, AppSidebar. Other
 * drawer-* and generic dock names are left alone; kit component classes are
 * exempt. */
export function checkHandRolledDrawer(source) {
  const findings = [];
  const drawerPart =
    "drawer(?:-(?:panel|backdrop|overlay|header|body|footer|title|content)\\b|\\b(?!-))";
  const re = new RegExp(
    `class=["'][^"']*(?<!kit-)(?<!kit-detail-)\\b${drawerPart}|\\.(?<!kit-detail-)${drawerPart}`,
    "g",
  );
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "hand-rolled-drawer",
      line: lineOfIndex(source, match.index),
      message:
        "drawer/bottom-panel markup — use DetailDrawer for overlay side sheets, BottomDock for inline bottom panels or AppSidebar for app navigation from @kenn-io/kit-ui",
    });
  }

  const bottomClasses = new Set(["bottom-dock", "bottom-panel", "bottom-tray"]);
  const classRe = /class=["']([^"']*)["']/g;
  while ((match = classRe.exec(source)) !== null) {
    if (!match[1].split(/\s+/).some((name) => bottomClasses.has(name))) continue;
    findings.push({
      rule: "hand-rolled-drawer",
      line: lineOfIndex(source, match.index),
      message:
        "drawer/bottom-panel markup — use DetailDrawer for overlay side sheets, BottomDock for inline bottom panels or AppSidebar for app navigation from @kenn-io/kit-ui",
    });
  }

  const bottomSelectorRe = /\.(?:bottom-dock|bottom-panel|bottom-tray)(?=$|[\s),.#:[>+~{])/g;
  while ((match = bottomSelectorRe.exec(source)) !== null) {
    findings.push({
      rule: "hand-rolled-drawer",
      line: lineOfIndex(source, match.index),
      message:
        "drawer/bottom-panel markup — use DetailDrawer for overlay side sheets, BottomDock for inline bottom panels or AppSidebar for app navigation from @kenn-io/kit-ui",
    });
  }
  return findings;
}

/** Hand-rolled find bars duplicate FindBar; kit-find-bar is exempt. */
export function checkHandRolledFindBar(source) {
  const findings = [];
  const re = /class=["'][^"']*(?<!kit-)\bfind-bar\b|\.(?<!kit-)find-bar\b/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "hand-rolled-find-bar",
      line: lineOfIndex(source, match.index),
      message: "find-bar markup — use FindBar from @kenn-io/kit-ui",
    });
  }
  return findings;
}

/** Hand-rolled shortcut help dialogs duplicate ShortcutSheet; kit-shortcut-sheet is exempt. */
export function checkHandRolledShortcutSheet(source) {
  const findings = [];
  const re =
    /<(?:div|section|dialog|aside)\b[^>]*\bclass=["'][^"']*(?<!kit-)\b(?:keyboard-)?shortcuts?-(?:sheet|modal|dialog|overlay|list|body|cheat-?sheet)\b/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "hand-rolled-shortcut-sheet",
      line: lineOfIndex(source, match.index),
      message: "shortcut help dialog markup — use ShortcutSheet from @kenn-io/kit-ui",
    });
  }
  return findings;
}

/** Hand-rolled status dots duplicate StatusDot; kit-status-dot is exempt. */
export function checkHandRolledStatusDot(source) {
  const findings = [];
  const re = /class=["'][^"']*(?<!kit-)\bstatus-dot\b|\.(?<!kit-)status-dot\b/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "hand-rolled-status-dot",
      line: lineOfIndex(source, match.index),
      message: "status-dot markup — use StatusDot from @kenn-io/kit-ui",
    });
  }
  return findings;
}

/** Hand-rolled folder pickers duplicate FolderBrowser. */
export function checkHandRolledFolderBrowser(source) {
  const findings = [];
  const hasPickerControls =
    /(?:aria-label|ariaLabel)=["']folder path["']/i.test(source) && /<button\b/i.test(source);
  const re =
    /class=["'][^"']*?(?<![\w-])(?!kit-)(?:[\w-]*[-_])?(?:folders?|directory)-(?:list|picker|browser|frame)(?![\w-])|(?<![\w$)\]?])\.(?!kit-)(?:[\w-]*[-_])?(?:folders?|directory)-(?:list|picker|browser|frame)(?![\w-])/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    if (!hasPickerControls) continue;
    findings.push({
      rule: "hand-rolled-folder-browser",
      line: lineOfIndex(source, match.index),
      message: "folder picker markup — use FolderBrowser from @kenn-io/kit-ui",
    });
  }
  return findings;
}

/** Hand-rolled avatars duplicate Avatar. Matches an avatar class name on its
 * own or as the last part of a longer one (identity-avatar,
 * user-picker__avatar); kit-avatar and suffixed names such as avatar-stack
 * are exempt. The selector form skips member access like user.avatar. */
export function checkHandRolledAvatar(source) {
  const findings = [];
  const re =
    /class=["'][^"']*?(?<![\w-])(?!kit-)(?:[\w-]*[-_])?avatar(?![\w-])|(?<![\w$)\]?])\.(?!kit-)(?:[\w-]*[-_])?avatar(?![\w-])/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "hand-rolled-avatar",
      line: lineOfIndex(source, match.index),
      message: "avatar markup — use Avatar from @kenn-io/kit-ui",
    });
  }
  return findings;
}

/** Hand-rolled sidebar toggles duplicate SidebarToggle; kit-sidebar-toggle
 * is exempt. */
export function checkHandRolledSidebarToggle(source) {
  const findings = [];
  const re = /class=["'][^"']*(?<!kit-)\bsidebar-toggle\b|\.(?<!kit-)sidebar-toggle\b/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "hand-rolled-sidebar-toggle",
      line: lineOfIndex(source, match.index),
      message: "sidebar-toggle markup — use SidebarToggle from @kenn-io/kit-ui",
    });
  }
  return findings;
}

/** Raw native inputs of one type (bare markup, input[type=…] selectors, or
 * type-scoped accent-color styling) that duplicate a drawn kit-ui control.
 * accent-color on OTHER controls (range sliders, progress) is legitimate —
 * theme.css sets it globally — so the CSS signal requires a selector that
 * names the input type.
 * @param {string} source
 * @param {string} filename
 * @param {{ type: string, rule: string, replacement: string }} options */
function handRolledNativeInput(source, filename, { type, rule, replacement }) {
  const findings = [];
  // [^<>] (not [^>]) so a failed attempt can't rescan past the next tag —
  // the checker runs over arbitrary project files, so its regexes must
  // stay linear on pathological inputs (CodeQL js/polynomial-redos).
  const markupRe = new RegExp(`<input\\b[^<>]*type=["']${type}["']`, "g");
  const selectorRe = new RegExp(`input\\[type=["']?${type}["']?\\]`);
  const namedRe = new RegExp(type, "i");
  let match;
  while ((match = markupRe.exec(source)) !== null) {
    findings.push({
      rule,
      line: lineOfIndex(source, match.index),
      message: `native ${type} markup — use ${replacement} from @kenn-io/kit-ui`,
    });
  }
  for (const { css, offset } of styleBlocks(source, filename)) {
    // Single linear pass over selector { body } pairs. Constraints, in
    // order of discovery: a backtracking selector regex is polynomial on
    // brace-free inputs (same CodeQL rule as above); a flat next-brace
    // walk misses rules nested in @media/@supports; and re-slicing each
    // frame's full body on `}` is quadratic on deep nesting AND blames
    // descendant declarations on ancestor selectors (a range slider's
    // accent-color inside `.checkbox-zone { … }` is not a checkbox).
    // So: comments and quoted strings are skipped up front (their braces
    // aren't structural), text accumulates only into the innermost open
    // frame, and each rule is judged on its OWN selector + declarations.
    const baseLine = lineOfIndex(source, offset);
    const stack = [];
    let line = 0; // newlines seen so far within this block
    let pending = ""; // non-skipped text since the last structural brace
    let declEnd = 0; // pending length as of the last STRUCTURAL semicolon
    let segStart = 0;
    let i = 0;
    while (i < css.length) {
      const ch = css[i];
      if (ch === "\n") {
        line += 1;
        i += 1;
        continue;
      }
      if (ch === "\\") {
        // A CSS escape neutralizes the next character — `.foo\;bar` is a
        // class name, not a declaration boundary. Step over both; the
        // escaped text stays in the segment.
        if (css[i + 1] === "\n") line += 1;
        i += 2;
        continue;
      }
      if (ch === "/" && css[i + 1] === "*") {
        pending += css.slice(segStart, i);
        const close = css.indexOf("*/", i + 2);
        const stop = close === -1 ? css.length : close + 2;
        for (let j = i; j < stop; j += 1) if (css[j] === "\n") line += 1;
        i = segStart = stop;
        continue;
      }
      if (ch === '"' || ch === "'") {
        // Quoted text stays in the segment (attribute selectors like
        // input[type="checkbox"] must keep matching) but is stepped over
        // wholesale so a brace or semicolon in a string isn't structural.
        let j = i + 1;
        while (j < css.length && css[j] !== ch) {
          if (css[j] === "\n") line += 1;
          if (css[j] === "\\") j += 1;
          j += 1;
        }
        i = Math.min(j + 1, css.length);
        continue;
      }
      if (ch === ";") {
        // Declaration boundary, recorded during the scan so semicolons
        // hidden in quoted attribute values can't split a selector.
        declEnd = pending.length + (i - segStart) + 1;
      } else if (ch === "{") {
        pending += css.slice(segStart, i);
        // Split at the last structural semicolon: complete declarations
        // before it stay with the parent; the tail is the child's
        // selector (or an at-rule prelude — which must NOT reach the
        // parent's declaration text, else `@supports (accent-color:…)`
        // reads as a parent declaration).
        const selector = pending.slice(declEnd);
        if (stack.length > 0) stack[stack.length - 1].direct += pending.slice(0, declEnd);
        stack.push({ selector, line, direct: "" });
        pending = "";
        declEnd = 0;
        segStart = i + 1;
      } else if (ch === "}") {
        pending += css.slice(segStart, i);
        const frame = stack.pop();
        if (frame) {
          frame.direct += pending;
          const selectsType = selectorRe.test(frame.selector);
          const typeAccent = namedRe.test(frame.selector) && frame.direct.includes("accent-color:");
          if (selectsType || typeAccent) {
            findings.push({
              rule,
              line: baseLine + frame.line,
              message: `styled native ${type} — use ${replacement} from @kenn-io/kit-ui`,
            });
          }
        }
        pending = "";
        declEnd = 0;
        segStart = i + 1;
      }
      i += 1;
    }
  }
  return findings;
}

/** Raw native checkboxes duplicate Checkbox/Toggle. kit-ui's own Markdown
 * component already styles rendered task-list checkboxes. */
export function checkHandRolledCheckbox(source, filename) {
  return handRolledNativeInput(source, filename, {
    type: "checkbox",
    rule: "hand-rolled-checkbox",
    replacement: "Checkbox (or Toggle for on/off settings)",
  });
}

/** Raw native radios duplicate RadioGroup. */
export function checkHandRolledRadio(source, filename) {
  return handRolledNativeInput(source, filename, {
    type: "radio",
    rule: "hand-rolled-radio",
    replacement: "RadioGroup (or SegmentedControl for inline view switches)",
  });
}

/** Hand-built switches (role="switch" plus a track/knob) duplicate Toggle. */
export function checkHandRolledToggle(source) {
  const findings = [];
  const re = /role=["']switch["']/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "hand-rolled-toggle",
      line: lineOfIndex(source, match.index),
      message: 'role="switch" markup — use Toggle from @kenn-io/kit-ui',
    });
  }
  return findings;
}

/** The visually-hidden clip recipe is shipped as .kit-sr-only in theme.css. */
export function checkHandRolledSrOnly(source, filename) {
  const findings = [];
  for (const { css, offset } of styleBlocks(source, filename)) {
    const re = /clip:\s*rect\(0|clip-path:\s*inset\(50%\)/g;
    let match;
    while ((match = re.exec(css)) !== null) {
      findings.push({
        rule: "hand-rolled-sr-only",
        line: lineOfIndex(source, offset + match.index),
        message:
          "visually-hidden clip recipe — use the kit-sr-only class from @kenn-io/kit-ui/theme.css",
      });
    }
  }
  return findings;
}

/** Overlay-scale z-index literals should come from the z token ladder so
 * app overlays stack predictably against library popovers/tooltips. Small
 * literals (<100) are legitimate local stacking. */
export function checkRawZIndex(source, filename) {
  const findings = [];
  for (const { css, offset } of styleBlocks(source, filename)) {
    const re = /z-index:\s*(\d+)/g;
    let match;
    while ((match = re.exec(css)) !== null) {
      if (Number(match[1]) < 100) continue;
      findings.push({
        rule: "raw-z-index",
        line: lineOfIndex(source, offset + match.index),
        message: `z-index ${match[1]} — use the z tokens from kit-ui theme.css (var(--z-popover)/var(--z-overlay): 1000, var(--z-tooltip): 1100)`,
      });
    }
  }
  return findings;
}

/** Manual dark-mode wiring (prefers-color-scheme media queries, toggling a
 * dark class by hand) bypasses the theme store — tokens already resolve per
 * theme, and initTheme owns the system-preference subscription. */
export function checkManualColorScheme(source) {
  const findings = [];
  const re = /prefers-color-scheme|classList\.(?:toggle|add|remove)\(\s*["']dark["']/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "manual-color-scheme",
      line: lineOfIndex(source, match.index),
      message:
        "manual dark-mode wiring — use the kit-ui theme store (initTheme/setThemeMode) and ThemeToggle; theme tokens already resolve per theme",
    });
  }
  return findings;
}

/** Virtualization library imports duplicate VirtualList. */
export function checkHandRolledVirtualization(source) {
  const findings = [];
  const re =
    /from\s+["'](@tanstack\/virtual-core|@tanstack\/svelte-virtual|svelte-virtual-list|svelte-tiny-virtual-list|svelte-window|virtua(?:\/[a-z]+)?)["']/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "hand-rolled-virtualization",
      line: lineOfIndex(source, match.index),
      message: `${match[1]} import — use VirtualList or VirtualTable from @kenn-io/kit-ui`,
    });
  }
  return findings;
}

/** A scroller with its native scrollbar hidden by hand should use ScrollBox or
 * overlayScrollbars, which provide floating overlay scrollbars and zero layout
 * gutter without dropping scroll affordances. Horizontal strips (overflow-x)
 * such as tab bars stay exempt. */
export function checkHandRolledScrollBox(source, filename) {
  const findings = [];
  for (const { css, offset } of styleBlocks(source, filename)) {
    const blockRe = /\{[^{}]*\}/g;
    let block;
    while ((block = blockRe.exec(css)) !== null) {
      const hidden = /scrollbar-width:\s*none/.exec(block[0]);
      if (!hidden) continue;
      if (!/overflow(?:-y)?:\s*(?:auto|scroll)/.test(block[0])) continue;
      findings.push({
        rule: "hand-rolled-scroll-box",
        line: lineOfIndex(source, offset + block.index + hidden.index),
        message:
          "scroller with hidden native scrollbar — use ScrollBox or overlayScrollbars from @kenn-io/kit-ui (zero-gutter overlay scrollbars)",
      });
    }
  }
  return findings;
}

/** Direct markdown/sanitizer imports duplicate the markdown pipeline,
 * which bundles sanitization and code highlighting. */
export function checkHandRolledMarkdown(source) {
  const findings = [];
  const re = /from\s+["'](marked|dompurify|isomorphic-dompurify)["']/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "hand-rolled-markdown",
      line: lineOfIndex(source, match.index),
      message: `direct ${match[1]} import — use Markdown or renderMarkdown from @kenn-io/kit-ui (they bundle sanitization)`,
    });
  }
  return findings;
}

/** Direct mermaid imports duplicate kit-ui's markdown-mermaid module,
 * which bundles the strict-sandbox config, per-document budgets, themed
 * re-rendering, and the pan/zoom viewer. */
export function checkHandRolledMermaid(source) {
  const findings = [];
  const re = /from\s+["']mermaid["']|import\(\s*["']mermaid["']\s*\)/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "hand-rolled-mermaid",
      line: lineOfIndex(source, match.index),
      message:
        "direct mermaid import — use mermaidCodeFence + initMarkdownMermaidRendering from @kenn-io/kit-ui/utils/markdown-mermaid (strict sandbox, budgets, themed viewer)",
    });
  }
  return findings;
}

/** The tabbable-elements selector is the signature of a hand-rolled focus
 * trap (Tab cycling, initial focus, roving menus). trapFocus also locks
 * body scroll re-entrantly and restores focus on teardown. */
export function checkHandRolledFocusTrap(source) {
  const findings = [];
  const re = /\[tabindex\]:not\(/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "hand-rolled-focus-trap",
      line: lineOfIndex(source, match.index),
      message: "tabbable-selector focus wiring — use trapFocus from @kenn-io/kit-ui",
    });
  }
  return findings;
}

export function checkHandRolledComposingKey(source) {
  if (!/isComposing|keyCode/.test(source)) return [];
  const code = blankComments(source);
  const findings = [];
  const re =
    /\b(\w+)(?:\s+as\s+KeyboardEvent\))?\??\.isComposing\b(?:\s*\|\|\s*\(?\s*\1(?:\s+as\s+KeyboardEvent\))?\??\.keyCode\s*===?\s*229\b)?|\.keyCode\s*[!=]==?\s*229\b/g;
  for (const match of code.matchAll(re)) {
    findings.push({
      rule: "hand-rolled-composing-key",
      line: lineOfIndex(source, match.index),
      message:
        "Use isComposingKey from @kenn-io/kit-ui for key events, to handle IME key presses in Safari too; on an input event, write (e as InputEvent).isComposing",
    });
  }
  return findings;
}

const ESCAPE_TEST =
  /(?:\b(?<event>\w+)\??)?\.key\s*(?<op>[!=]==?)\s*["']Escape["']|\bcase\s+["']Escape["']\s*:/g;
const CLAIMS_KEY = /\.(?:preventDefault|stopPropagation|stopImmediatePropagation)\(/;
// Names such as ignoreShortcut(event) and isAppShortcutSuppressed(event): app
// helpers that wrap the defaultPrevented check.
const YIELDS_KEY = /\.defaultPrevented\b|\b\w*(?:ignore|suppress)\w*\(/i;

/** Index just past the bracket that closes the one at `open`. */
function closeOf(code, open) {
  const pairs = { "(": ")", "{": "}" };
  const from = code[open];
  let depth = 0;
  for (let i = open; i < code.length; i += 1) {
    if (code[i] === from) depth += 1;
    else if (code[i] === pairs[from] && (depth -= 1) === 0) return i + 1;
  }
  return code.length;
}

/** The function around an index: its body, and the text that introduces it.
 * An arrow without braces ends at the attribute that holds it. */
function enclosingFunction(code, index) {
  let depth = 0;
  for (let i = index; i >= 0; i -= 1) {
    if (code[i] === "}") depth += 1;
    if (code[i] !== "{") continue;
    if (depth > 0) {
      depth -= 1;
      continue;
    }
    const before = code.slice(Math.max(0, i - 400), i);
    const block = /\b(?:if|for|while|switch|catch|with)\s*\([^{}]*\)\s*$/.test(before);
    const attribute = /=\s*$/.test(before) && /^\{[^{}]*=>/.test(code.slice(i, index));
    if (attribute || (!block && /(?:=>|\)(?:\s*:\s*[\w<>| ]+)?)\s*$/.test(before))) {
      return { before, start: i + 1, end: closeOf(code, i) - 1 };
    }
  }
  return null;
}

const GLOBAL_KEYDOWN = String.raw`\b(?:window|document)\??\.addEventListener\(\s*["']keydown["']\s*,\s*`;
const MARKUP_KEYDOWN = String.raw`<(?<tag>[\w:.]+)\b(?:(?!<\/?[a-zA-Z])[\s\S])*?(?:\bonkeydown(?<capture>capture)?=\{\s*|\{(?=onkeydown\}))`;
const INLINE_FUNCTION = String.raw`(?:async\s*)?(?:(?:\([^()]*\)|\w+)\s*=>|function\b[^{]*)?\s*$`;
const INLINE_GLOBAL = new RegExp(GLOBAL_KEYDOWN + INLINE_FUNCTION);
const INLINE_MARKUP = new RegExp(`\\bonkeydown(?<capture>capture)?=\\{?\\s*${INLINE_FUNCTION}`);
const CAPTURE_OPTION = String.raw`,\s*(?:true|\{[^}]*capture:\s*true)`;
const HANDLER_NAME =
  /(?:\bfunction\s+(\w+)\s*\([^{}]*|\b(?:const|let)\s+(\w+)\s*(?::[^=]*)?=\s*(?:async\s*)?\([^{}]*=>\s*)$/;

/** Where a function listens for keydown: "global" for a bubbling window or
 * document listener, "control" for a handler in markup or a capture listener,
 * null when this file does not show it. */
function keydownScope(code, { before, end }) {
  const kind = (tag, capture) =>
    /^svelte:(?:window|document|body)$/.test(tag) && !capture ? "global" : "control";
  if (INLINE_GLOBAL.test(before)) {
    const captures = new RegExp(`^\\}\\s*${CAPTURE_OPTION}`).test(code.slice(end));
    return captures ? "control" : "global";
  }
  const inline = before.match(INLINE_MARKUP);
  if (inline) {
    return kind(before.match(/<([\w:.]+)(?![\s\S]*<[a-zA-Z])/)?.[1] ?? "", inline.groups.capture);
  }
  const names = before.match(HANDLER_NAME);
  const name = names?.[1] ?? names?.[2];
  if (!name) return null;
  const listener = code.match(new RegExp(`${GLOBAL_KEYDOWN}${name}\\b\\s*(${CAPTURE_OPTION})?`));
  if (listener) return listener[1] ? "control" : "global";
  const markup = code.match(new RegExp(`${MARKUP_KEYDOWN}${name}\\s*\\}`));
  return markup && kind(markup.groups.tag, markup.groups.capture);
}

/** The code that runs on Escape, or null when the test only skips the key. */
function escapeBranch(code, match, body) {
  const after = match.index + match[0].length;
  if (!match.groups.op) {
    const rest = code.slice(after, body.end);
    return rest.slice(0, rest.search(/\bbreak\b|\bcase\b|\bdefault\s*:|$/));
  }
  // The end of the condition: the first bracket closed but not opened here.
  let depth = 0;
  let end = after;
  while (end < body.end && !(depth === 0 && /[);]/.test(code[end]))) {
    if (code[end] === "(") depth += 1;
    else if (code[end] === ")") depth -= 1;
    end += 1;
  }
  const next = end + 1 + code.slice(end + 1).search(/\S/);
  const statement =
    code[end] !== ")"
      ? code.slice(after, end)
      : code[next] === "{"
        ? code.slice(next, closeOf(code, next))
        : code.slice(next).match(/^[^;\n]*;?/)[0];
  const skips = /^\{?\s*return\s*;?\s*\}?$/.test(statement.trim());
  if (match.groups.op.startsWith("!")) {
    return skips ? code.slice(next + statement.length, body.end) : null;
  }
  return skips ? null : statement;
}

/** One Escape press closes one layer only if every handler plays along. A
 * control's own handler has to claim the key, or the press goes on to close
 * the dialog around it. A window or document listener has to leave a press
 * alone when something nearer the focus claimed it. */
export function checkUnlayeredEscape(source, filename) {
  if (filename.endsWith(".css") || !source.includes("Escape")) return [];
  const code = blankComments(source);
  const findings = [];
  for (const match of code.matchAll(ESCAPE_TEST)) {
    const body = enclosingFunction(code, match.index);
    const scope = body && keydownScope(code, body);
    const branch = scope && escapeBranch(code, match, body);
    if (!branch?.trim()) continue;
    const whole = code.slice(body.start, body.end);
    // What is left outside nested blocks and if statements runs for Escape too,
    // up to where the Escape branch returns.
    const returns = /\breturn\s*;?\s*\}?$/.test(branch.trim());
    let always = returns ? code.slice(body.start, match.index) : whole;
    while (/\{[^{}]*\}/.test(always)) always = always.replace(/\{[^{}]*\}/g, ";");
    always = always.replace(/\bif\s*\((?:[^()]|\([^()]*\))*\)\s*[^;\n]*/g, "");
    if (scope === "global" ? YIELDS_KEY.test(whole) : CLAIMS_KEY.test(branch + always)) continue;
    // A helper that is given the event, such as cancelRename(event), claims it there.
    const { event } = match.groups;
    const delegates = event && new RegExp(`\\b(?!is[A-Z])\\w+\\((?:[^()]*,)?\\s*${event}\\s*[,)]`);
    if (scope === "control" && delegates && delegates.test(branch)) continue;
    // An iframe bridge hands the key to its parent page.
    if (/\.postMessage\(/.test(branch)) continue;
    findings.push({
      rule: "unlayered-escape",
      line: lineOfIndex(source, match.index),
      message:
        scope === "global"
          ? "window/document Escape listener ignores event.defaultPrevented, so one press can close two layers — use dismissable or escapeLayer from @kenn-io/kit-ui; for a page-level shortcut, return early when event.defaultPrevented is set"
          : "Escape handler does not claim the key, so the same press also closes what is behind it — call event.preventDefault(), or use dismissable or escapeLayer from @kenn-io/kit-ui",
    });
  }
  return findings;
}

/** A field bound to a rename draft that handles its own keys. Such copies
 * tend to let one Escape also close the dialog around them. */
export function checkHandRolledInlineRename(source, filename) {
  if (!filename.endsWith(".svelte")) return [];
  const findings = [];
  for (const match of source.matchAll(/<(?:input|TextInput)\b/g)) {
    const attrs = parseAttrs(
      source.slice(match.index + match[0].length, tagEnd(source, match.index)),
    );
    const bound = attrs.get("bind:value");
    if (!attrs.has("onkeydown") || typeof bound !== "string") continue;
    if (!/renam|edit(?:ing|ed)?Name/i.test(bound)) continue;
    findings.push({
      rule: "hand-rolled-inline-rename",
      line: lineOfIndex(source, match.index),
      message: "rename field with its own key handling — use InlineRename from @kenn-io/kit-ui",
    });
  }
  return findings;
}

/** Local debounce implementations (a relative debounce module or an inline
 * function) duplicate the library util, which also ships .cancel(). */
export function checkLocalDebounce(source) {
  const findings = [];
  const re = /from\s+["']\.[^"']*debounce[^"']*["']|\bfunction debounce\s*\(/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "local-debounce",
      line: lineOfIndex(source, match.index),
      message: "local debounce implementation — import debounce from @kenn-io/kit-ui",
    });
  }
  return findings;
}

/** Math.random() in a component makes ids and markup differ on every render,
 * which breaks SSR hydration and screenshot comparisons. */
export function checkMathRandom(source, filename) {
  if (!filename.endsWith(".svelte")) return [];
  const findings = [];
  const re = /\bMath\.random\s*\(/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "no-math-random",
      line: lineOfIndex(source, match.index),
      message: "Math.random() in a component — use $props.id() for DOM and SVG ids",
    });
  }
  return findings;
}

/** Any font-size on html/:root (other than 100%/1rem/initial) breaks the rem
 * type scale: px pins it (defeating the browser font-size preference), and
 * rem/var values make every token compound against the shrunken root. */
export function checkPinnedRootFontSize(source, filename) {
  const findings = [];
  for (const { css, offset } of styleBlocks(source, filename)) {
    // html or :root itself, optionally qualified (:root.dark, html[lang]),
    // anywhere in a selector list. `:root .kit-tab` styles a descendant,
    // not the root, so a combinator after it does not count.
    const re =
      /(?:^|[\s,}])(?:html|:root)\b[^\s{},>+~]*\s*(?:,[^{}]*)?\{[^}]*?font-size:\s*([^;}]+)/gm;
    let match;
    while ((match = re.exec(css)) !== null) {
      const value = match[1].trim();
      if (/^(100%|1rem|initial|unset|revert)$/.test(value)) continue;
      findings.push({
        rule: "pinned-root-font-size",
        line: lineOfIndex(source, offset + match.index + match[0].lastIndexOf("font-size")),
        message: `font-size ${value} on html/:root breaks the rem scale — leave the root at 100% and put the UI base size on body`,
      });
    }
  }
  return findings;
}

/** The retired parallel mobile type scale; the single token ladder is
 * redefined on coarse-pointer (touch) devices instead — never by width. */
export function checkLegacyMobileType(source) {
  const findings = [];
  const re = /--font-size-mobile-[a-z]+/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "legacy-mobile-type",
      line: lineOfIndex(source, match.index),
      message: `${match[0]} is retired — the standard tokens (--font-size-*) resize themselves on touch devices; see kit-ui docs/theming.md for the mapping`,
    });
  }
  return findings;
}

// Keep in sync with the --space-* ladder in src/lib/theme.css. 0/1px pass as
// hairlines (dividers, borders-as-gaps), not spacing.
export const SPACING_LADDER = [2, 4, 6, 8, 12, 16, 24, 32];

/** Flex/grid gaps should come from the spacing ladder. */
export function checkNonstandardSpacing(source, filename) {
  const findings = [];
  for (const { css, offset } of styleBlocks(source, filename)) {
    const re = /(?:^|[;{])\s*(?:row-|column-)?gap:\s*([^;}]+)/gm;
    let match;
    while ((match = re.exec(css)) !== null) {
      const valueRe = /([0-9.]+)px/g;
      let value;
      while ((value = valueRe.exec(match[1])) !== null) {
        const n = Number(value[1]);
        if (n <= 1 || SPACING_LADDER.includes(n)) continue;
        findings.push({
          rule: "nonstandard-spacing",
          line: lineOfIndex(source, offset + match.index),
          message: `gap ${n}px is off the spacing ladder (${SPACING_LADDER.join("/")}px) — use var(--space-N) from kit-ui theme.css`,
        });
      }
    }
  }
  return findings;
}

/** Legacy Svelte syntax (pre-runes). */
export function checkLegacySvelte(source, filename) {
  if (!filename.endsWith(".svelte")) return [];
  const findings = [];
  const re = /\bon:[a-z]+[={\s]|\bexport let\s/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    findings.push({
      rule: "legacy-svelte",
      line: lineOfIndex(source, match.index),
      message: `legacy Svelte syntax (${match[0].trim()}…) — use runes mode ($props, onclick={...})`,
    });
  }
  return findings;
}

/** Consumer CSS reaching into Chip's internal label span — the historical
 * icon-alignment override (`.kit-chip__label svg { vertical-align: … }`).
 * Chip centers label svgs itself now, and trailing indicators have a
 * first-class snippet, so any such rule is stale drift against a private
 * element. Suffixed local classes (.kit-chip__label-wrapper) are someone
 * else's name, not the internal — `-` continues a CSS identifier, so a
 * plain \b would false-positive on them. */
export function checkChipLabelOverride(source, filename) {
  const findings = [];
  for (const { css, offset } of styleBlocks(source, filename)) {
    const re = /\.kit-chip__label(?![\w-])/g;
    let match;
    while ((match = re.exec(css)) !== null) {
      findings.push({
        rule: "chip-label-override",
        line: lineOfIndex(source, offset + match.index),
        message:
          ".kit-chip__label is a Chip internal — kit-ui centers label svgs itself; drop the override (use Chip's trailing snippet for dropdown chevrons)",
      });
    }
  }
  return findings;
}

/** SplitResizeHandle has one thickness everywhere: --split-handle-size from
 * kit-ui's brand.json. Consumers may place a handle but never restyle it, so
 * any rule whose subject is the handle may only use placement properties;
 * pseudo-elements on it and assignments to the token are always findings.
 * This rule ignores kit-ui-check-ignore and cannot be disabled.
 *
 * Best effort by design: it pattern-matches source text and is not a CSS or
 * script parser. It catches the ordinary ways an app restyles a handle; the
 * component's !important thickness is the runtime guarantee. Do not grow it
 * toward full parsing to close contrived selector or comment edge cases. */
const SPLIT_HANDLE_PLACEMENT = new Set([
  "display",
  "visibility",
  "position",
  "inset",
  "inset-block",
  "inset-block-start",
  "inset-block-end",
  "inset-inline",
  "inset-inline-start",
  "inset-inline-end",
  "top",
  "right",
  "bottom",
  "left",
  "z-index",
  "order",
  "align-self",
  "justify-self",
  "place-self",
  "grid-area",
  "grid-row",
  "grid-row-start",
  "grid-row-end",
  "grid-column",
  "grid-column-start",
  "grid-column-end",
  "-webkit-app-region",
]);
const SPLIT_HANDLE_CLASS = /\.kit-split-resize-handle(?:--(?:horizontal|vertical))?(?![\w-])/;
// The class attribute the handle renders with. Svelte appends its scoping
// class (`svelte-<hash>`) after these, so the real value ends in that class.
const SPLIT_HANDLE_CLASS_VALUES = ["horizontal", "vertical"].map(
  (orientation) =>
    `kit-split-resize-handle kit-control-states kit-split-resize-handle--${orientation}`,
);
const SVELTE_SCOPE_SUFFIX = / svelte-[\w-]+$/;
const CLASS_ATTRIBUTE_SELECTOR =
  /\[\s*class\s*([~*^$|]?)=\s*(?:"([^"]*)"|'([^']*)'|([^\s\]]+))\s*(?:([is])\s*)?\]/gi;
const SPLIT_HANDLE_TOKEN_ASSIGNMENT =
  /--split-handle-size["'`]?\s*:|setProperty\s*\(\s*["'`]--split-handle-size|style:--split-handle-size/g;

/** Whether `[class<operator>="value" <flag>]` matches the handle's rendered
 * class attribute, following CSS attribute-selector semantics. Class values
 * compare case-sensitively unless the selector carries the `i` flag. */
function classAttributeMatchesHandle(operator, rawValue, flag) {
  const fold = flag?.toLowerCase() === "i";
  const value = fold ? rawValue.toLowerCase() : rawValue;
  return SPLIT_HANDLE_CLASS_VALUES.some((handleValue) => {
    // kit-control-states is on every kit control, so it never singles out the handle.
    const classes = handleValue.split(" ").filter((name) => name !== "kit-control-states");
    switch (operator) {
      case "~":
        return classes.includes(value);
      case "*":
        return value.length > 0 && handleValue.includes(value);
      case "^":
        return value.length > 0 && handleValue.startsWith(value);
      case "|":
        return handleValue === value || handleValue.startsWith(`${value}-`);
      case "$": {
        // Only a value that runs through the scoping class can be a suffix.
        const scoped = value.match(SVELTE_SCOPE_SUFFIX);
        const before = scoped ? value.slice(0, scoped.index) : "";
        return before.length > 0 && handleValue.endsWith(before);
      }
      default: {
        // `=` compares the whole attribute, scoping class included.
        const scoped = value.match(SVELTE_SCOPE_SUFFIX);
        return scoped !== null && value.slice(0, scoped.index) === handleValue;
      }
    }
  });
}

function compoundTargetsHandle(compound) {
  if (SPLIT_HANDLE_CLASS.test(compound)) return true;
  for (const match of compound.matchAll(CLASS_ATTRIBUTE_SELECTOR)) {
    const value = match[2] ?? match[3] ?? match[4] ?? "";
    if (classAttributeMatchesHandle(match[1], value, match[5])) return true;
  }
  return false;
}

/** Blank CSS, HTML, and line comments in one pass, keeping offsets.
 * A `//` after `:`, a quote, or a word character is a URL, not a comment. */
function blankComments(source) {
  const out = source.split("");
  const blank = (from, to) => {
    for (let k = from; k < to; k += 1) if (out[k] !== "\n") out[k] = " ";
  };
  let i = 0;
  let lineEnd = -1;
  while (i < source.length) {
    const ch = source[i];
    if (ch === '"' || ch === "'") {
      // A one-line quoted string (CSS or script) keeps comment markers
      // literal. Without a closing quote on the line it is prose, such as
      // an apostrophe in markup, not a string.
      if (lineEnd < i) {
        lineEnd = source.indexOf("\n", i);
        if (lineEnd === -1) lineEnd = source.length;
      }
      const close = source.indexOf(ch, i + 1);
      i = close !== -1 && close < lineEnd ? close + 1 : i + 1;
      continue;
    }
    let close = -1;
    if (source.startsWith("/*", i)) close = source.indexOf("*/", i + 2) + 2;
    else if (source.startsWith("<!--", i)) close = source.indexOf("-->", i + 4) + 3;
    else if (source.startsWith("//", i) && !/[:"'`\w]/.test(source[i - 1] ?? "")) {
      close = source.indexOf("\n", i);
      if (close === -1) close = source.length;
    } else {
      i += 1;
      continue;
    }
    // indexOf returned -1 for an unterminated comment: blank to the end.
    if (close < i + 2) close = source.length;
    blank(i, close);
    i = close;
  }
  return out.join("");
}

/** Split a selector at separator characters outside () and []. */
function topLevelParts(selector, separator) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < selector.length; i += 1) {
    const ch = selector[i];
    if (ch === "(" || ch === "[") depth += 1;
    else if (ch === ")" || ch === "]") depth -= 1;
    else if (depth === 0 && separator.test(ch)) {
      parts.push(selector.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(selector.slice(start));
  return parts.map((part) => part.trim()).filter(Boolean);
}

/** Replace each named functional pseudo-class with its argument (unwrap) or
 * with nothing, matching nested parentheses. */
function replaceFunctional(selector, names, unwrap) {
  const re = new RegExp(`:(?:${names})\\(`, "g");
  let out = selector;
  let match;
  while ((match = re.exec(out)) !== null) {
    const argumentStart = match.index + match[0].length;
    let depth = 1;
    let i = argumentStart;
    while (i < out.length && depth > 0) {
      if (out[i] === "(") depth += 1;
      else if (out[i] === ")") depth -= 1;
      i += 1;
    }
    const argument = unwrap ? out.slice(argumentStart, i - 1) : "";
    out = out.slice(0, match.index) + argument + out.slice(i);
    re.lastIndex = match.index;
  }
  return out;
}

/** The last compound of a selector names the element a rule styles. Svelte's
 * :global() is transparent; :not()/:has() arguments describe other elements,
 * so they cannot make the handle the subject. */
function splitHandleSubject(selector) {
  const unwrapped = replaceFunctional(selector, "global", true);
  const subject = topLevelParts(unwrapped, /[\s>+~]/).at(-1) ?? "";
  const own = replaceFunctional(subject, "not|has", false);
  if (!compoundTargetsHandle(own)) return null;
  return { pseudoElement: /::|:(?:before|after)\b/.test(own) };
}

/** Resolve a nested selector against its parent rule's selector. */
function resolveNestedSelector(selector, parent) {
  if (parent === null) return selector;
  return topLevelParts(selector, /,/)
    .map((part) =>
      part.includes("&") ? part.replaceAll("&", `:is(${parent})`) : `:is(${parent}) ${part}`,
    )
    .join(", ");
}

/** Every style rule, including parents of nested rules, with its selector
 * resolved through CSS nesting and its own declarations (nested blocks
 * blanked out, offsets kept). Input must already have comments blanked. */
function cssRulesWithNesting(css) {
  const rules = [];
  const stack = [{ selector: null, bodyStart: 0, children: [], isRoot: true }];
  let segmentStart = 0;
  let parens = 0;
  for (let i = 0; i < css.length; i += 1) {
    const ch = css[i];
    if (ch === "\\") {
      i += 1;
    } else if (ch === '"' || ch === "'") {
      const close = css.indexOf(ch, i + 1);
      i = close === -1 ? css.length : close;
    } else if (ch === "(") {
      parens += 1;
    } else if (ch === ")") {
      parens = Math.max(0, parens - 1);
    } else if (ch === ";" && parens === 0) {
      segmentStart = i + 1;
    } else if (ch === "{") {
      const parent = stack[stack.length - 1];
      const prelude = css.slice(segmentStart, i).trim();
      const selector = prelude.startsWith("@")
        ? parent.selector
        : resolveNestedSelector(prelude, parent.selector);
      stack.push({ selector, bodyStart: i + 1, children: [], start: segmentStart });
      segmentStart = i + 1;
    } else if (ch === "}") {
      const frame = stack.pop();
      if (!frame || frame.isRoot) {
        stack.push(frame ?? stack[0]);
      } else {
        stack[stack.length - 1].children.push([frame.start, i + 1]);
        // A nested @media body applies to the enclosing rule's selector.
        if (frame.selector !== null) {
          const chars = css.slice(frame.bodyStart, i).split("");
          for (const [from, to] of frame.children) {
            for (let k = from - frame.bodyStart; k < to - frame.bodyStart; k += 1) chars[k] = " ";
          }
          rules.push({
            selector: frame.selector,
            body: chars.join(""),
            bodyStart: frame.bodyStart,
          });
        }
      }
      segmentStart = i + 1;
    }
  }
  return rules;
}

export function checkSplitHandleOverride(source, filename) {
  const findings = [];
  const fix =
    "SplitResizeHandle thickness and look come from --split-handle-size in kit-ui's brand.json; only place the handle (display, position, inset, z-index, order, grid/self alignment)";
  for (const { css, offset } of styleBlocks(source, filename)) {
    for (const rule of cssRulesWithNesting(blankComments(css))) {
      const subjects = topLevelParts(rule.selector, /,/).map(splitHandleSubject).filter(Boolean);
      if (subjects.length === 0) continue;
      const declarationRe = /(?:^|;)\s*(--[\w-]+|-?[a-zA-Z][\w-]*)\s*:/g;
      if (subjects.some((subject) => subject.pseudoElement)) {
        if (declarationRe.test(rule.body)) {
          findings.push({
            rule: "split-handle-override",
            line: lineOfIndex(source, offset + rule.bodyStart - 1),
            message: `pseudo-element on .kit-split-resize-handle — ${fix}`,
          });
        }
        continue;
      }
      declarationRe.lastIndex = 0;
      let declaration;
      while ((declaration = declarationRe.exec(rule.body)) !== null) {
        const property = declaration[1].toLowerCase();
        if (SPLIT_HANDLE_PLACEMENT.has(property)) continue;
        findings.push({
          rule: "split-handle-override",
          line: lineOfIndex(
            source,
            offset + rule.bodyStart + declaration.index + declaration[0].indexOf(declaration[1]),
          ),
          message: `\`${property}\` on .kit-split-resize-handle — ${fix}`,
        });
      }
    }
  }
  const code = blankComments(source);
  let match;
  while ((match = SPLIT_HANDLE_TOKEN_ASSIGNMENT.exec(code)) !== null) {
    findings.push({
      rule: "split-handle-override",
      line: lineOfIndex(source, match.index),
      message:
        "--split-handle-size is set once, in kit-ui's brand.json — do not override it in an app",
    });
  }
  return findings;
}

// Corner indexes in border-radius order: top-left, top-right, bottom-right, bottom-left.
const STRIPE_CORNERS = { left: [0, 3], right: [1, 2] };
const RADIUS_LONGHANDS = {
  "border-top-left-radius": 0,
  "border-start-start-radius": 0,
  "border-top-right-radius": 1,
  "border-start-end-radius": 1,
  "border-bottom-right-radius": 2,
  "border-end-end-radius": 2,
  "border-bottom-left-radius": 3,
  "border-end-start-radius": 3,
};

/** Which corners one rule leaves squared, after its declarations in order. */
function squaredCorners(body) {
  const square = [false, false, false, false];
  const isZero = (value) => /^0(?:px|rem|em|%)?$/.test(value);
  // Split on spaces outside var() and calc(), after dropping !important.
  const radii = (value) =>
    value.replace(/\s*!\s*important\s*$/i, "").match(/(?:[^\s(]+|\([^)]*\))+/g) ?? [];
  const declarationRe = /(?:^|;)\s*(border(?:-[a-z]+)*-radius)\s*:\s*([^;]*)/g;
  let declaration;
  while ((declaration = declarationRe.exec(body)) !== null) {
    const property = declaration[1].toLowerCase();
    const value = declaration[2].trim();
    if (property in RADIUS_LONGHANDS) {
      square[RADIUS_LONGHANDS[property]] = isZero(radii(value)[0] ?? "");
    } else if (property === "border-radius") {
      const [a, b = a, c = a, d = b] = radii(value.split("/")[0]);
      [a, b, c, d].forEach((radius, corner) => (square[corner] = isZero(radius)));
    }
  }
  return square;
}

/** Whether a border width draws a stripe: 2px or more, or medium or thick. */
function isStripeWidth(value) {
  return (
    /\b(?:medium|thick)\b/.test(value) ||
    [...value.matchAll(/(?<![\w-])([\d.]+)(px|rem|em)\b/g)].some(
      ([, size, unit]) => Number(size) * (unit === "px" ? 1 : 16) >= 2,
    )
  );
}

/**
 * The sides one declaration draws a stripe on. A uniform border is a frame,
 * not a stripe. A transparent stripe counts: a state rule elsewhere usually
 * colors it.
 */
function stripeSides(property, side, value) {
  if (property === "box-shadow") {
    return [...value.matchAll(/\binset\s+(-?[\d.]+)px\s+0(?:px)?\s+0(?:px)?\b/g)]
      .filter(([, x]) => Math.abs(Number(x)) >= 2)
      .map(([, x]) => (Number(x) > 0 ? "left" : "right"));
  }
  if (side) {
    const drawn = isStripeWidth(value) && !/\b(?:none|hidden)\b/.test(value);
    return drawn ? [/^(?:left|inline-start)$/i.test(side) ? "left" : "right"] : [];
  }
  // border-width: top right bottom left; a side wider than the top.
  const [top = "", right = top, , left = right] = value.trim().split(/\s+/);
  return [
    ...(left !== top && isStripeWidth(left) ? ["left"] : []),
    ...(right !== top && isStripeWidth(right) ? ["right"] : []),
  ];
}

/**
 * A side stripe is a colored bar on one edge of a box: a side border of 2px
 * or more, or an inset box-shadow offset only sideways by 2px or more. On a
 * square edge it is fine. On a rounded edge it bends around the corners.
 *
 * A stripe passes when, for each selector in its rule's selector list, rules
 * in this file for that selector square both corners on the stripe's side.
 * Media queries and other conditions are not modeled: a square corner in any
 * of them counts. A radius set elsewhere, by another selector or a component,
 * cannot be seen here, so it counts as rounded. Quotations keep their side
 * border.
 */
export function checkRoundedSideStripe(source, filename) {
  const findings = [];
  const blocks = styleBlocks(source, filename).map(({ css, offset }) => ({
    offset,
    rules: cssRulesWithNesting(blankComments(css)),
  }));
  const selectors = (rule) =>
    topLevelParts(rule.selector ?? "", /,/).map((part) => part.replace(/\s+/g, " ").trim());
  const squared = new Map();
  for (const rule of blocks.flatMap((block) => block.rules)) {
    const square = squaredCorners(rule.body);
    for (const selector of selectors(rule)) {
      const corners = squared.get(selector) ?? [false, false, false, false];
      squared.set(
        selector,
        corners.map((corner, index) => corner || square[index]),
      );
    }
  }
  for (const { rules, offset } of blocks) {
    for (const rule of rules) {
      if (/\bblockquote\b/.test(rule.selector ?? "")) continue;
      const declarationRe =
        /(?:^|;)\s*(border-(left|right|inline-start|inline-end)(?:-width)?|border-width|box-shadow)\s*:\s*([^;]*)/g;
      let declaration;
      while ((declaration = declarationRe.exec(rule.body)) !== null) {
        const property = declaration[1].toLowerCase();
        const value = declaration[3];
        const side = stripeSides(property, declaration[2], value).find((stripe) =>
          selectors(rule).some(
            (selector) =>
              !STRIPE_CORNERS[stripe].every((corner) => squared.get(selector)?.[corner]),
          ),
        );
        if (!side) continue;
        const [first, second] =
          side === "left" ? ["start-start", "end-start"] : ["start-end", "end-end"];
        findings.push({
          rule: "rounded-side-stripe",
          line: lineOfIndex(
            source,
            offset + rule.bodyStart + declaration.index + declaration[0].indexOf(declaration[1]),
          ),
          message: `\`${property}: ${value.trim()}\` draws a side stripe whose corners may be rounded, so it bends around them — square that edge for this selector (\`border-${first}-radius: 0; border-${second}-radius: 0\`) or drop the stripe`,
        });
      }
    }
  }
  return findings;
}

/**
 * A sticky or low-z positioned ancestor traps fixed popovers and tooltips
 * inside its own stacking context, behind kit-ui overlay scrollbars
 * (`z-index: 3`) and later siblings. Moving fixed headers outside scroll
 * containers (flex column), raising `z-index` above 3, or lifting the sticky
 * element with `:has(.kit-tooltip)` / `:has(.kit-popover-card)` avoids it.
 */
const FLOATING_OVERLAY_COMPONENTS = new Set([
  "Typeahead",
  "Menu",
  "MenuContent",
  "SelectDropdown",
  "FilterDropdown",
  "DateRangePicker",
  "DatePicker",
  "Tooltip",
]);

const HTML_VOID_ELEMENTS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

/** Return the rightmost compound selector after the last top-level combinator. */
const lastCompound = (selector) =>
  topLevelParts(replaceFunctional(selector, "global", true), /[\s>+~]/).at(-1) ?? "";

/** Parse one compound selector (including `:is(...)` / `:where(...)`) into
 * alternative `{ tag, classes }` match requirements. */
function compoundRequirements(compound, keepEmpty = false) {
  let reqs = [{ tag: null, classes: [] }];
  const addTag = (tag) => {
    reqs = reqs
      .filter((r) => r.tag === null || r.tag === tag)
      .map((r) => ({ tag, classes: r.classes }));
  };
  const addClass = (cls) => {
    reqs = reqs.map((r) => ({
      tag: r.tag,
      classes: r.classes.includes(cls) ? r.classes : [...r.classes, cls],
    }));
  };
  const mergeAlternatives = (alts) => {
    const next = [];
    for (const base of reqs) {
      for (const alt of alts) {
        if (base.tag && alt.tag && base.tag !== alt.tag) continue;
        const classes = [...base.classes];
        for (const cls of alt.classes) if (!classes.includes(cls)) classes.push(cls);
        next.push({ tag: base.tag ?? alt.tag, classes });
      }
    }
    reqs = next;
  };

  for (let i = 0; i < compound.length;) {
    const ch = compound[i];
    if (ch === "[") {
      const close = compound.indexOf("]", i + 1);
      i = close < 0 ? compound.length : close + 1;
    } else if (ch === ".") {
      const m = /^\.([A-Za-z_-][\w-]*)/.exec(compound.slice(i));
      if (m) {
        addClass(m[1]);
        i += m[0].length;
      } else {
        i += 1;
      }
    } else if (ch === ":") {
      if (compound.startsWith(":is(", i) || compound.startsWith(":where(", i)) {
        const prefixLen = compound.startsWith(":is(", i) ? 4 : 7;
        let depth = 1;
        let j = i + prefixLen;
        while (j < compound.length && depth > 0) {
          if (compound[j] === "(") depth += 1;
          else if (compound[j] === ")") depth -= 1;
          j += 1;
        }
        const inner = compound.slice(i + prefixLen, j - 1);
        const alts = topLevelParts(inner, /,/).flatMap((part) =>
          compoundRequirements(lastCompound(part), true),
        );
        if (alts.length) mergeAlternatives(alts);
        i = j;
      } else {
        // Skip pseudo-elements / pseudo-classes (including functional ones like :has(...) or :not(...)).
        const m = /^::?[A-Za-z-]+/.exec(compound.slice(i));
        i += m ? m[0].length : 1;
        if (compound[i] === "(") {
          let depth = 1;
          i += 1;
          while (i < compound.length && depth > 0) {
            if (compound[i] === "(") depth += 1;
            else if (compound[i] === ")") depth -= 1;
            i += 1;
          }
        }
      }
    } else if (i === 0 && /[A-Za-z]/.test(ch)) {
      const m = /^[A-Za-z][A-Za-z0-9-]*/.exec(compound);
      if (m) {
        addTag(m[0].toLowerCase());
        i += m[0].length;
      } else {
        i += 1;
      }
    } else {
      i += 1;
    }
  }
  return keepEmpty ? reqs : reqs.filter((r) => r.tag !== null || r.classes.length > 0);
}

/** Extract static class tokens from an HTML element's raw attribute string. */
function elementClasses(attrs) {
  const classes = new Set();
  const parsed = parseAttrs(attrs);
  const cls = parsed.get("class");
  if (typeof cls === "string") {
    const plain = literal(cls);
    if (plain !== null) {
      for (const token of plain.split(/\s+/)) if (token) classes.add(token);
    } else {
      // Handle array/conditional expressions like class={["a", cond && "b"]}.
      for (const m of cls.matchAll(/(["'])([^"'\\]+)\1/g)) {
        for (const token of m[2].split(/\s+/)) if (token) classes.add(token);
      }
    }
  }
  for (const name of parsed.keys()) {
    if (name.startsWith("class:")) classes.add(name.slice("class:".length));
  }
  return classes;
}

/** Flag sticky or low-z positioned wrappers that trap Kit UI floating overlays
 * behind overlay scrollbars (`z-index: 3`). */
export function checkStickyPopoverTrap(source, filename) {
  if (!filename.endsWith(".svelte")) return [];
  const cssEntries = [];
  let hasCandidateCss = false;
  for (const { css } of styleBlocks(source, filename)) {
    for (const rule of cssRulesWithNesting(blankComments(css))) {
      const posMatch = /(?:^|;)\s*position\s*:\s*([^;]*)/i.exec(rule.body);
      const zMatch = /(?:^|;)\s*z-index\s*:\s*([^;]*)/i.exec(rule.body);
      if (!posMatch && !zMatch) continue;
      const position = posMatch ? posMatch[1].trim().toLowerCase() : null;
      const zIndex = zMatch ? zMatch[1].trim() : null;
      const numericZ = zIndex !== null && /^-?\d+$/.test(zIndex) ? Number(zIndex) : null;
      const hasUnknownZ = zIndex !== null && numericZ === null && zIndex.toLowerCase() !== "auto";
      if (position === "sticky" || (numericZ !== null && numericZ <= 3)) hasCandidateCss = true;

      for (const selector of topLevelParts(rule.selector ?? "", /,/)) {
        const subject = lastCompound(selector);
        if (/::|:(?:before|after)\b/.test(replaceFunctional(subject, "not|has", false))) continue;
        const reqs = compoundRequirements(subject);
        if (!reqs.length) continue;
        const hasCondition = /:has\(/.test(selector);
        const liftHighZ = hasUnknownZ || (numericZ !== null && numericZ > 3);
        const liftKind =
          hasCondition && liftHighZ
            ? /:has\([^)]*\.kit-popover-card[^)]*\)/.test(selector)
              ? "all"
              : /:has\([^)]*\.kit-tooltip[^)]*\)/.test(selector)
                ? "tooltip"
                : null
            : null;
        cssEntries.push({
          reqs,
          position,
          unconditionalNumericZ: hasCondition ? null : numericZ,
          unconditionalUnknownZ: !hasCondition && hasUnknownZ,
          liftKind,
        });
      }
    }
  }
  if (!hasCandidateCss) return [];

  // Blank out comments, <script>, and <style> blocks so only markup is scanned.
  const blank = (text) => text.replace(/[^\n]/g, " ");
  const markup = source
    .replace(/<!--[\s\S]*?-->/g, blank)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, blank)
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, blank);

  const findings = [];
  const stack = [];
  const evaluate = (el) => {
    if (!el.hasPopover) return;
    const matched = cssEntries.filter((entry) =>
      entry.reqs.some(
        (req) =>
          (req.tag === null || req.tag === el.tag) &&
          req.classes.every((cls) => el.classes.has(cls)),
      ),
    );
    if (!matched.length) return;
    const needsPopoverLift = [...el.popovers].some((name) => name !== "Tooltip");
    if (
      matched.some((e) => e.liftKind === "all" || (!needsPopoverLift && e.liftKind === "tooltip"))
    ) {
      return;
    }
    const sticky = matched.some((e) => e.position === "sticky");
    const positioned = matched.some((e) => e.position !== null && e.position !== "static");
    const hasUnknownZ = matched.some((e) => e.unconditionalUnknownZ);
    const numericZs = matched.map((e) => e.unconditionalNumericZ).filter((n) => n !== null);
    const maxNumericZ = numericZs.length ? Math.max(...numericZs) : null;

    if (!positioned || hasUnknownZ || (maxNumericZ === null ? !sticky : maxNumericZ > 3)) return;

    const reason = sticky
      ? `sticky <${el.tag}> (${maxNumericZ === null ? "z-index: auto" : `z-index: ${maxNumericZ}`})`
      : `positioned <${el.tag}> (z-index: ${maxNumericZ})`;
    findings.push({
      rule: "sticky-popover-trap",
      line: lineOfIndex(source, el.index),
      message: `${reason} traps ${[...el.popovers].join(", ")} behind overlay scrollbars (z-index: 3) — move the header outside its scroll container, raise z-index above 3, or lift it with :has(.kit-tooltip) / :has(.kit-popover-card) to var(--z-tooltip) / var(--z-popover)`,
    });
  };

  for (let i = 0; i < markup.length;) {
    if (markup[i] !== "<") {
      i += 1;
      continue;
    }
    const closeMatch = /^<\/([A-Za-z][\w.-]*)\s*>/.exec(markup.slice(i));
    if (closeMatch) {
      const tag = closeMatch[1].toLowerCase();
      for (let s = stack.length - 1; s >= 0; s -= 1) {
        if (stack[s].tag === tag) {
          for (let k = stack.length - 1; k >= s; k -= 1) evaluate(stack.pop());
          break;
        }
      }
      i += closeMatch[0].length;
      continue;
    }
    const openMatch = /^<([A-Za-z][\w.-]*)(?=[\s/>])/.exec(markup.slice(i));
    if (!openMatch) {
      i += 1;
      continue;
    }
    const rawName = openMatch[1];
    const end = tagEnd(markup, i + openMatch[0].length);
    const attrs = markup.slice(i + openMatch[0].length, end - 1);
    const selfClosing = attrs.trimEnd().endsWith("/");

    if (FLOATING_OVERLAY_COMPONENTS.has(rawName)) {
      for (const ancestor of stack) {
        ancestor.hasPopover = true;
        ancestor.popovers.add(rawName);
      }
      i = end;
      continue;
    }

    if (/^[a-z]/.test(rawName)) {
      const tag = rawName.toLowerCase();
      const classes = elementClasses(attrs);
      if (classes.has("kit-popover-card")) {
        for (const ancestor of stack) {
          ancestor.hasPopover = true;
          ancestor.popovers.add(".kit-popover-card");
        }
      }
      if (!selfClosing && !HTML_VOID_ELEMENTS.has(tag)) {
        stack.push({ tag, classes, index: i, hasPopover: false, popovers: new Set() });
      }
    }
    i = end;
  }
  while (stack.length) evaluate(stack.pop());

  return findings;
}

/** Rules a kit-ui-check-ignore marker or --disable cannot turn off. */
// unsorted-table-header has its own, explicit exception: <Table unsorted>.
export const UNSUPPRESSIBLE_RULES = new Set([
  "rounded-side-stripe",
  "split-handle-override",
  "unsorted-table-header",
]);

export const ALL_RULES = {
  "nonstandard-breakpoint": checkBreakpoints,
  "raw-color": checkRawColors,
  "hand-rolled-disabled-state": checkHandRolledDisabledState,
  "hand-rolled-press-state": checkHandRolledPressState,
  "hand-rolled-modal": checkHandRolledModal,
  "native-confirm": checkNativeConfirm,
  "hand-rolled-popover": checkHandRolledPopover,
  "hand-rolled-spinner": checkHandRolledSpinner,
  "hand-rolled-clipboard": checkClipboard,
  "hand-rolled-dropdown": checkCombobox,
  "hand-rolled-kbd": checkKbd,
  "hand-rolled-splitter": checkHandRolledSplitter,
  "hand-rolled-segmented": checkHandRolledSegmented,
  "hand-rolled-table-sort": checkHandRolledTableSort,
  "unsorted-table-header": checkUnsortedTableHeader,
  "hand-rolled-tooltip": checkHandRolledTooltip,
  "hand-rolled-disclosure": checkHandRolledDisclosure,
  "hand-rolled-tabs": checkHandRolledTabs,
  "hand-rolled-popover-card": checkHandRolledPopoverCard,
  "hand-rolled-card": checkHandRolledCard,
  "hand-rolled-status-bar": checkHandRolledStatusBar,
  "hand-rolled-code-block": checkHandRolledCodeBlock,
  "hand-rolled-copy-command": checkHandRolledCopyCommand,
  "hand-rolled-empty-state": checkHandRolledEmptyState,
  "hand-rolled-icon-button": checkHandRolledIconButton,
  "hand-rolled-load-error": checkHandRolledLoadError,
  "hand-rolled-image-preview": checkHandRolledImagePreview,
  "hand-rolled-lightbox": checkHandRolledLightbox,
  "hand-rolled-video-player": checkHandRolledVideoPlayer,
  "hand-rolled-top-bar": checkHandRolledTopBar,
  "hand-rolled-page-header": checkHandRolledPageHeader,
  "hand-rolled-search-input": checkHandRolledSearchInput,
  "hand-rolled-date-input": checkHandRolledDateInput,
  "hand-rolled-number-input": checkHandRolledNumberInput,
  "hand-rolled-color-input": checkHandRolledColorInput,
  "hand-rolled-toast": checkHandRolledToast,
  "hand-rolled-drawer": checkHandRolledDrawer,
  "hand-rolled-find-bar": checkHandRolledFindBar,
  "hand-rolled-shortcut-sheet": checkHandRolledShortcutSheet,
  "hand-rolled-status-dot": checkHandRolledStatusDot,
  "hand-rolled-avatar": checkHandRolledAvatar,
  "hand-rolled-folder-browser": checkHandRolledFolderBrowser,
  "hand-rolled-checkbox": checkHandRolledCheckbox,
  "hand-rolled-radio": checkHandRolledRadio,
  "hand-rolled-toggle": checkHandRolledToggle,
  "hand-rolled-sidebar-toggle": checkHandRolledSidebarToggle,
  "hand-rolled-sr-only": checkHandRolledSrOnly,
  "hand-rolled-virtualization": checkHandRolledVirtualization,
  "hand-rolled-scroll-box": checkHandRolledScrollBox,
  "hand-rolled-markdown": checkHandRolledMarkdown,
  "hand-rolled-mermaid": checkHandRolledMermaid,
  "hand-rolled-focus-trap": checkHandRolledFocusTrap,
  "hand-rolled-composing-key": checkHandRolledComposingKey,
  "unlayered-escape": checkUnlayeredEscape,
  "hand-rolled-inline-rename": checkHandRolledInlineRename,
  "local-debounce": checkLocalDebounce,
  "no-math-random": checkMathRandom,
  "manual-color-scheme": checkManualColorScheme,
  "raw-z-index": checkRawZIndex,
  "sticky-popover-trap": checkStickyPopoverTrap,
  "pinned-root-font-size": checkPinnedRootFontSize,
  "legacy-mobile-type": checkLegacyMobileType,
  "nonstandard-spacing": checkNonstandardSpacing,
  "legacy-svelte": checkLegacySvelte,
  "chip-label-override": checkChipLabelOverride,
  "split-handle-override": checkSplitHandleOverride,
  "rounded-side-stripe": checkRoundedSideStripe,
};

/** @typedef {{ rule: string, line: number, message: string }} Finding */

/** Run all (or the selected) rules on one file's source.
 * @param {string} source
 * @param {string} filename
 * @param {string[]} [ruleNames]
 * @returns {Finding[]} */
export function checkSource(source, filename, ruleNames = Object.keys(ALL_RULES)) {
  const lines = source.split("\n");
  const findings = [];
  for (const name of ruleNames) {
    const rule = ALL_RULES[name];
    if (!rule) throw new Error(`unknown rule: ${name}`);
    findings.push(...rule(source, filename));
  }
  return findings
    .filter((f) => UNSUPPRESSIBLE_RULES.has(f.rule) || !isIgnored(lines, f.line))
    .sort((a, b) => a.line - b.line);
}

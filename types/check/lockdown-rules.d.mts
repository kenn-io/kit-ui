/** Collect all CSS custom property definitions (`--foo: ...`, `style:--foo`, `setProperty("--foo")`).
 * @param {string} source
 * @returns {Set<string>} */
export function collectCssTokenDefinitions(source: string): Set<string>;
/** Collect all CSS custom properties defined by `@kenn-io/kit-ui` itself (cached).
 * @returns {Set<string>} */
export function getKitUiDefinedTokens(): Set<string>;
/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkNativeSelect(source: string, filename: string, parsed?: ParsedFile): Finding[];
/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkRawButton(source: string, filename: string, parsed?: ParsedFile): Finding[];
/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @param {LockdownContext} [context] @returns {Finding[]} */
export function checkHeadingLook(source: string, filename: string, parsed?: ParsedFile, context?: LockdownContext): Finding[];
/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkTableLook(source: string, filename: string, parsed?: ParsedFile): Finding[];
/** Unsuppressible side-stripe ban: thick side borders or sideways inset box-shadows.
 * @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkSideStripe(source: string, filename: string, parsed?: ParsedFile): Finding[];
/** Flag `var(--token)` references without a fallback when `--token` is not defined
 * in kit-ui or the project's stylesheets/components.
 * @param {string} source @param {string} filename @param {ParsedFile} [parsed] @param {LockdownContext} [context] @returns {Finding[]} */
export function checkUndefinedCssToken(source: string, filename: string, parsed?: ParsedFile, context?: LockdownContext): Finding[];
/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @param {LockdownContext} [context] @returns {Finding[]} */
export function checkNoLayoutCss(source: string, filename: string, parsed?: ParsedFile, context?: LockdownContext): Finding[];
/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @param {LockdownContext} [context] @returns {Finding[]} */
export function checkNoComponentMargin(source: string, filename: string, parsed?: ParsedFile, context?: LockdownContext): Finding[];
/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @param {LockdownContext} [context] @returns {Finding[]} */
export function checkNoRawPx(source: string, filename: string, parsed?: ParsedFile, context?: LockdownContext): Finding[];
/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkNoInlineLayoutStyle(source: string, filename: string, parsed?: ParsedFile): Finding[];
/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkNoLayoutDiv(source: string, filename: string, parsed?: ParsedFile): Finding[];
/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @param {LockdownContext} [context] @returns {Finding[]} */
export function checkNoGlobalKitOverride(source: string, filename: string, parsed?: ParsedFile, context?: LockdownContext): Finding[];
/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkNoCustomScrollbar(source: string, filename: string, parsed?: ParsedFile): Finding[];
/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkNoFontDisplaySwap(source: string, filename: string, parsed?: ParsedFile): Finding[];
/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkNoNestedCard(source: string, filename: string, parsed?: ParsedFile): Finding[];
/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkLockedSlotChildren(source: string, filename: string, parsed?: ParsedFile): Finding[];
/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkNoAsciiBracketControls(source: string, filename: string, parsed?: ParsedFile): Finding[];
/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkIconButtonRequiresLabel(source: string, filename: string, parsed?: ParsedFile): Finding[];
/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkNoSingleOptionDropdown(source: string, filename: string, parsed?: ParsedFile): Finding[];
/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkNoUppercaseLiteral(source: string, filename: string, parsed?: ParsedFile): Finding[];
/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkButtonLabelMaxWords(source: string, filename: string, parsed?: ParsedFile): Finding[];
/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkNoUnexemptedSubtitle(source: string, filename: string, parsed?: ParsedFile): Finding[];
/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkRedundantButtonTitle(source: string, filename: string, parsed?: ParsedFile): Finding[];
/** @param {string} source @param {string} filename @param {ParsedFile} [parsed] @returns {Finding[]} */
export function checkBannedNarrationBoilerplate(source: string, filename: string, parsed?: ParsedFile): Finding[];
export const LOCKDOWN_RULES: {
    "native-select": typeof checkNativeSelect;
    "raw-button": typeof checkRawButton;
    "heading-look": typeof checkHeadingLook;
    "table-look": typeof checkTableLook;
    "side-stripe": typeof checkSideStripe;
    "undefined-css-token": typeof checkUndefinedCssToken;
    "no-layout-css": typeof checkNoLayoutCss;
    "no-component-margin": typeof checkNoComponentMargin;
    "no-raw-px": typeof checkNoRawPx;
    "no-inline-layout-style": typeof checkNoInlineLayoutStyle;
    "no-layout-div": typeof checkNoLayoutDiv;
    "no-global-kit-override": typeof checkNoGlobalKitOverride;
    "no-custom-scrollbar": typeof checkNoCustomScrollbar;
    "no-font-display-swap": typeof checkNoFontDisplaySwap;
    "no-nested-card": typeof checkNoNestedCard;
    "locked-slot-children": typeof checkLockedSlotChildren;
    "no-ascii-bracket-controls": typeof checkNoAsciiBracketControls;
    "icon-button-requires-label": typeof checkIconButtonRequiresLabel;
    "no-single-option-dropdown": typeof checkNoSingleOptionDropdown;
    "no-uppercase-literal": typeof checkNoUppercaseLiteral;
    "button-label-max-words": typeof checkButtonLabelMaxWords;
    "no-unexempted-subtitle": typeof checkNoUnexemptedSubtitle;
    "redundant-button-title": typeof checkRedundantButtonTitle;
    "banned-narration-boilerplate": typeof checkBannedNarrationBoilerplate;
};
export type ParsedFile = import("./ast.mjs").ParsedFile;
export type TemplateNode = import("./ast.mjs").TemplateNode;
export type Finding = {
    rule: string;
    line: number;
    message: string;
    fingerprint?: string;
};
export type LockdownContext = {
    definedTokens?: Set<string>;
    isThemeFile?: boolean;
};

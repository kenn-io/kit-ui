import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT_KEYS = [
  "schemaVersion",
  "colors",
  "typography",
  "spacing",
  "radii",
  "effects",
  "interaction",
  "layout",
  "assets",
] as const;
const COLOR_KEYS = [
  "backgroundPrimary",
  "backgroundSurface",
  "backgroundSurfaceHover",
  "backgroundInset",
  "borderDefault",
  "borderMuted",
  "textPrimary",
  "textSecondary",
  "textMuted",
  "action",
  "warning",
  "purple",
  "success",
  "danger",
  "teal",
  "waiting",
] as const;
const CONTRAST_COLOR_KEYS = [
  "textPrimary",
  "textSecondary",
  "textMuted",
  "borderDefault",
  "borderMuted",
  "action",
] as const;
const SIZE_KEYS = ["2xs", "xs", "sm", "md", "lg", "xl", "2xl"] as const;
const ASSET_KEYS = ["logo", "favicon", "sansFont", "monoFont"] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function record(value: unknown, field: string): Record<string, unknown> {
  if (!isRecord(value)) throw new Error(`${field} must be an object`);
  return value;
}

function exactKeys<Key extends string>(
  value: unknown,
  expected: readonly Key[],
  field: string,
): asserts value is Record<Key, unknown> {
  const actual = Object.keys(record(value, field));
  const allowed: readonly string[] = expected;
  for (const key of actual) {
    if (!allowed.includes(key)) throw new Error(`${field} has unknown field ${key}`);
  }
  for (const key of expected) {
    if (!actual.includes(key)) throw new Error(`${field}.${key} is required`);
  }
}

function nonemptyString(value: unknown, field: string): asserts value is string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`${field} must be a nonempty string`);
  }
}

function safeCssText(value: unknown, field: string): asserts value is string {
  nonemptyString(value, field);
  if (
    /[{};]/.test(value) ||
    /\/\*|\*\/|<!--|--!?>/.test(value) ||
    Array.from(value).some((character) => {
      const codePoint = character.codePointAt(0);
      return (
        codePoint !== undefined &&
        (codePoint <= 0x1f ||
          (codePoint >= 0x7f && codePoint <= 0x9f) ||
          codePoint === 0x2028 ||
          codePoint === 0x2029)
      );
    })
  ) {
    throw new Error(`${field} contains unsafe CSS`);
  }
}

const CSS_NUMBER = String.raw`(?:0|(?:\d+(?:\.\d+)?|\.\d+))`;
const CSS_SIGNED_NUMBER = String.raw`-?${CSS_NUMBER}`;
const CSS_LENGTH = String.raw`(?:0|${CSS_SIGNED_NUMBER}(?:px|rem|em))`;
const CSS_NONNEGATIVE_LENGTH = String.raw`(?:0|${CSS_NUMBER}(?:px|rem|em))`;
const CSS_LAYOUT_LENGTH = String.raw`(?:0|${CSS_NUMBER}(?:px|rem|em|vh|dvh))`;
const CSS_CUSTOM_PROPERTY = String.raw`var\(--[a-z][a-z0-9-]*\)`;
const CSS_HEX_COLOR = String.raw`#[0-9a-f]{6}`;
const CSS_CHANNEL = String.raw`(?:25[0-5]|2[0-4]\d|1?\d?\d)`;
const CSS_ALPHA = String.raw`(?:0(?:\.\d+)?|1(?:\.0+)?)`;
const CSS_RGBA_COLOR = String.raw`rgba\(\s*${CSS_CHANNEL}\s*,\s*${CSS_CHANNEL}\s*,\s*${CSS_CHANNEL}\s*,\s*${CSS_ALPHA}\s*\)`;
const CSS_COLOR = String.raw`(?:${CSS_HEX_COLOR}|${CSS_RGBA_COLOR}|${CSS_CUSTOM_PROPERTY})`;
const CSS_FONT_FAMILY = String.raw`(?:"[^"\\]+"|'[^'\\]+'|-?[A-Za-z][A-Za-z0-9 -]*)`;
const CSS_SHADOW_PART = String.raw`(?:inset\s+)?${CSS_LENGTH}(?:\s+${CSS_LENGTH}){1,3}\s+${CSS_COLOR}`;
const CSS_TRANSFORM_FUNCTION = String.raw`(?:translate(?:X|Y)?\(\s*${CSS_LENGTH}\s*\)|scale(?:X|Y)?\(\s*${CSS_SIGNED_NUMBER}\s*\)|rotate\(\s*${CSS_SIGNED_NUMBER}(?:deg|rad|turn)\s*\))`;

function cssMatch(
  value: unknown,
  field: string,
  pattern: RegExp,
  expected: string,
): asserts value is string {
  safeCssText(value, field);
  if (!pattern.test(value)) throw new Error(`${field} must be ${expected}`);
}

function fontFamilyName(value: unknown, field: string): asserts value is string {
  cssMatch(value, field, /^[A-Za-z][A-Za-z0-9 _-]*$/, "a font family name");
}

function fontFamilyList(value: unknown, field: string): asserts value is string {
  cssMatch(
    value,
    field,
    new RegExp(String.raw`^${CSS_FONT_FAMILY}(?:\s*,\s*${CSS_FONT_FAMILY})*$`),
    "a comma-separated font family list",
  );
}

function cssLength(value: unknown, field: string): asserts value is string {
  cssMatch(value, field, new RegExp(String.raw`^${CSS_NONNEGATIVE_LENGTH}$`), "a CSS length");
}

function cssTypographySize(value: unknown, field: string): asserts value is string {
  safeCssText(value, field);
  const match = new RegExp(String.raw`^(${CSS_NUMBER})rem$`, "i").exec(value);
  if (!match || Number(match[1]) <= 0) {
    throw new Error(`${field} must be a positive CSS rem length`);
  }
}

function cssSpacing(value: unknown, field: string): asserts value is string {
  cssMatch(value, field, new RegExp(String.raw`^${CSS_NUMBER}px$`, "i"), "a CSS pixel length");
}

function cssRadius(value: unknown, field: string): asserts value is string {
  cssMatch(
    value,
    field,
    new RegExp(String.raw`^(?:${CSS_NONNEGATIVE_LENGTH}|${CSS_NUMBER}%)$`),
    "a CSS length or percentage",
  );
}

function cssShadow(value: unknown, field: string): asserts value is string {
  cssMatch(
    value,
    field,
    new RegExp(String.raw`^(?:none|${CSS_SHADOW_PART}(?:\s*,\s*${CSS_SHADOW_PART})*)$`, "i"),
    "a box-shadow value",
  );
}

function cssColor(value: unknown, field: string): asserts value is string {
  cssMatch(value, field, new RegExp(String.raw`^${CSS_COLOR}$`, "i"), "a CSS color");
}

function cssOutline(value: unknown, field: string): asserts value is string {
  cssMatch(
    value,
    field,
    new RegExp(
      String.raw`^${CSS_NONNEGATIVE_LENGTH}\s+(?:solid|dashed|dotted|double)\s+${CSS_COLOR}$`,
      "i",
    ),
    "an outline width, style, and color",
  );
}

function cssDuration(value: unknown, field: string): asserts value is string {
  cssMatch(value, field, new RegExp(String.raw`^${CSS_NUMBER}(?:ms|s)$`, "i"), "a CSS duration");
}

function cssTransform(value: unknown, field: string): asserts value is string {
  cssMatch(
    value,
    field,
    new RegExp(
      String.raw`^(?:none|${CSS_TRANSFORM_FUNCTION}(?:\s+${CSS_TRANSFORM_FUNCTION})*)$`,
      "i",
    ),
    "a supported CSS transform",
  );
}

function cssLayoutLength(value: unknown, field: string): asserts value is string {
  cssMatch(value, field, new RegExp(String.raw`^${CSS_LAYOUT_LENGTH}$`), "a layout length");
}

function color(value: unknown, field: string): asserts value is string {
  if (typeof value !== "string" || !/^#[0-9a-f]{6}$/i.test(value)) {
    throw new Error(`${field} must be a six-digit hex color`);
  }
}

function integer(
  value: unknown,
  field: string,
  minimum = 0,
  maximum = Number.POSITIVE_INFINITY,
): asserts value is number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < minimum || value > maximum) {
    const range = Number.isFinite(maximum)
      ? `between ${minimum} and ${maximum}`
      : `at least ${minimum}`;
    throw new Error(`${field} must be an integer ${range}`);
  }
}

function numberInRange(
  value: unknown,
  field: string,
  minimum: number,
  maximum: number,
): asserts value is number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < minimum || value > maximum) {
    throw new Error(`${field} must be between ${minimum} and ${maximum}`);
  }
}

function validateColorSet(value: unknown, keys: readonly string[], field: string): void {
  exactKeys(value, keys, field);
  for (const key of keys) color(value[key], `${field}.${key}`);
}

function validateSet(
  value: unknown,
  keys: readonly string[],
  field: string,
  validator: (value: unknown, field: string) => void,
): void {
  exactKeys(value, keys, field);
  for (const key of keys) validator(value[key], `${field}.${key}`);
}

async function validateAsset(value: unknown, field: string, assetRoot: string): Promise<void> {
  exactKeys(value, ["path", "mediaType", "sha256"], field);
  nonemptyString(value.path, `${field}.path`);
  nonemptyString(value.mediaType, `${field}.mediaType`);
  if (typeof value.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(value.sha256)) {
    throw new Error(`${field}.sha256 must be a lowercase SHA-256 digest`);
  }

  if (path.isAbsolute(value.path) || value.path.split(/[\\/]/).includes("..")) {
    throw new Error(`${field}.path must stay inside the package`);
  }

  let bytes;
  try {
    bytes = await readFile(path.resolve(assetRoot, value.path));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`${field}.sha256 could not be verified: ${reason}`, { cause: error });
  }
  const actual = createHash("sha256").update(bytes).digest("hex");
  if (actual !== value.sha256) {
    throw new Error(`${field}.sha256 does not match ${value.path}`);
  }
}

type ColorKey = (typeof COLOR_KEYS)[number];
type ContrastColorKey = (typeof CONTRAST_COLOR_KEYS)[number];
type SizeKey = (typeof SIZE_KEYS)[number];
type ThemeMode = "light" | "dark";

interface Effects {
  shadowSm: string;
  shadowMd: string;
  shadowLg: string;
  overlay: string;
}

interface Asset {
  path: string;
  mediaType: string;
  sha256: string;
}

export interface BrandContract {
  schemaVersion: 1;
  colors: {
    light: Record<ColorKey, string>;
    dark: Record<ColorKey, string>;
    highContrastLight: Record<ContrastColorKey, string>;
    highContrastDark: Record<ContrastColorKey, string>;
  };
  typography: {
    families: { sans: string; mono: string };
    fallbacks: { sans: string; mono: string };
    weights: { medium: number; semibold: number; bold: number };
    desktop: Record<SizeKey, string>;
    touch: Record<SizeKey, string>;
    root: SizeKey;
  };
  spacing: Record<string, string>;
  radii: { sm: string; md: string; lg: string };
  effects: Record<ThemeMode, Effects>;
  interaction: {
    focusRing: string;
    transitionFast: string;
    opacityDisabled: number;
    borderWidth: string;
    pressTransform: string;
  };
  layout: {
    headerHeight: string;
    navItemHeight: string;
    navSubitemHeight: string;
    statusBarHeight: string;
    splitHandleSize: string;
    zPopover: number;
    zOverlay: number;
    zTooltip: number;
  };
  assets: Record<(typeof ASSET_KEYS)[number], Asset>;
}

function isSizeKey(value: unknown): value is SizeKey {
  return SIZE_KEYS.some((key) => key === value);
}

/** Checks every field of a parsed brand.json, then returns it typed. */
export async function validateBrandContract(
  contract: unknown,
  { assetRoot }: { assetRoot: string },
): Promise<BrandContract> {
  exactKeys(contract, ROOT_KEYS, "brand");
  if (contract.schemaVersion !== 1) throw new Error("schemaVersion must be 1");

  const { colors } = contract;
  exactKeys(colors, ["light", "dark", "highContrastLight", "highContrastDark"], "colors");
  validateColorSet(colors.light, COLOR_KEYS, "colors.light");
  validateColorSet(colors.dark, COLOR_KEYS, "colors.dark");
  validateColorSet(colors.highContrastLight, CONTRAST_COLOR_KEYS, "colors.highContrastLight");
  validateColorSet(colors.highContrastDark, CONTRAST_COLOR_KEYS, "colors.highContrastDark");

  const { typography } = contract;
  exactKeys(
    typography,
    ["families", "fallbacks", "weights", "desktop", "touch", "root"],
    "typography",
  );
  const { families, fallbacks, weights } = typography;
  exactKeys(families, ["sans", "mono"], "typography.families");
  exactKeys(fallbacks, ["sans", "mono"], "typography.fallbacks");
  exactKeys(weights, ["medium", "semibold", "bold"], "typography.weights");
  for (const key of ["sans", "mono"] as const) {
    fontFamilyName(families[key], `typography.families.${key}`);
    fontFamilyList(fallbacks[key], `typography.fallbacks.${key}`);
  }
  for (const key of ["medium", "semibold", "bold"] as const) {
    integer(weights[key], `typography.weights.${key}`, 1, 1000);
  }
  validateSet(typography.desktop, SIZE_KEYS, "typography.desktop", cssTypographySize);
  validateSet(typography.touch, SIZE_KEYS, "typography.touch", cssTypographySize);
  if (!isSizeKey(typography.root)) {
    throw new Error("typography.root must name a typography size");
  }

  validateSet(contract.spacing, ["1", "2", "3", "4", "5", "6", "7", "8"], "spacing", cssSpacing);
  validateSet(contract.radii, ["sm", "md", "lg"], "radii", cssRadius);
  const { effects } = contract;
  exactKeys(effects, ["light", "dark"], "effects");
  for (const mode of ["light", "dark"] as const) {
    const modeEffects: unknown = effects[mode];
    exactKeys(modeEffects, ["shadowSm", "shadowMd", "shadowLg", "overlay"], `effects.${mode}`);
    for (const key of ["shadowSm", "shadowMd", "shadowLg"] as const) {
      cssShadow(modeEffects[key], `effects.${mode}.${key}`);
    }
    cssColor(modeEffects.overlay, `effects.${mode}.overlay`);
  }
  const { interaction } = contract;
  exactKeys(
    interaction,
    ["focusRing", "transitionFast", "opacityDisabled", "borderWidth", "pressTransform"],
    "interaction",
  );
  cssOutline(interaction.focusRing, "interaction.focusRing");
  cssDuration(interaction.transitionFast, "interaction.transitionFast");
  cssLength(interaction.borderWidth, "interaction.borderWidth");
  cssTransform(interaction.pressTransform, "interaction.pressTransform");
  numberInRange(interaction.opacityDisabled, "interaction.opacityDisabled", 0, 1);

  const { layout } = contract;
  exactKeys(
    layout,
    [
      "headerHeight",
      "navItemHeight",
      "navSubitemHeight",
      "statusBarHeight",
      "splitHandleSize",
      "zPopover",
      "zOverlay",
      "zTooltip",
    ],
    "layout",
  );
  cssLayoutLength(layout.headerHeight, "layout.headerHeight");
  cssLayoutLength(layout.navItemHeight, "layout.navItemHeight");
  cssLayoutLength(layout.navSubitemHeight, "layout.navSubitemHeight");
  cssLayoutLength(layout.statusBarHeight, "layout.statusBarHeight");
  cssLayoutLength(layout.splitHandleSize, "layout.splitHandleSize");
  for (const key of ["zPopover", "zOverlay", "zTooltip"] as const) {
    integer(layout[key], `layout.${key}`);
  }

  const { assets } = contract;
  exactKeys(assets, ASSET_KEYS, "assets");
  await Promise.all(
    ASSET_KEYS.map((key) => validateAsset(assets[key], `assets.${key}`, assetRoot)),
  );
  // Every field was checked above; TypeScript cannot carry those checks
  // through the nested objects.
  return contract as BrandContract;
}

export async function loadBrandContract(brandPath: string): Promise<BrandContract> {
  const contract: unknown = JSON.parse(await readFile(brandPath, "utf8"));
  return validateBrandContract(contract, { assetRoot: path.dirname(brandPath) });
}

const COLOR_VARIABLES: ReadonlyArray<readonly [ColorKey, string]> = [
  ["backgroundPrimary", "--bg-primary"],
  ["backgroundSurface", "--bg-surface"],
  ["backgroundSurfaceHover", "--bg-surface-hover"],
  ["backgroundInset", "--bg-inset"],
  ["borderDefault", "--border-default"],
  ["borderMuted", "--border-muted"],
  ["textPrimary", "--text-primary"],
  ["textSecondary", "--text-secondary"],
  ["textMuted", "--text-muted"],
  ["action", "--accent-blue"],
  ["warning", "--accent-amber"],
  ["purple", "--accent-purple"],
  ["success", "--accent-green"],
  ["danger", "--accent-red"],
  ["teal", "--accent-teal"],
  ["waiting", "--status-waiting"],
];

function isContrastColorKey(key: ColorKey): key is ContrastColorKey {
  return CONTRAST_COLOR_KEYS.some((contrastKey) => contrastKey === key);
}

const CONTRAST_VARIABLES = COLOR_VARIABLES.flatMap(([key, variable]) =>
  isContrastColorKey(key) ? [[key, variable] as const] : [],
);

// The formatter's line width. A longer declaration moves its value to the
// next line, as the formatter does, so the committed file stays formatted.
const PRINT_WIDTH = 100;

type Declaration = readonly [name: string, value: string | number];

function declarations(entries: readonly Declaration[], indent = "  "): string {
  return entries
    .map(([name, value]) => {
      const line = `${indent}${name}: ${value};`;
      return line.length > PRINT_WIDTH ? `${indent}${name}:\n${indent}  ${value};` : line;
    })
    .join("\n");
}

function colorDeclarations(colors: Record<ColorKey, string>, indent = "  "): string {
  return declarations(
    COLOR_VARIABLES.map(([key, variable]) => [variable, colors[key]]),
    indent,
  );
}

function contrastSourceVariable(mode: ThemeMode, variable: string): string {
  return `--kit-brand-hc-${mode}-${variable.slice(2)}`;
}

function contrastSourceDeclarations(
  mode: ThemeMode,
  colors: Record<ContrastColorKey, string>,
  indent = "  ",
): string {
  return declarations(
    CONTRAST_VARIABLES.map(([key, variable]) => [
      contrastSourceVariable(mode, variable),
      colors[key],
    ]),
    indent,
  );
}

function contrastDeclarations(mode: ThemeMode): string {
  return declarations([
    ...CONTRAST_VARIABLES.map(
      ([, variable]) => [variable, `var(${contrastSourceVariable(mode, variable)})`] as const,
    ),
    // Note alerts follow the high-contrast blue over any app's --accent-note.
    ["--accent-note", "var(--accent-blue)"],
  ]);
}

function sizeDeclarations(sizes: Record<SizeKey, string>, indent = "  "): string {
  return declarations(
    SIZE_KEYS.map((key) => [`--font-size-${key}`, sizes[key]]),
    indent,
  );
}

export function generateBrandCss(contract: BrandContract): string {
  const { colors, typography, spacing, radii, effects, interaction, layout } = contract;
  const lightExtras: Declaration[] = [
    ["--shadow-sm", effects.light.shadowSm],
    ["--shadow-md", effects.light.shadowMd],
    ["--shadow-lg", effects.light.shadowLg],
    ["--overlay-bg", effects.light.overlay],
    ["--radius-sm", radii.sm],
    ["--radius-md", radii.md],
    ["--radius-lg", radii.lg],
    ["--focus-ring", interaction.focusRing],
    ["--transition-fast", interaction.transitionFast],
    ["--opacity-disabled", interaction.opacityDisabled],
    ["--border-width", interaction.borderWidth],
    ["--press-transform", interaction.pressTransform],
    ["--font-weight-medium", typography.weights.medium],
    ["--font-weight-semibold", typography.weights.semibold],
    ["--font-weight-bold", typography.weights.bold],
    ["--font-sans", `${JSON.stringify(typography.families.sans)}, ${typography.fallbacks.sans}`],
    ["--font-mono", `${JSON.stringify(typography.families.mono)}, ${typography.fallbacks.mono}`],
  ];
  for (const key of SIZE_KEYS) lightExtras.push([`--font-size-${key}`, typography.desktop[key]]);
  lightExtras.push(["--font-size-root", `var(--font-size-${typography.root})`]);
  for (const [key, value] of Object.entries(spacing)) lightExtras.push([`--space-${key}`, value]);
  lightExtras.push(
    ["--header-height", layout.headerHeight],
    ["--nav-item-height", layout.navItemHeight],
    ["--nav-subitem-height", layout.navSubitemHeight],
    ["--status-bar-height", layout.statusBarHeight],
    ["--split-handle-size", layout.splitHandleSize],
    ["--z-popover", layout.zPopover],
    ["--z-overlay", layout.zOverlay],
    ["--z-tooltip", layout.zTooltip],
  );

  // The base tokens sit in the kit.tokens cascade layer, under the app's
  // own retuning (kit.app) and a host page's theme (kit.host). High contrast
  // stays unlayered so it still beats every layer and app override.
  return `/* Generated from brand.json by scripts/generate-brand.ts. Do not edit. */
@layer kit.tokens, kit.app, kit.host;

@layer kit.tokens {
  :root {
${colorDeclarations(colors.light, "    ")}
${contrastSourceDeclarations("light", colors.highContrastLight, "    ")}
${contrastSourceDeclarations("dark", colors.highContrastDark, "    ")}
${declarations(lightExtras, "    ")}
    color-scheme: light;
  }

  :root.dark {
${colorDeclarations(colors.dark, "    ")}
${declarations(
  [
    ["--shadow-sm", effects.dark.shadowSm],
    ["--shadow-md", effects.dark.shadowMd],
    ["--shadow-lg", effects.dark.shadowLg],
    ["--overlay-bg", effects.dark.overlay],
  ],
  "    ",
)}
    color-scheme: dark;
  }

  @media (hover: none) and (pointer: coarse) {
    :root {
${sizeDeclarations(typography.touch, "      ")}
    }
  }

  :root.kit-type-touch {
${sizeDeclarations(typography.touch, "    ")}
  }
}

:root.high-contrast {
${contrastDeclarations("light")}
}

:root.dark.high-contrast {
${contrastDeclarations("dark")}
}
`;
}

async function main(): Promise<void> {
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const brandPath = path.join(repositoryRoot, "src/lib/brand.json");
  const outputPath = path.join(repositoryRoot, "src/lib/brand.css");
  const contract = await loadBrandContract(brandPath);
  await writeFile(outputPath, generateBrandCss(contract), "utf8");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}

export type SpaceStep = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export type SemanticGap = "none" | "field" | "row" | "section" | "group";

export type LayoutGap = SemanticGap | SpaceStep;

export type StackAlign = "stretch" | "start" | "center" | "end";

export type InlineAlign = "center" | "start" | "end" | "baseline" | "stretch";

export type InlineJustify = "start" | "center" | "end";

export type GridMinWidth = "sm" | "md" | "lg";

export type SplitSidePosition = "left" | "right";

export type SplitSideWidth = "sm" | "md" | "lg" | number;

export type SplitMobileMode = "stack" | "detail";

export interface SplitResizeConfig {
  min: number;
  max: number;
  ariaLabel?: string;
  storageKey?: string;
}

export type StackTag = "div" | "section" | "ul" | "ol" | "form" | "nav" | "header" | "footer";

const ALIGN_MAP: Record<InlineAlign, string> = {
  stretch: "stretch",
  start: "flex-start",
  center: "center",
  end: "flex-end",
  baseline: "baseline",
};

const JUSTIFY_MAP: Record<InlineJustify, string> = {
  start: "flex-start",
  center: "center",
  end: "flex-end",
};

export function resolveLayoutGap(gap: LayoutGap): string {
  if (gap === "none") return "0px";
  if (gap === "field") return "var(--field-gap)";
  if (gap === "row") return "var(--row-gap)";
  if (gap === "section") return "var(--section-gap)";
  if (gap === "group") return "var(--group-gap)";
  return `var(--space-${gap})`;
}

export function resolveFlexAlign(align: InlineAlign): string {
  return ALIGN_MAP[align];
}

export function resolveFlexJustify(justify: InlineJustify): string {
  return JUSTIFY_MAP[justify];
}

export function resolveGridMinWidth(minWidth: GridMinWidth): string {
  if (minWidth === "sm") return "12rem";
  if (minWidth === "lg") return "22rem";
  return "16rem";
}

export function resolveSplitSideWidth(width: SplitSideWidth): number {
  if (typeof width === "number") return width;
  if (width === "sm") return 260;
  if (width === "lg") return 380;
  return 320;
}

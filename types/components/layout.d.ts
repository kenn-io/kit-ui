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
export declare function resolveLayoutGap(gap: LayoutGap): string;
export declare function resolveFlexAlign(align: InlineAlign): string;
export declare function resolveFlexJustify(justify: InlineJustify): string;
export declare function resolveGridMinWidth(minWidth: GridMinWidth): string;
export declare function resolveSplitSideWidth(width: SplitSideWidth): number;

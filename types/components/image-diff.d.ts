export type ImageDiffMode = "two-up" | "swipe" | "onion-skin" | "difference";
export interface ImageDiffSide {
    /** Image URL — remote, relative, or data:/blob: URL. */
    src: string;
    /** Accessible description for this side's image. */
    alt: string;
    /** Label overriding ImageDiff's beforeLabel or afterLabel (e.g. "Published", "New"). */
    label?: string;
    /** Extra metadata shown beside natural pixel dimensions (e.g. file size). */
    meta?: string;
}
export interface ImageDiffLabels {
    beforeLabel?: string;
    afterLabel?: string;
    modeAriaLabel?: string;
    swipeAriaLabel?: string;
    opacityAriaLabel?: string;
    errorLabel?: string;
    modeLabels?: Partial<Record<ImageDiffMode, string>>;
}
export interface ImageDimensions {
    width: number;
    height: number;
}
export declare const IMAGE_DIFF_MODES: readonly ImageDiffMode[];
export declare const DEFAULT_IMAGE_DIFF_MODE_LABELS: Record<ImageDiffMode, string>;
/** Shared canvas dimensions covering both images 1:1 from top-left without stretching. */
export declare function alignedStageDimensions(before: ImageDimensions | null, after: ImageDimensions | null): ImageDimensions | null;
/** Format measured natural pixel dimensions plus optional caller metadata. */
export declare function formatImageDiffMeta(dim: ImageDimensions | null, meta?: string): string;
/** Clamp a pointer's horizontal coordinate inside a rect to an integer percentage in [0, 100]. */
export declare function swipePercentFromClientX(clientX: number, rect: {
    left: number;
    width: number;
}): number;

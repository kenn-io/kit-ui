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

export const IMAGE_DIFF_MODES: readonly ImageDiffMode[] = [
  "two-up",
  "swipe",
  "onion-skin",
  "difference",
];

export const DEFAULT_IMAGE_DIFF_MODE_LABELS: Record<ImageDiffMode, string> = {
  "two-up": "2-up",
  swipe: "Swipe",
  "onion-skin": "Onion skin",
  difference: "Difference",
};

/** Shared canvas dimensions covering both images 1:1 from top-left without stretching. */
export function alignedStageDimensions(
  before: ImageDimensions | null,
  after: ImageDimensions | null,
): ImageDimensions | null {
  if (!before || !after) return null;
  if (
    !Number.isFinite(before.width) ||
    !Number.isFinite(before.height) ||
    !Number.isFinite(after.width) ||
    !Number.isFinite(after.height) ||
    before.width <= 0 ||
    before.height <= 0 ||
    after.width <= 0 ||
    after.height <= 0
  ) {
    return null;
  }
  return {
    width: Math.max(before.width, after.width),
    height: Math.max(before.height, after.height),
  };
}

/** Format measured natural pixel dimensions plus optional caller metadata. */
export function formatImageDiffMeta(dim: ImageDimensions | null, meta?: string): string {
  const parts: string[] = [];
  if (dim && dim.width > 0 && dim.height > 0) parts.push(`${dim.width} × ${dim.height}`);
  if (meta?.trim()) parts.push(meta.trim());
  return parts.join(" · ");
}

/** Clamp a pointer's horizontal coordinate inside a rect to an integer percentage in [0, 100]. */
export function swipePercentFromClientX(
  clientX: number,
  rect: { left: number; width: number },
): number {
  if (!Number.isFinite(rect.width) || rect.width <= 0) return 50;
  return Math.round(Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100)));
}

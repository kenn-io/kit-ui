import type { ImageDiffLabels, ImageDiffMode, ImageDiffSide, ImageDimensions } from "./image-diff.js";
export type { ImageDiffLabels, ImageDiffMode, ImageDiffSide, ImageDimensions };
interface Props {
    before: ImageDiffSide;
    after: ImageDiffSide;
    mode?: ImageDiffMode;
    onmodechange?: (mode: ImageDiffMode) => void;
    beforeLabel?: string;
    afterLabel?: string;
    modeLabels?: Partial<Record<ImageDiffMode, string>>;
    modeAriaLabel?: string;
    swipeAriaLabel?: string;
    opacityAriaLabel?: string;
    errorLabel?: string;
    class?: string;
}
declare const ImageDiff: import("svelte").Component<Props, {}, "mode">;
type ImageDiff = ReturnType<typeof ImageDiff>;
export default ImageDiff;

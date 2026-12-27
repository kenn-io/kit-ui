import type { SplitMobileMode, SplitResizeConfig, SplitSidePosition, SplitSideWidth } from "./layout.js";
export type { SplitMobileMode, SplitResizeConfig, SplitSidePosition, SplitSideWidth };
import { type Snippet } from "svelte";
interface Props {
    /** Which edge the fixed/resizable side pane occupies on wide viewports. */
    sidePosition?: SplitSidePosition;
    /** Default width of the side pane (sm=260px, md=320px, lg=380px, or px number). */
    sideWidth?: SplitSideWidth;
    /** Optional interactive resize handle with clamping and localStorage persistence. */
    resizable?: SplitResizeConfig;
    /** Narrow-viewport (<=760px) behavior: stack vertically, or show either side or main. */
    mobileMode?: SplitMobileMode;
    /** When `mobileMode="detail"`, show `main` (true) or `side` (false) at <=760px. */
    showDetail?: boolean;
    /** Bindable DOM node for the side pane (e.g. IntersectionObserver scroll root). */
    sideRef?: HTMLElement | undefined;
    /** Bindable DOM node for the main pane. */
    mainRef?: HTMLElement | undefined;
    sideLabel?: string;
    mainLabel?: string;
    class?: string;
    /** Fixed or resizable side pane content. */
    side: Snippet;
    /** Primary content pane. */
    main: Snippet;
}
declare const SplitPane: import("svelte").Component<Props, {}, "sideRef" | "mainRef">;
type SplitPane = ReturnType<typeof SplitPane>;
export default SplitPane;

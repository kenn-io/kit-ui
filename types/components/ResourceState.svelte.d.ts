import { resolveResourcePresentation, type ResourcePresentation, type ResourcePresentationInput, type ResourceProblem } from "./resource-state.js";
export { resolveResourcePresentation };
export type { ResourcePresentation, ResourcePresentationInput, ResourceProblem };
import type { Snippet } from "svelte";
interface Props {
    loaded: boolean;
    itemCount: number;
    problem?: ResourceProblem | null;
    filtered?: boolean;
    busy?: boolean;
    /** Accessible spinner label while loading (no visible text is rendered). */
    loadingLabel?: string;
    errorTitle?: string;
    staleTitle?: string;
    emptyTitle: string;
    emptyDescription?: string;
    filteredTitle?: string;
    retryLabel?: string;
    clearLabel?: string;
    /** Omit when repeating the read cannot resolve the error. */
    onretry?: () => void;
    onclear?: () => void;
    /** Rendered above ready/empty/filtered-empty content (and below a stale banner). */
    metadata?: Snippet;
    empty?: Snippet;
    filteredEmpty?: Snippet;
    children?: Snippet;
    class?: string;
}
declare const ResourceState: import("svelte").Component<Props, {}, "">;
type ResourceState = ReturnType<typeof ResourceState>;
export default ResourceState;

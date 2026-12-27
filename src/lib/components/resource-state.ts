export type ResourcePresentation =
  | "loading"
  | "initial-error"
  | "stale"
  | "empty"
  | "filtered-empty"
  | "ready";

export interface ResourceProblem {
  title?: string;
  detail?: string;
  code?: string | number;
  unreachable?: boolean;
}

export interface ResourcePresentationInput {
  loaded: boolean;
  itemCount: number;
  problem: ResourceProblem | null | undefined;
  filtered?: boolean;
}

/**
 * Resolve the canonical 6-state presentation for a fetched resource:
 * - problem before first load -> initial-error
 * - problem after data already loaded -> stale (keeps content visible with warning)
 * - not yet loaded -> loading
 * - loaded with 0 items -> filtered-empty (when filtered) or empty
 * - otherwise -> ready
 */
export function resolveResourcePresentation({
  loaded,
  itemCount,
  problem,
  filtered = false,
}: ResourcePresentationInput): ResourcePresentation {
  if (problem && !loaded) return "initial-error";
  if (problem) return "stale";
  if (!loaded) return "loading";
  if (itemCount === 0) return filtered ? "filtered-empty" : "empty";
  return "ready";
}

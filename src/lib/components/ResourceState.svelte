<script module lang="ts">
  import {
    resolveResourcePresentation,
    type ResourcePresentation,
    type ResourcePresentationInput,
    type ResourceProblem,
  } from "./resource-state.js";

  export { resolveResourcePresentation };
  export type { ResourcePresentation, ResourcePresentationInput, ResourceProblem };
</script>

<script lang="ts">
  import type { Snippet } from "svelte";
  import Button from "./Button.svelte";
  import EmptyState from "./EmptyState.svelte";
  import LoadError from "./LoadError.svelte";
  import Notice from "./Notice.svelte";
  import Spinner from "./Spinner.svelte";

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

  let {
    loaded,
    itemCount,
    problem = null,
    filtered = false,
    busy = false,
    loadingLabel = "Loading",
    errorTitle = "Request failed",
    staleTitle = "Showing the last successful result",
    emptyTitle,
    emptyDescription = undefined,
    filteredTitle = "No matching results",
    retryLabel = "Retry",
    clearLabel = "Clear filters",
    onretry = undefined,
    onclear = undefined,
    metadata = undefined,
    empty = undefined,
    filteredEmpty = undefined,
    children = undefined,
    class: className = "",
  }: Props = $props();

  const presentation = $derived(
    resolveResourcePresentation({ loaded, itemCount, problem, filtered }),
  );
</script>

<div class={["kit-resource-state", className]} data-state={presentation}>
  {#if presentation === "loading"}
    <div class="kit-resource-state__loading">
      <Spinner label={loadingLabel} />
    </div>
  {:else if presentation === "initial-error"}
    {#if onretry}
      <LoadError
        title={problem?.title ?? errorTitle}
        code={problem?.code}
        unreachable={problem?.unreachable ?? false}
        message={problem?.detail}
        {retryLabel}
        {onretry}
      />
    {:else}
      <Notice
        tone="error"
        title={problem?.title ?? errorTitle}
        message={problem?.detail ?? "The request could not be completed."}
        actionLabel={onclear ? clearLabel : undefined}
        onaction={onclear}
      />
    {/if}
  {:else}
    {#if presentation === "stale"}
      <Notice
        tone="warning"
        title={staleTitle}
        message={problem?.detail}
        actionLabel={onretry && !busy ? retryLabel : undefined}
        onaction={onretry}
      />
    {/if}

    {#if metadata}
      {@render metadata()}
    {/if}

    {#if presentation === "empty"}
      {#if empty}
        {@render empty()}
      {:else}
        <EmptyState title={emptyTitle} description={emptyDescription} />
      {/if}
    {:else if presentation === "filtered-empty"}
      {#if filteredEmpty}
        {@render filteredEmpty()}
      {:else}
        <EmptyState title={filteredTitle}>
          {#if onclear}
            <Button label={clearLabel} tone="info" surface="solid" onclick={onclear} />
          {/if}
        </EmptyState>
      {/if}
    {:else if children}
      {@render children()}
    {/if}
  {/if}
</div>

<style>
  .kit-resource-state {
    display: flex;
    flex-direction: column;
    gap: var(--section-gap, var(--space-4));
    min-width: 0;
    width: 100%;
  }

  .kit-resource-state__loading {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 200px;
  }
</style>

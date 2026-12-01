<script module lang="ts">
  import { formatDiffStat } from "./diff-stats.js";

  export { formatDiffStat };
</script>

<script lang="ts">
  interface Props {
    additions: number;
    deletions: number;
    /** Fade a side when it's zero. */
    dimZeros?: boolean;
  }

  const { additions, deletions, dimZeros = false }: Props = $props();

  function lineLabel(count: number, singular: string): string {
    return `${count} ${singular}${count === 1 ? "" : "s"}`;
  }
</script>

<span
  class="kit-diff-stats"
  aria-label={`${lineLabel(additions, "addition")}, ${lineLabel(deletions, "deletion")}`}
>
  <span class="kit-diff-stats__add" class:kit-diff-stats__value--dim={dimZeros && additions === 0}>
    +{formatDiffStat(additions)}
  </span>
  <span class="kit-diff-stats__del" class:kit-diff-stats__value--dim={dimZeros && deletions === 0}>
    −{formatDiffStat(deletions)}
  </span>
</span>

<style>
  .kit-diff-stats {
    display: inline-flex;
    gap: var(--space-3);
    align-items: baseline;
    font-family: var(--font-mono);
    font-weight: 400;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .kit-diff-stats__add,
  .kit-diff-stats__del {
    min-width: 0;
  }

  .kit-diff-stats__add {
    color: var(--accent-green);
  }

  .kit-diff-stats__del {
    color: var(--accent-red);
  }

  .kit-diff-stats__value--dim {
    opacity: 0.35;
  }
</style>

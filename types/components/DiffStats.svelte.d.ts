import { formatDiffStat } from "./diff-stats.js";
export { formatDiffStat };
interface Props {
    additions: number;
    deletions: number;
    /** Fade a side when it's zero. */
    dimZeros?: boolean;
}
declare const DiffStats: import("svelte").Component<Props, {}, "">;
type DiffStats = ReturnType<typeof DiffStats>;
export default DiffStats;

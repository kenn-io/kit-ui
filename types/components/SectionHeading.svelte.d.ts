import type { Snippet } from "svelte";
interface Props {
    /** Heading text. Use either `title` or `children`. */
    title?: string;
    /** Semantic heading level; visual styling stays consistent across levels. */
    level?: 2 | 3;
    /** Optional tabular item count displayed beside the title. */
    count?: number;
    id?: string;
    /** Trailing controls aligned with the heading, such as an Add button. */
    actions?: Snippet;
    children?: Snippet;
    class?: string;
}
declare const SectionHeading: import("svelte").Component<Props, {}, "">;
type SectionHeading = ReturnType<typeof SectionHeading>;
export default SectionHeading;

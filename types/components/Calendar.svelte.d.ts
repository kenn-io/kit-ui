import { type CalendarNavLabels, type WeekStart, type DateRange } from "./date-range.js";
interface Props extends CalendarNavLabels {
    /** First weekday for calendar layout and week selection. */
    weekStart?: WeekStart | undefined;
    /** Any date inside the visible month (YYYY-MM-DD, bindable). */
    month?: string;
    /** Inclusive range to highlight (e.g. the current selection). */
    selected?: DateRange | null;
    /** Separate days to show selected, each on its own (no band). */
    selectedDates?: readonly string[] | null;
    /** Called with the clicked date (YYYY-MM-DD). */
    onpick?: (date: string) => void;
    /** Dates after this are disabled (still focusable, never picked);
     * paging into fully-later months is blocked. */
    maxDate?: string | null;
    /** BCP 47 tag for month/weekday/day names, for apps whose language
     * setting can diverge from the browser locale. Omitted = browser locale.
     * (`| undefined` keeps forwarding consumers with
     * exactOptionalPropertyTypes happy.) */
    locale?: string | undefined;
    /** Activity per day, keyed by `YYYY-MM-DD`: a count such as messages or
     * documents. Days with a count are shaded in four steps and their
     * accessible label includes it. */
    activity?: Readonly<Record<string, number>> | null | undefined;
    /** Shade step (0–4) for a day's count, for apps with their own scale.
     * Defaults to quarters of the busiest day in view. */
    activityScale?: ((count: number, date: string) => number) | undefined;
    /** Text for a day's count in its accessible label, after the date. */
    activityLabel?: ((count: number) => string) | undefined;
    /** "grid" is the six-week month grid; "strip" is the visible month as
     * one horizontal row of weekday/number cells. */
    layout?: "grid" | "strip" | undefined;
    /** Days to mark with a dot, such as days matching the app's filters.
     * Independent of activity, selection and pickability. */
    matches?: ((date: string) => boolean) | undefined;
    /** Text appended to a marked day's accessible label. */
    matchLabel?: string | undefined;
    class?: string;
}
declare const Calendar: import("svelte").Component<Props, {
    focus: (options?: FocusOptions) => void;
}, "month">;
type Calendar = ReturnType<typeof Calendar>;
export default Calendar;

/**
 * The three ways a user can pick a range with DateRangePicker. Consumers keep one
 * of these; resolveRange() turns any of them into a concrete {from, to}.
 *
 * - relative: a rolling window ending today (last N days; days === 0 means
 *   "all", anchored to `earliestDate`).
 * - calendar: a single day/week/month period the user can step through.
 * - custom: an explicit from/to span, or (with DateRangePicker's
 *   `dateSets`) a set of separate days in `dates` that `from`/`to` bound.
 */
export type RangeMode = "relative" | "calendar" | "custom";
export type WeekStart = "monday" | "sunday";
export type CalendarUnit = "day" | "week" | "month";
export interface RelativeSelection {
    mode: "relative";
    days: number;
}
export interface CalendarSelection {
    mode: "calendar";
    unit: CalendarUnit;
    /** Any YYYY-MM-DD inside the period; bounds derive from it. */
    anchor: string;
}
export interface CustomSelection {
    mode: "custom";
    from: string;
    to: string;
    /** Only from a DateRangePicker with `dateSets`: the separate days a set
     * phrase picked ("last 3 Fridays"), ascending, from `from` to `to`.
     * Absent for an ordinary span. */
    dates?: string[] | undefined;
    /** The set's name for display ("Fridays"), alongside `dates`. */
    label?: string | undefined;
}
export type RangeSelection = RelativeSelection | CalendarSelection | CustomSelection;
export interface DateRange {
    from: string;
    to: string;
}
/**
 * Calendar's i18n-able nav/drill-down labels. DateRangePicker accepts the
 * same keys and forwards them verbatim, so the set (and Calendar's English
 * defaults) live in one place.
 */
export interface CalendarNavLabels {
    previousMonthLabel?: string | undefined;
    nextMonthLabel?: string | undefined;
    /** Nav labels while zoomed out to the month / year grids. */
    previousYearLabel?: string | undefined;
    nextYearLabel?: string | undefined;
    previousYearsLabel?: string | undefined;
    nextYearsLabel?: string | undefined;
    /** Appended to the header button's accessible name to hint at the drill-down. */
    chooseMonthLabel?: string | undefined;
    chooseYearLabel?: string | undefined;
}
export interface RangePreset {
    /** Compact pill label. */
    label: string;
    /** Trigger-button label. */
    longLabel: string;
    /** Days back from today; 0 means all-time. */
    days: number;
}
export declare const DEFAULT_RANGE_PRESETS: RangePreset[];
/** Parse and format civil dates without local timezone transitions. */
export declare function parseDate(date: string): Date;
/** Format a Date as a local-timezone YYYY-MM-DD string. */
export declare function localDateStr(d: Date): string;
/** Local date string for `n` days before today. */
export declare function daysAgo(n: number): string;
/** Today as a local YYYY-MM-DD string. */
export declare function todayStr(): string;
/**
 * The "from" bound of an all-time range: `earliestDate` when known,
 * otherwise one year back.
 */
export declare function allFromDate(earliestDate: string | null | undefined): string;
/**
 * The concrete bounds of a relative preset (days <= 0 means all-time —
 * 0 by contract; negatives are nonsensical and treated the same).
 * "Last N days" means N calendar days inclusive of today — today plus the
 * N−1 preceding dates — so with inclusive bounds `from` is daysAgo(N−1).
 */
export declare function presetRange(days: number, earliestDate?: string | null): DateRange;
/**
 * The inclusive from/to bounds of a calendar period containing `anchor`.
 * Day is a single date; week starts on Monday unless weekStart is sunday; month is the
 * calendar month.
 */
export declare function periodBounds(unit: CalendarUnit, anchor: string, weekStart?: WeekStart): DateRange;
/**
 * Move a calendar anchor one period in `dir`: one day, seven days, or one
 * calendar month (clamping the day so Jan 31 -> Feb 28 rather than
 * overflowing into March).
 */
export declare function stepAnchor(unit: CalendarUnit, anchor: string, dir: -1 | 1): string;
/** Move `anchor` by `months` calendar months, clamping the day to the
 * target month's length (Jan 31 + 1 → Feb 28; Feb 29 + 12 → Feb 28). */
export declare function shiftMonths(anchor: string, months: number): string;
/**
 * The date a day-grid key moves focus to from `from`, following the
 * WAI-ARIA APG date picker grid: arrows move a day or a week, Home/End go
 * to the ends of the week (by `weekStart`), PageUp/PageDown move a month
 * and with Shift a year. Returns null for any other key. `rtl` swaps the
 * horizontal arrows.
 */
export declare function dayGridKeyTarget(key: string, from: string, options?: {
    shiftKey?: boolean;
    weekStart?: WeekStart;
    rtl?: boolean;
}): string | null;
export declare function addDays(anchor: string, days: number): string;
/**
 * The 42 dates (six weeks, Monday-first by default) covering `anchor`'s month — the
 * cells of a fixed-height month grid. Leading/trailing dates belong to the
 * adjacent months.
 */
export declare function monthGridDates(anchor: string, weekStart?: WeekStart): string[];
/** Store `value` under `key` in a size-capped cache (FIFO eviction) and
 * return it. Shared with date-phrase.ts's locale word tables. */
export declare function capped<V>(cache: Map<string, V>, key: string, value: V): V;
/** Configurable first weekday, Monday by default. Weekday column labels ("Mon", …). `locale` is a BCP 47 tag;
 * omitted = the browser locale. */
export declare function weekdayLabels(locale?: string, weekStart?: WeekStart): string[];
/** January-first month labels ("Jan"/"January", …). `locale` omitted = the
 * browser locale. */
export declare function monthLabels(style: "short" | "long", locale?: string): string[];
/** Turn any selection into concrete inclusive {from, to} bounds. */
export declare function resolveRange(sel: RangeSelection, earliestDate?: string | null, weekStart?: WeekStart): DateRange;
/** "Jun 29" style short label. `locale` omitted = the browser locale. */
export declare function formatShortDate(date: string, locale?: string): string;
/**
 * Apply a week trigger label template to a formatted week-start date.
 * A "{date}" placeholder is substituted, so date-first locales can put the
 * date anywhere ("{date}所在周"); a template without one is treated as a
 * prefix ("Week of" → "Week of Jun 29", the pre-template behavior).
 */
export declare function formatWeekOfLabel(template: string, dateLabel: string): string;
/** "Jun 29, 2026" style label for a day anchor. `locale` omitted = the
 * browser locale. */
export declare function formatDayLabel(anchor: string, locale?: string): string;
/** "Monday, June 29, 2026" style label for a calendar day cell: the full
 * date with its weekday, since the grid's weekday headers are visual
 * only. `locale` omitted = the browser locale. */
export declare function formatDayCellLabel(anchor: string, locale?: string): string;
/** "June 2026" style label for a month anchor. `locale` omitted = the
 * browser locale. */
export declare function formatMonthLabel(anchor: string, locale?: string): string;
/** Inclusive number of days from `from` to `to` (both YYYY-MM-DD). */
export declare function daysInRange(from: string, to: string): number;
/** "Sep 10 – Oct 20, 2026" (or "Sep 10, 2026" for one day) in the locale's
 * own range format. `locale` omitted = the browser locale. */
export declare function formatDateRangeLabel(from: string, to: string, locale?: string): string;

import { type WeekStart } from "./date-range.js";
/** Longest text the parser looks at; a pasted wall of text is no match. */
export declare const DATE_PHRASE_MAX_LENGTH = 100;
export interface DatePhraseOptions {
    /** "Today" as YYYY-MM-DD, for deterministic results. Defaults to the
     * local current date. */
    today?: string | undefined;
    /** BCP 47 tag for month/weekday names and numeric day/month order.
     * Omitted = the browser locale. */
    locale?: string | undefined;
    /** First weekday for "this week", "last Friday" and the like. */
    weekStart?: WeekStart | undefined;
    /** Latest allowed date (YYYY-MM-DD). A later single date is no match; a
     * range is cut off at it, and is no match when it starts after it. */
    maxDate?: string | null | undefined;
}
export type DatePhraseResult = {
    kind: "date";
    date: string;
} | {
    kind: "range";
    from: string;
    to: string;
    /** Set for a window of days or weeks ending today ("last 30 days",
     * "past 2 weeks"), when maxDate did not cut it short: its length in
     * days, today included, so a picker can match a relative preset. */
    rollingDays?: number;
} | {
    kind: "none";
};
/**
 * Parse typed text into a single date, an inclusive range, or no match.
 * Dates are YYYY-MM-DD strings.
 *
 * Accepted, case-insensitive, with month and weekday abbreviations:
 * - single dates: today, yesterday, tomorrow; Friday, this/last/next
 *   Friday (in the current/previous/next week); Sep 10, 10 Sep,
 *   Sep 10 2026, Sep 10 '26, 10th September, Fri Sep 11 (the weekday must
 *   agree); 10-Sep-2026, 10-Sep-26; 2026-09-10; 10/9 and 10/9/26 in the
 *   locale's day/month order, also as 10. 9. 2026; a date as the browser
 *   writes it for the locale (4 de março de 2026); 3 days ago, in 2 weeks.
 * - ranges: X to/until/through/- Y, from X to Y, between X and Y,
 *   Sep 10-20; since X (through today); this/last/next week/month/year;
 *   last/past N days/weeks/months/years (ending today); next N days
 *   (starting today); September, Sep 2026; 2026.
 *
 * A missing year is the current year. In a range, it is the year written on
 * the other end, if any. If the end would then come before the start, the end
 * moves to a later year ("Dec 20 to Jan 5"), or the start to the year before
 * the written one ("Dec 20 to Jan 5 2026"), when that gives the shorter range.
 * After a relative day in an earlier year ("3 days ago" on January 2), the end
 * is the latest such date up to today, if that is not before the start. Ends
 * typed out of order are swapped. Years before 1900 or more than 100 past
 * today's are no match.
 */
export declare function parseDatePhrase(text: string, options?: DatePhraseOptions): DatePhraseResult;

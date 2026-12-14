/** Formats a millisecond duration as a compact string
 * (e.g. "450ms", "4.0s", "2m 30s", "1h 15m"). */
export declare function formatDuration(ms: number): string;
/** Formats a number with locale thousands separators (e.g. "1,234,567"). */
export declare function formatNumber(n: number): string;
/** Formats a count or token total in the app language. Below 1,000, use the
 * plain number ("516"). Larger values use a compact unit with exactly one
 * decimal ("7.9K", "18.0K", "1.0M") when the locale provides one.
 * Without a compact unit, keep the plain number: Chinese and Japanese
 * show "1,184", while 12,000 becomes "1.2万".
 * `locale` defaults to the browser's; pass the app language to follow it. */
export declare function formatCount(value: number, locale?: string): string;
/** Formats a token count as a compact English string
 * (e.g. "850", "1.2K", "3.5M", "4.2B", "1.5T"). */
export declare function formatTokenCount(n: number): string;
/** Formats a USD cost as a compact string
 * (e.g. "<$0.01", "$0.42", "$12.34", "$123"). */
export declare function formatCost(v: number): string;
/** One or two uppercase initials for a person or account name, for an avatar
 * without a picture. Uses the first letter or digit of the first two words;
 * an email address uses its local part, so "jane.doe@example.com" gives "JD".
 * A name with no letters or digits gives its first character, and an empty
 * name gives "?". */
export declare function formatInitials(name: string): string;

/** Formats an ISO timestamp as a human-friendly relative time. */
export declare function formatRelativeTime(isoString: string | null | undefined): string;
/** Formats an ISO timestamp as a readable date/time string. */
export declare function formatTimestamp(isoString: string | null | undefined): string;
/** Shortens a string to at most `maxLen` UTF-16 units, including the added "…".
 * Never splits a letter or emoji. */
export declare function truncate(s: string, maxLen: number): string;

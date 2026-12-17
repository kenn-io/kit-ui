/** Mark one unit of async rendering work as started. Returns a release
 * function; calling it more than once releases only once. */
export declare function beginCapturePending(): () => void;
/** Hold a capture-pending mark until `promise` settles. */
export declare function trackCapturePending<T>(promise: Promise<T>): Promise<T>;

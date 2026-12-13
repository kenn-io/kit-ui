interface Props {
    /** What failed, as a short phrase ("Can't load activity"). */
    title: string;
    /** Runs when the user presses Try again. */
    onretry: () => void;
    /** The failure's error code, such as an HTTP status. Reads "unknown" when
     * missing. */
    code?: string | number | undefined;
    /** The server never answered. The code reads "network" and a sentence says
     * the server could not be reached. */
    unreachable?: boolean;
    /** Server text for a bug report. Copied with the code, never shown. */
    message?: string | undefined;
    align?: "top" | "center";
    retryLabel?: string;
    copyLabel?: string;
    copiedLabel?: string;
    failedLabel?: string;
    codeLabel?: string;
    unreachableLabel?: string;
    /** The code shown when `unreachable` is set. */
    networkLabel?: string;
    /** The code shown when `code` is missing. */
    unknownLabel?: string;
}
declare const LoadError: import("svelte").Component<Props, {}, "">;
type LoadError = ReturnType<typeof LoadError>;
export default LoadError;

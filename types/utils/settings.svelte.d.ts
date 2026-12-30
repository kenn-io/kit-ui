import { type StorageArea } from "./storage";
/** How a setting is kept as text in storage. */
export interface SettingCodec<T> {
    /** The value the stored text holds, or `undefined` when the text is not a valid value. */
    parse: (text: string) => T | undefined;
    /** The text to store. Defaults to `String(value)`, so give it when `parse` rejects that text for an allowed value, such as `null` or an object. */
    format?: (value: T) => string;
}
/** The `format` of every `jsonCodec`, so that `Drafts` can tell its text is JSON. */
export declare const formatJson: (value: unknown) => string;
/**
 * Stores values as JSON and keeps only those `valid` accepts, so a schema
 * library's check (`(value): value is T => schema.safeParse(value).success`)
 * or a JSON Schema validator plugs in without kit-ui depending on either.
 */
export declare function jsonCodec<T>(valid: (value: unknown) => value is T): Required<SettingCodec<T>>;
/**
 * One saved setting. `value` is the stored value when it is valid, else
 * `fallback`. When storage is blocked or full, `set` still changes `value`
 * for the rest of the visit. It lives in local storage, shared by every tab,
 * unless `storage` is `"session"`, which keeps it for one tab. A change
 * another tab makes to a local setting updates `value` and then calls
 * `onExternalChange`.
 */
export declare class Setting<T> {
    #private;
    constructor(key: string, fallback: T, codec: SettingCodec<T>, options?: {
        storage?: StorageArea;
        onExternalChange?: () => void;
    });
    /**
     * Takes another tab's change: `key` is `null` when it cleared storage. It
     * rereads storage rather than trusting the event, which can arrive after
     * this tab saved something newer.
     */
    static sync<T>(setting: Setting<T>, key: string | null): void;
    get value(): T;
    /** Returns whether storage kept the value. */
    set(value: T): boolean;
    /** Returns to `fallback` and removes the stored value. */
    reset(): void;
}

import { type StorageArea } from "./storage";
/** How a setting is kept as text in storage. */
export interface SettingCodec<T> {
    /** The value the stored text holds, or `undefined` when the text is not a valid value. */
    parse: (text: string) => T | undefined;
    /** The text to store. Defaults to `String(value)`, so give it when `parse` rejects that text for an allowed value, such as `null` or an object. */
    format?: (value: T) => string;
}
/**
 * Stores values as JSON and keeps only those `valid` accepts, so a schema
 * library's check (`(value): value is T => schema.safeParse(value).success`)
 * or a JSON Schema validator plugs in without kit-ui depending on either.
 */
export declare function jsonCodec<T>(valid: (value: unknown) => value is T): SettingCodec<T>;
/**
 * One saved setting. `value` is the stored value when it is valid, else
 * `fallback`. When storage is blocked or full, `set` still changes `value`
 * for the rest of the visit. It lives in local storage, shared by every tab,
 * unless `storage` is `"session"`, which keeps it for one tab.
 */
export declare class Setting<T> {
    #private;
    constructor(key: string, fallback: T, codec: SettingCodec<T>, options?: {
        storage?: StorageArea;
    });
    get value(): T;
    /** Returns whether storage kept the value. */
    set(value: T): boolean;
    /** Returns to `fallback` and removes the stored value. */
    reset(): void;
}

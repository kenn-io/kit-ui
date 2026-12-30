import type { SettingCodec } from "./settings.svelte";
import { type StorageArea } from "./storage";
/** Builds one key from a list of ids. Different lists give different keys. */
export declare function draftKey(...parts: string[]): string;
/** Parses must return an independent value on each call. A value that `parse` returned must be the same after `format` and another `parse`, and `format` must write the same draft the same way each time. Merge combines a failed send with newer text, or a moved draft with the destination draft, in that order. */
export interface DraftCodec<T> extends SettingCodec<T> {
    format: (value: T) => string;
    isEmpty: (value: T) => boolean;
    merge: (failed: T, newer: T) => T;
    /** Whether two texts that differ hold the same draft, such as JSON with its
     * fields in another order. Without it, no two such texts do. `jsonCodec` has it. */
    sameText?: ((a: string, b: string) => boolean) | undefined;
}
/** Stores values as text; each get parses a fresh value. */
export declare class Drafts<T = string> {
    #private;
    constructor(name: string, ...rest: [string, T] extends [T, string] ? [options?: {
        storage?: StorageArea;
        codec?: DraftCodec<T>;
    }] : [options: {
        storage?: StorageArea;
        codec: DraftCodec<T>;
    }]);
    get(key: string): T | undefined;
    /** Whether storage did not take this draft, because it is full or blocked.
     * The draft then lasts only until the page is closed or reloaded. */
    inMemoryOnly(key: string): boolean;
    set(key: string, value: T): void;
    /** Removes the draft that `get` returns. Two others stay in storage: one that
     * the codec cannot read, and one that another tab stored while this tab held
     * its own in memory. `get` returns the second from then on. */
    discard(key: string): void;
    /** Returns false, and changes nothing, if both keys have pending sends, if
     * storage has no room for the draft under both keys at once, if storage has
     * a draft under either key that the codec cannot read, or if another tab
     * stored a draft under `to` while this one holds its own in memory. */
    move(from: string, to: string): boolean;
    sending(key: string): boolean;
    /** Resolves to false without calling `save` if there is nothing to send or a
     * send is pending. Pass the value on screen as `shown`, as you would pass it
     * to `set`, or undefined for none, to also refuse when another editor or tab
     * has changed the draft; `get` then returns the new value, for the person to
     * see before they send again. */
    send(key: string, save: (value: T) => unknown, ...onScreen: [shown?: T | undefined]): Promise<boolean>;
}

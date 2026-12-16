import type { SettingCodec } from "./settings.svelte";
import { type StorageArea } from "./storage";
export declare function draftKey(...parts: string[]): string;
/** Parses must return an independent value on each call. Merge combines a failed send with newer text, or a moved draft with the destination draft, in that order. */
export interface DraftCodec<T> extends SettingCodec<T> {
    format: (value: T) => string;
    isEmpty: (value: T) => boolean;
    merge: (failed: T, newer: T) => T;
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
    set(key: string, value: T): void;
    discard(key: string): void;
    /** Returns false if pending sends conflict or a required draft cannot be parsed. */
    move(from: string, to: string): boolean;
    sending(key: string): boolean;
    send(key: string, save: (value: T) => unknown): Promise<boolean>;
}

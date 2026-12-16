import type { SettingCodec } from "./settings.svelte";
import { SvelteMap } from "svelte/reactivity";
import { readStored, removeStored, writeStored, type StorageArea } from "./storage";

export function draftKey(...parts: string[]): string {
  return parts.map(encodeURIComponent).join(":");
}

/** Parses must return an independent value on each call. */
export interface DraftCodec<T> extends SettingCodec<T> {
  format: (value: T) => string;
  isEmpty: (value: T) => boolean;
  merge: (failed: T, newer: T) => T;
}

const textCodec: DraftCodec<string> = {
  parse: (text) => text,
  format: (text) => text,
  isEmpty: (text) => text === "",
  merge: (failed, newer) => `${failed}\n${newer}`,
};

/** Stores values as text; each get parses a fresh value. */
export class Drafts<T = string> {
  #prefix: string;
  #area: StorageArea;
  #codec: DraftCodec<T>;
  #memory = new Map<string, string | null>();
  #sending = new SvelteMap<string, { key: string }>();
  #tick = $state(0);

  constructor(
    name: string,
    ...rest: [string, T] extends [T, string]
      ? [options?: { storage?: StorageArea; codec?: DraftCodec<T> }]
      : [options: { storage?: StorageArea; codec: DraftCodec<T> }]
  ) {
    const { storage, codec } = (rest[0] ?? {}) as { storage?: StorageArea; codec?: DraftCodec<T> };
    this.#prefix = `kit-ui:draft:${encodeURIComponent(name)}:`;
    this.#area = storage ?? "local";
    this.#codec = codec ?? (textCodec as unknown as DraftCodec<T>);
    if (typeof window !== "undefined") {
      window.addEventListener("storage", () => this.#tick++);
    }
  }

  #key(key: string): string {
    return this.#prefix + encodeURIComponent(key);
  }

  #read(key: string): string | undefined {
    void this.#tick;
    const storageKey = this.#key(key);
    return (
      (this.#memory.has(storageKey)
        ? this.#memory.get(storageKey)
        : readStored(storageKey, this.#area)) ?? undefined
    );
  }

  get(key: string): T | undefined {
    const text = this.#read(key);
    return text === undefined ? undefined : this.#codec.parse(text);
  }

  #write(key: string, text: string | null): void {
    const storageKey = this.#key(key);
    const saved =
      text === null
        ? removeStored(storageKey, this.#area)
        : writeStored(storageKey, text, this.#area);
    if (saved) this.#memory.delete(storageKey);
    else this.#memory.set(storageKey, text);
    this.#tick++;
  }

  set(key: string, value: T): void {
    this.#write(key, this.#codec.isEmpty(value) ? null : this.#codec.format(value));
  }

  discard(key: string): void {
    this.#write(key, null);
  }

  move(from: string, to: string): boolean {
    if (from === to) return true;
    const pending = this.#sending.get(from);
    if (pending && this.#sending.has(to)) return false;
    const moved = this.get(from);
    const existing = this.get(to);
    if (moved !== undefined) {
      this.set(to, existing === undefined ? moved : this.#codec.merge(moved, existing));
    }
    this.discard(from);
    if (pending) {
      this.#sending.delete(from);
      pending.key = to;
      this.#sending.set(to, pending);
    }
    return true;
  }

  sending(key: string): boolean {
    return this.#sending.has(key);
  }

  async send(key: string, save: (value: T) => unknown): Promise<boolean> {
    const sent = this.#read(key);
    if (sent === undefined || this.#sending.has(key)) return false;
    const value = this.#codec.parse(sent);
    const kept = this.#codec.parse(sent);
    if (value === undefined || kept === undefined || this.#codec.isEmpty(value)) return false;
    const pending = { key };
    this.#sending.set(key, pending);
    this.discard(key);
    try {
      await save(value);
      return true;
    } catch (error) {
      const typed = this.get(pending.key);
      this.set(pending.key, typed === undefined ? kept : this.#codec.merge(kept, typed));
      throw error;
    } finally {
      this.#sending.delete(pending.key);
    }
  }
}

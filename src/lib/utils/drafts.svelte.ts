import type { SettingCodec } from "./settings.svelte";
import { SvelteMap } from "svelte/reactivity";
import { readStored, removeStored, writeStored, type StorageArea } from "./storage";

/** Builds one key from a list of ids. Different lists give different keys. */
export function draftKey(...parts: string[]): string {
  // Encoding gives "" here too, the key of an empty list. No encoded part is "%".
  if (parts.length === 1 && parts[0] === "") return "%";
  return parts.map(encodeURIComponent).join(":");
}

/** Parses must return an independent value on each call. Merge combines a failed send with newer text, or a moved draft with the destination draft, in that order. */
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
  /** Text that storage did not take, with what storage held at that time.
   * Different text there now came from another tab. */
  #memory = new Map<string, { text: string | null; stored: string | null }>();
  /** The text this store last returned or wrote for each key, which is what
   * its editor shows. */
  #shown = new Map<string, string | null>();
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
        ? this.#memory.get(storageKey)?.text
        : readStored(storageKey, this.#area)) ?? undefined
    );
  }

  get(key: string): T | undefined {
    const text = this.#read(key);
    this.#shown.set(key, text ?? null);
    return text === undefined ? undefined : this.#codec.parse(text);
  }

  /** Whether storage did not take this draft, because it is full or blocked.
   * The draft then lasts only until the page is closed or reloaded. */
  inMemoryOnly(key: string): boolean {
    void this.#tick;
    return typeof this.#memory.get(this.#key(key))?.text === "string";
  }

  #write(key: string, text: string | null): void {
    const storageKey = this.#key(key);
    this.#shown.set(key, text);
    const saved =
      text === null
        ? removeStored(storageKey, this.#area)
        : writeStored(storageKey, text, this.#area);
    if (saved) {
      this.#memory.delete(storageKey);
      this.#tick++;
    } else this.#hold(key, text);
  }

  /** Shows this text for the visit without touching what storage has. */
  #hold(key: string, text: string | null): void {
    const storageKey = this.#key(key);
    const held = this.#memory.get(storageKey);
    const stored = held ? held.stored : readStored(storageKey, this.#area);
    this.#memory.set(storageKey, { text, stored });
    this.#tick++;
  }

  /** Whether storage took a moved draft. Its old copy makes room if needed,
   * and comes back if that was not enough. */
  #storeMoved(from: string, to: string, text: string): boolean {
    const fromKey = this.#key(from);
    const toKey = this.#key(to);
    if (writeStored(toKey, text, this.#area)) return true;
    const stored = readStored(fromKey, this.#area);
    // With no stored copy to lose, the move can go on in memory.
    if (stored === null) return true;
    removeStored(fromKey, this.#area);
    if (writeStored(toKey, text, this.#area)) return true;
    writeStored(fromKey, stored, this.#area);
    return false;
  }

  /** Whether storage has a draft here that this codec cannot read, such as
   * one from a newer version of the app. Nothing but `set` replaces it. */
  #storedUnreadable(key: string): boolean {
    const stored = readStored(this.#key(key), this.#area);
    return stored !== null && this.#codec.parse(stored) === undefined;
  }

  /** Clear the text being sent, but leave text another tab stored while
   * this tab showed its own from memory: nobody has sent that text. */
  #clearSent(key: string): void {
    const storageKey = this.#key(key);
    const held = this.#memory.get(storageKey);
    const stored = held ? readStored(storageKey, this.#area) : null;
    if (held && stored !== null && (stored !== held.stored || this.#storedUnreadable(key))) {
      this.#memory.delete(storageKey);
      this.#tick++;
    } else {
      this.discard(key);
    }
  }

  set(key: string, value: T): void {
    this.#write(key, this.#codec.isEmpty(value) ? null : this.#codec.format(value));
  }

  discard(key: string): void {
    this.#write(key, null);
  }

  /** Returns false, and moves nothing, if both keys have pending sends, if
   * storage has no room for the moved draft, or if storage has a draft under
   * either key that the codec cannot read. */
  move(from: string, to: string): boolean {
    if (from === to) return true;
    const pending = this.#sending.get(from);
    if (pending && this.#sending.has(to)) return false;
    const rawFrom = this.#read(from);
    const moved = rawFrom === undefined ? undefined : this.#codec.parse(rawFrom);
    if (moved !== undefined) {
      const rawTo = this.#read(to);
      const existing = rawTo === undefined ? undefined : this.#codec.parse(rawTo);
      if (this.#storedUnreadable(from) || this.#storedUnreadable(to)) return false;
      const value = existing === undefined ? moved : this.#codec.merge(moved, existing);
      const text = this.#codec.isEmpty(value) ? null : this.#codec.format(value);
      if (text !== null && !this.#storeMoved(from, to, text)) return false;
      this.discard(from);
      this.#write(to, text);
    }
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

  /** Resolves to false without calling `save` if there is nothing to send,
   * a send is pending, or another editor or tab has changed the draft since
   * this store last returned it. In the last case `get` now returns the new
   * text, and `send` accepts it once `get` or `set` has been called. */
  async send(key: string, save: (value: T) => unknown): Promise<boolean> {
    const sent = this.#read(key);
    if (this.#sending.has(key)) return false;
    const shown = this.#shown.get(key);
    if (shown !== undefined && shown !== (sent ?? null)) {
      this.#tick++;
      return false;
    }
    if (sent === undefined) return false;
    const value = this.#codec.parse(sent);
    const kept = this.#codec.parse(sent);
    if (value === undefined || kept === undefined || this.#codec.isEmpty(value)) return false;
    const pending = { key };
    this.#sending.set(key, pending);
    this.#clearSent(key);
    try {
      await save(value);
      return true;
    } catch (error) {
      const targetKey = pending.key;
      const stored = this.#read(targetKey);
      const typed = stored === undefined ? undefined : this.#codec.parse(stored);
      // A draft that this codec cannot read is not this tab's to replace.
      if (stored !== undefined && typed === undefined) {
        this.#hold(targetKey, this.#codec.format(kept));
      } else {
        this.set(targetKey, typed === undefined ? kept : this.#codec.merge(kept, typed));
      }
      throw error;
    } finally {
      this.#sending.delete(pending.key);
    }
  }
}

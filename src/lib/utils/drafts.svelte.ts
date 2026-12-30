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

/** Compares plain values, whatever the order of their fields. */
function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (!isPlain(a) || !isPlain(b) || Array.isArray(a) !== Array.isArray(b)) return false;
  const names = Object.keys(a);
  return (
    names.length === Object.keys(b).length &&
    names.every((name) => Object.hasOwn(b, name) && sameValue(a[name], b[name]))
  );
}

function isPlain(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false;
  return Array.isArray(value) || Object.getPrototypeOf(value) === Object.prototype;
}

/** Stores values as text; each get parses a fresh value. */
export class Drafts<T = string> {
  #prefix: string;
  #area: StorageArea;
  #codec: DraftCodec<T>;
  /** Text that storage did not take, with what storage held at that time.
   * Different text there now came from another tab. */
  #memory = new Map<string, { text: string | null; stored: string | null }>();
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

  /** Whether storage has a draft here that this codec cannot read, such as
   * one from a newer version of the app. Nothing but `set` replaces it. */
  #storedUnreadable(key: string): boolean {
    const stored = readStored(this.#key(key), this.#area);
    return stored !== null && this.#codec.parse(stored) === undefined;
  }

  /** Clear the text being sent or moved, but leave text another tab stored
   * while this tab showed its own from memory: that text went nowhere. */
  #clearOwn(key: string): void {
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
    this.#write(key, this.#text(value));
  }

  /** The text to store for a value, or null for an empty one. */
  #text(value: T | undefined): string | null {
    return value === undefined || this.#codec.isEmpty(value) ? null : this.#codec.format(value);
  }

  discard(key: string): void {
    this.#write(key, null);
  }

  /** Returns false, and changes nothing, if both keys have pending sends, if
   * storage has no room for the draft under both keys at once, or if storage
   * has a draft under either key that the codec cannot read. */
  move(from: string, to: string): boolean {
    if (from === to) return true;
    if (this.#storedUnreadable(from) || this.#storedUnreadable(to)) return false;
    const pending = this.#sending.get(from);
    if (pending && this.#sending.has(to)) return false;
    const moved = this.get(from);
    if (moved !== undefined) {
      const existing = this.get(to);
      const value = existing === undefined ? moved : this.#codec.merge(moved, existing);
      const text = this.#text(value);
      // The old copy goes only once the new one is stored. A draft that was
      // never stored moves in memory.
      const stored = text === null || writeStored(this.#key(to), text, this.#area);
      if (!stored && readStored(this.#key(from), this.#area) !== null) return false;
      this.#write(to, text);
      this.#clearOwn(from);
    }
    if (pending) {
      this.#sending.delete(from);
      pending.key = to;
      this.#sending.set(to, pending);
    }
    return true;
  }

  /** Whether the value on screen is this draft. It is read back the way a
   * stored draft is, because a codec can tidy a value when it reads it. */
  #isShown(draft: T | undefined, shown: T): boolean {
    const text = this.#text(shown);
    const read = text === null ? undefined : this.#codec.parse(text);
    if (draft === undefined || read === undefined) return draft === read;
    return this.#codec.format(draft) === this.#codec.format(read) || sameValue(draft, read);
  }

  sending(key: string): boolean {
    return this.#sending.has(key);
  }

  /** Resolves to false without calling `save` if there is nothing to send or a
   * send is pending. Pass the value on screen as `shown`, as you would pass it
   * to `set`, to also refuse when another editor or tab has changed the draft;
   * `get` then returns the new value, for the person to see before they send
   * again. */
  async send(key: string, save: (value: T) => unknown, shown?: T): Promise<boolean> {
    const sent = this.#read(key);
    if (this.#sending.has(key)) return false;
    // `save` can change the value it gets, so a failed send restores another.
    const value = sent === undefined ? undefined : this.#codec.parse(sent);
    const kept = sent === undefined ? undefined : this.#codec.parse(sent);
    if (shown !== undefined && !this.#isShown(value, shown)) {
      this.#tick++;
      return false;
    }
    if (value === undefined || kept === undefined || this.#codec.isEmpty(value)) return false;
    const pending = { key };
    this.#sending.set(key, pending);
    this.#clearOwn(key);
    try {
      await save(value);
      return true;
    } catch (error) {
      const targetKey = pending.key;
      const typed = this.get(targetKey);
      const restored = typed === undefined ? kept : this.#codec.merge(kept, typed);
      // A stored draft that this codec cannot read is not this tab's to replace.
      if (this.#storedUnreadable(targetKey)) this.#hold(targetKey, this.#codec.format(restored));
      else this.set(targetKey, restored);
      throw error;
    } finally {
      this.#sending.delete(pending.key);
    }
  }
}

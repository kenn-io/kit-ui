import type { SettingCodec } from "./settings.svelte";
import { SvelteMap } from "svelte/reactivity";
import { readStored, removeStored, writeStored, type StorageArea } from "./storage";

/** Builds one key from a list of ids. Different lists give different keys. */
export function draftKey(...parts: string[]): string {
  // Encoding gives "" here too, the key of an empty list. No encoded part is "%".
  if (parts.length === 1 && parts[0] === "") return "%";
  return parts.map(encodeURIComponent).join(":");
}

/** Parses must return an independent value on each call. A value that `parse` returned must be the same after `format` and another `parse`, and `format` must write the same draft the same way each time. Merge combines a failed send with newer text, or a moved draft with the destination draft, in that order. */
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

/** Whether two JSON objects or lists have the same data, whatever the order of
 * their fields. */
function sameJson(a: string, b: string): boolean {
  try {
    const first: unknown = JSON.parse(a);
    return isObject(first) && sameFields(first, JSON.parse(b));
  } catch {
    return false;
  }
}

/** Whether no field that can be read differs, such as in a date, which has none. */
function sameFields(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!isObject(a) || !isObject(b) || Array.isArray(a) !== Array.isArray(b)) return false;
  const names = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...names].every((name) => sameFields(a[name], b[name]));
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Stores values as text; each get parses a fresh value. */
export class Drafts<T = string> {
  #prefix: string;
  #area: StorageArea;
  #codec: DraftCodec<T>;
  /** Text that storage did not take, with what storage held at that time.
   * Different text there now came from another tab. */
  #memory = new Map<string, { text: string | null; stored: string | null }>();
  /** The text that a refused send told readers about, until they read another. */
  #refused = new Map<string, string | undefined>();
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
      window.addEventListener("storage", () => {
        this.#refused.clear();
        this.#tick++;
      });
    }
  }

  #key(key: string): string {
    return this.#prefix + encodeURIComponent(key);
  }

  #read(key: string): string | undefined {
    void this.#tick;
    const storageKey = this.#key(key);
    const text =
      (this.#memory.has(storageKey)
        ? this.#memory.get(storageKey)?.text
        : readStored(storageKey, this.#area)) ?? undefined;
    if (this.#refused.get(key) !== text) this.#refused.delete(key);
    return text;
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
    if (!this.#save(key, text)) this.#hold(key, text);
  }

  /** Returns false, and changes nothing, if storage does not take it. */
  #save(key: string, text: string | null): boolean {
    const storageKey = this.#key(key);
    const saved =
      text === null
        ? removeStored(storageKey, this.#area)
        : writeStored(storageKey, text, this.#area);
    if (saved) this.#release(key);
    return saved;
  }

  /** Goes back to showing what storage has. */
  #release(key: string): void {
    this.#memory.delete(this.#key(key));
    this.#changed(key);
  }

  #changed(key: string): void {
    this.#refused.delete(key);
    this.#tick++;
  }

  /** Shows this text for the visit without touching what storage has. */
  #hold(key: string, text: string | null): void {
    const storageKey = this.#key(key);
    const held = this.#memory.get(storageKey);
    const stored = held ? held.stored : readStored(storageKey, this.#area);
    this.#memory.set(storageKey, { text, stored });
    this.#changed(key);
  }

  /** Whether storage has a draft here that this codec cannot read, such as
   * one from a newer version of the app. Only `set` replaces or removes it. */
  #storedUnreadable(key: string): boolean {
    const stored = readStored(this.#key(key), this.#area);
    return stored !== null && this.#codec.parse(stored) === undefined;
  }

  /** Whether another tab stored a draft here while this tab shows its own
   * from memory. */
  #storedElsewhere(key: string): boolean {
    const held = this.#memory.get(this.#key(key));
    const stored = held ? readStored(this.#key(key), this.#area) : null;
    return stored !== null && stored !== held?.stored;
  }

  set(key: string, value: T): void {
    this.#write(key, this.#text(value));
  }

  /** The text to store for a value, or null for an empty one. */
  #text(value: T | undefined): string | null {
    return value === undefined || this.#codec.isEmpty(value) ? null : this.#codec.format(value);
  }

  /** Removes the draft that `get` returns. Two others stay in storage: one that
   * the codec cannot read, and one that another tab stored while this tab held
   * its own in memory. `get` returns the second from then on. */
  discard(key: string): void {
    if (this.#storedUnreadable(key) || this.#storedElsewhere(key)) this.#release(key);
    else this.#write(key, null);
  }

  /** Returns false, and changes nothing, if both keys have pending sends, if
   * storage has no room for the draft under both keys at once, if storage has
   * a draft under either key that the codec cannot read, or if another tab
   * stored a draft under `to` while this one holds its own in memory. */
  move(from: string, to: string): boolean {
    if (from === to) return true;
    if (this.#storedUnreadable(from) || this.#storedUnreadable(to)) return false;
    if (this.#storedElsewhere(to)) return false;
    const pending = this.#sending.get(from);
    if (pending && this.#sending.has(to)) return false;
    const moved = this.get(from);
    if (moved !== undefined) {
      const existing = this.get(to);
      const text =
        existing === undefined
          ? (this.#read(from) ?? null)
          : this.#text(this.#codec.merge(moved, existing));
      // The old copy goes only once the new one is stored. A draft that was
      // never stored moves in memory.
      if (!this.#save(to, text)) {
        if (readStored(this.#key(from), this.#area) !== null) return false;
        this.#hold(to, text);
      }
      this.discard(from);
    }
    if (pending) {
      this.#sending.delete(from);
      pending.key = to;
      this.#sending.set(to, pending);
    }
    return true;
  }

  /** Whether the value on screen is this draft: the value that was set, or the
   * one that `get` returned. A codec can tidy a value when it reads it, so
   * those two can differ. For structured drafts the codec tells, because only it
   * knows what is in them. When their fields are in another order, neither the
   * JSON nor the values may differ: text in a draft can look like JSON too. */
  #isShown(sent: string | undefined, draft: T | undefined, shown: T | undefined): boolean {
    const text = this.#text(shown);
    if (draft === undefined || text === null) return draft === undefined && text === null;
    if (text === sent || draft === shown) return true;
    if (typeof draft !== "object") return false;
    const read = this.#codec.format(draft);
    return text === read || (sameJson(text, read) && sameFields(draft, shown));
  }

  sending(key: string): boolean {
    return this.#sending.has(key);
  }

  /** Resolves to false without calling `save` if there is nothing to send or a
   * send is pending. Pass the value on screen as `shown`, as you would pass it
   * to `set`, or undefined for none, to also refuse when another editor or tab
   * has changed the draft; `get` then returns the new value, for the person to
   * see before they send again. */
  async send(
    key: string,
    save: (value: T) => unknown,
    ...onScreen: [shown?: T | undefined]
  ): Promise<boolean> {
    const sent = this.#read(key);
    if (this.#sending.has(key)) return false;
    // `save` can change the value it gets, so a failed send restores another.
    const value = sent === undefined ? undefined : this.#codec.parse(sent);
    const kept = sent === undefined ? undefined : this.#codec.parse(sent);
    if (onScreen.length > 0 && !this.#isShown(sent, value, onScreen[0])) {
      // Readers have to read this text, but only once. An effect that sends reads
      // it too, and would otherwise run again after each refusal, without end.
      if (!this.#refused.has(key) || this.#refused.get(key) !== sent) {
        this.#refused.set(key, sent);
        this.#tick++;
      }
      return false;
    }
    if (value === undefined || kept === undefined || this.#codec.isEmpty(value)) return false;
    const pending = { key };
    this.#sending.set(key, pending);
    this.discard(key);
    try {
      await save(value);
      return true;
    } catch (error) {
      const targetKey = pending.key;
      const typed = this.get(targetKey);
      // Alone, the text goes back as it was stored. A codec that tidies what it
      // reads would otherwise change it a little with every failed send.
      const restored = typed === undefined ? sent! : this.#text(this.#codec.merge(kept, typed));
      // Text from another tab, or from a newer app, is not this tab's to replace.
      if (this.#storedUnreadable(targetKey) || this.#storedElsewhere(targetKey)) {
        this.#hold(targetKey, restored);
      } else this.#write(targetKey, restored);
      throw error;
    } finally {
      this.#sending.delete(pending.key);
    }
  }
}

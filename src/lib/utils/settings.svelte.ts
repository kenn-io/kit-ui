import { readStored, removeStored, writeStored, type StorageArea } from "./storage";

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
export function jsonCodec<T>(
  valid: (value: unknown) => value is T,
): Required<SettingCodec<T>> & { sameText: (a: string, b: string) => boolean } {
  return {
    parse(text) {
      try {
        const value: unknown = JSON.parse(text);
        return valid(value) ? value : undefined;
      } catch {
        return undefined;
      }
    },
    format: (value) => JSON.stringify(value),
    // For `Drafts`: the order of the fields does not matter.
    sameText(a, b) {
      try {
        return sameData(JSON.parse(a), JSON.parse(b));
      } catch {
        // The app kept this function but writes something else than JSON.
        return false;
      }
    },
  };
}

function sameData(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!isObject(a) || !isObject(b) || Array.isArray(a) !== Array.isArray(b)) return false;
  const names = Object.keys(a);
  return (
    names.length === Object.keys(b).length &&
    names.every((name) => Object.hasOwn(b, name) && sameData(a[name], b[name]))
  );
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

// One listener serves every local-storage setting. It holds them weakly, so
// a replaced setting is collected instead of listening forever.
const listening = new Set<WeakRef<Setting<unknown>>>();
let listener: ((event: Event) => void) | null = null;

function listen(setting: Setting<unknown>): void {
  // A server has no storage events, so it tracks nothing.
  if (typeof globalThis.addEventListener !== "function") return;
  for (const ref of listening) if (!ref.deref()) listening.delete(ref);
  listening.add(new WeakRef(setting));
  if (listener) return;
  listener = (event) => {
    const { key, storageArea } = event as StorageEvent;
    // A tab's own session storage never changes under another tab.
    if (storageArea !== globalThis.localStorage) return;
    for (const ref of listening) {
      const live = ref.deref();
      if (live) Setting.sync(live, key);
      else listening.delete(ref);
    }
  };
  globalThis.addEventListener("storage", listener);
}

/**
 * One saved setting. `value` is the stored value when it is valid, else
 * `fallback`. When storage is blocked or full, `set` still changes `value`
 * for the rest of the visit. It lives in local storage, shared by every tab,
 * unless `storage` is `"session"`, which keeps it for one tab. A change
 * another tab makes to a local setting updates `value` and then calls
 * `onExternalChange`.
 */
export class Setting<T> {
  #key: string;
  #fallback: T;
  #codec: SettingCodec<T>;
  #area: StorageArea;
  #onExternalChange: (() => void) | undefined;
  /** Set while a failed write left storage holding `#unsaved.text`, so only a different stored text counts as another tab's change. */
  #unsaved: { text: string | null } | null = null;
  #value = $state.raw() as T;

  constructor(
    key: string,
    fallback: T,
    codec: SettingCodec<T>,
    options: { storage?: StorageArea; onExternalChange?: () => void } = {},
  ) {
    this.#key = key;
    this.#fallback = fallback;
    this.#codec = codec;
    this.#area = options.storage ?? "local";
    this.#onExternalChange = options.onExternalChange;
    this.#value = this.#parse(readStored(this.#key, this.#area));
    if (this.#area === "local") listen(this as Setting<unknown>);
  }

  #parse(text: string | null): T {
    const value = text === null ? undefined : this.#codec.parse(text);
    return value === undefined ? this.#fallback : value;
  }

  /**
   * Takes another tab's change: `key` is `null` when it cleared storage. It
   * rereads storage rather than trusting the event, which can arrive after
   * this tab saved something newer.
   */
  static sync<T>(setting: Setting<T>, key: string | null): void {
    if (key !== null && key !== setting.#key) return;
    const text = readStored(setting.#key, setting.#area);
    if (setting.#unsaved) {
      if (setting.#unsaved.text === text) return;
      setting.#unsaved = null;
    }
    setting.#value = setting.#parse(text);
    setting.#onExternalChange?.();
  }

  get value(): T {
    return this.#value;
  }

  /** Returns whether storage kept the value. */
  set(value: T): boolean {
    this.#value = value;
    const kept = writeStored(this.#key, this.#codec.format?.(value) ?? String(value), this.#area);
    this.#unsaved = kept ? null : { text: readStored(this.#key, this.#area) };
    return kept;
  }

  /** Returns to `fallback` and removes the stored value. */
  reset(): void {
    this.#value = this.#fallback;
    const kept = removeStored(this.#key, this.#area);
    this.#unsaved = kept ? null : { text: readStored(this.#key, this.#area) };
  }
}

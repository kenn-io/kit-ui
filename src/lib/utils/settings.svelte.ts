import { readStored, removeStored, writeStored } from "./storage";

/** How a setting is kept as text in local storage. */
export interface SettingCodec<T> {
  /** The value the stored text holds, or `undefined` when the text is not a valid value. */
  parse: (text: string) => T | undefined;
  /** The text to store. Defaults to `String(value)`. */
  format?: (value: T) => string;
}

/**
 * Stores values as JSON and keeps only those `valid` accepts, so a schema
 * library's check (`(value): value is T => schema.safeParse(value).success`)
 * or a JSON Schema validator plugs in without kit-ui depending on either.
 */
export function jsonCodec<T>(valid: (value: unknown) => value is T): SettingCodec<T> {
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
  };
}

/**
 * One saved setting. `value` is the stored value when it is valid, else
 * `fallback`, and it follows a change another tab saves. When storage is
 * blocked or full, `set` still changes `value` for the rest of the visit.
 */
export class Setting<T> {
  #key: string;
  #fallback: T;
  #codec: SettingCodec<T>;
  #value = $state.raw() as T;

  constructor(key: string, fallback: T, codec: SettingCodec<T>) {
    this.#key = key;
    this.#fallback = fallback;
    this.#codec = codec;
    this.#value = this.#read();
    if (typeof window !== "undefined") {
      // Another tab's change arrives as an event. The listener holds the
      // setting weakly, so a discarded setting does not stay alive.
      const ref = new WeakRef(this);
      const onStorage = (event: StorageEvent) => {
        const setting = ref.deref();
        if (!setting) window.removeEventListener("storage", onStorage);
        else if (event.key === null || event.key === setting.#key) setting.#value = setting.#read();
      };
      window.addEventListener("storage", onStorage);
    }
  }

  #read(): T {
    const text = readStored(this.#key);
    const value = text === null ? undefined : this.#codec.parse(text);
    return value === undefined ? this.#fallback : value;
  }

  get value(): T {
    return this.#value;
  }

  set(value: T): void {
    this.#value = value;
    writeStored(this.#key, this.#codec.format?.(value) ?? String(value));
  }

  /** Returns to `fallback` and removes the stored value. */
  reset(): void {
    this.#value = this.#fallback;
    removeStored(this.#key);
  }
}

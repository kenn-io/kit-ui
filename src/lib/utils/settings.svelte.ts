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
 * `fallback`. When storage is blocked or full, `set` still changes `value`
 * for the rest of the visit.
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
  }

  #read(): T {
    const text = readStored(this.#key);
    const value = text === null ? undefined : this.#codec.parse(text);
    return value === undefined ? this.#fallback : value;
  }

  get value(): T {
    return this.#value;
  }

  /** Returns whether storage kept the value. */
  set(value: T): boolean {
    this.#value = value;
    return writeStored(this.#key, this.#codec.format?.(value) ?? String(value));
  }

  /** Returns to `fallback` and removes the stored value. */
  reset(): void {
    this.#value = this.#fallback;
    removeStored(this.#key);
  }
}

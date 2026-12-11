import { SvelteSet } from "svelte/reactivity";
import { readStored, removeStored, writeStored } from "./storage";

export function draftKey(...parts: string[]): string {
  return parts.map(encodeURIComponent).join(":");
}

export class Drafts {
  #prefix: string;
  #memory = new Map<string, string | null>();
  #sending = new SvelteSet<string>();
  #tick = $state(0);

  constructor(name: string) {
    this.#prefix = `kit-ui:draft:${encodeURIComponent(name)}:`;
    if (typeof window !== "undefined") {
      window.addEventListener("storage", (event) => {
        if (event.key === null) {
          this.#memory.clear();
        } else if (event.key.startsWith(this.#prefix)) {
          this.#memory.delete(event.key);
        } else {
          return;
        }
        this.#tick++;
      });
    }
  }

  #key(key: string): string {
    return this.#prefix + encodeURIComponent(key);
  }

  get(key: string): string | undefined {
    void this.#tick;
    const storageKey = this.#key(key);
    return (
      (this.#memory.has(storageKey) ? this.#memory.get(storageKey) : readStored(storageKey)) ??
      undefined
    );
  }

  set(key: string, text: string): void {
    const storageKey = this.#key(key);
    const saved = text === "" ? removeStored(storageKey) : writeStored(storageKey, text);
    if (saved) this.#memory.delete(storageKey);
    else this.#memory.set(storageKey, text || null);
    this.#tick++;
  }

  discard(key: string): void {
    this.set(key, "");
  }

  sending(key: string): boolean {
    return this.#sending.has(key);
  }

  async send(key: string, save: (text: string) => unknown): Promise<boolean> {
    const text = this.get(key);
    if (!text || this.#sending.has(key)) return false;
    this.#sending.add(key);
    this.discard(key);
    try {
      await save(text);
      return true;
    } catch (error) {
      const typed = this.get(key);
      this.set(key, typed ? `${text}\n${typed}` : text);
      throw error;
    } finally {
      this.#sending.delete(key);
    }
  }
}

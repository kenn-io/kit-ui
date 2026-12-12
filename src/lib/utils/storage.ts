export type StorageArea = "local" | "session";

export function readStored(key: string, area: StorageArea = "local"): string | null {
  try {
    return (
      (area === "session" ? globalThis.sessionStorage : globalThis.localStorage)?.getItem(key) ??
      null
    );
  } catch {
    return null;
  }
}

export function writeStored(key: string, value: string, area: StorageArea = "local"): boolean {
  try {
    const storage = area === "session" ? globalThis.sessionStorage : globalThis.localStorage;
    if (!storage) return false;
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function removeStored(key: string, area: StorageArea = "local"): boolean {
  try {
    const storage = area === "session" ? globalThis.sessionStorage : globalThis.localStorage;
    if (!storage) return false;
    storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

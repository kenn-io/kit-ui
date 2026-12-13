export type StorageArea = "local" | "session";
export declare function readStored(key: string, area?: StorageArea): string | null;
export declare function writeStored(key: string, value: string, area?: StorageArea): boolean;
export declare function removeStored(key: string, area?: StorageArea): boolean;

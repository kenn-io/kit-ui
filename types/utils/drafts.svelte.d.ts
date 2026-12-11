export declare function draftKey(...parts: string[]): string;
export declare class Drafts {
    #private;
    constructor(name: string);
    get(key: string): string | undefined;
    set(key: string, text: string): void;
    discard(key: string): void;
    sending(key: string): boolean;
    send(key: string, save: (text: string) => unknown): Promise<boolean>;
}

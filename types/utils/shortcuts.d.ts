/**
 * Keyboard shortcut system: combo parsing/matching as pure functions
 * (unit-tested in tests/unit/shortcuts.test.ts), a scope-stacked manager, and
 * an app-level singleton wired up by `initShortcuts()`.
 *
 * Combo syntax: `"mod+k"`, `"shift+/"`, `"g"`, `"escape"`, `"mod+shift+p"`.
 * `mod` is ⌘ on Apple platforms and Ctrl elsewhere. Matching is strict:
 * modifiers the combo doesn't name must not be pressed. Letters and digits
 * match by physical key (`event.code`) when the layout types something
 * other than a Latin letter or digit there, so `mod+k` works on a Russian
 * layout and `alt+n` works with macOS Option.
 */
export interface ParsedShortcut {
    /** Lowercased KeyboardEvent.key value ("k", "escape", "arrowdown", " "). */
    key: string;
    /** Platform primary modifier (⌘/Ctrl). */
    mod: boolean;
    shift: boolean;
    alt: boolean;
    /** Explicit ctrl (distinct from mod, e.g. "ctrl+k" on a Mac). */
    ctrl: boolean;
    /** Explicit meta. */
    meta: boolean;
}
export declare function isMacPlatform(): boolean;
/** Parse a combo string. Throws on malformed combos (missing key,
 * unknown modifier) so typos fail at registration instead of silently
 * never firing — write the literal `+` key as `"plus"`. */
export declare function parseShortcut(combo: string): ParsedShortcut;
/** The subset of KeyboardEvent this module reads — makes matching testable
 * without constructing real events. */
export interface ShortcutKeyEvent {
    key: string;
    /** Physical key ("KeyK", "Digit1"). Optional so hand-built events can
     * omit it; without it, letters and digits match by character only. */
    code?: string;
    metaKey: boolean;
    ctrlKey: boolean;
    altKey: boolean;
    shiftKey: boolean;
}
export declare function shortcutMatches(parsed: ParsedShortcut, event: ShortcutKeyEvent, isMac: boolean): boolean;
/** Display keys for KbdBadge: `formatShortcutKeys("mod+k")` → `["⌘", "K"]`
 * on a Mac, `["Ctrl", "K"]` elsewhere. */
export declare function formatShortcutKeys(combo: string, isMac?: boolean): string[];
export interface ShortcutOptions {
    /** The shortcut fires only while this scope is topmost. Omit for the
     * root scope — pushing any scope (a modal, a palette) suspends it. */
    scope?: string;
    /** Fire even when the focused control has its own use for the key: any
     * key in a text field or select, Enter and Space on a button or
     * checkbox, Enter on a link, and the arrows too on a radio or slider.
     * Combos with mod/ctrl/alt/meta always fire; Shift alone is not enough. */
    allowInInput?: boolean;
    /** Human-readable action, e.g. for a shortcut-help dialog. `| undefined`
     * so exactOptionalPropertyTypes consumers can forward a possibly-undefined
     * value (same contract as RegisteredShortcut below). */
    description?: string | undefined;
    /** Fire again on auto-repeat while the key is held, for stepping
     * shortcuts such as j/k or arrow navigation. Off by default: a held key
     * fires once, and its repeats are claimed (default prevented) without
     * running the handler. */
    repeat?: boolean;
    /** Optional predicate checked before claiming a keydown. When it returns
     * `false`, the shortcut does not fire or call `preventDefault()`. */
    enabled?: (() => boolean) | undefined;
}
export interface RegisteredShortcut {
    combo: string;
    scope: string;
    description?: string | undefined;
}
export declare const ROOT_SCOPE = "root";
export interface ShortcutManager {
    /** Register a combo; returns the unregister function. */
    register(combo: string, handler: (event: KeyboardEvent) => void, options?: ShortcutOptions): () => void;
    /** Push a scope (modal opened, palette opened); returns the pop
     * function. While pushed, only shortcuts registered with this scope
     * fire — everything below the top of the stack is suspended. While
     * `active` returns false, the scope keeps its place but suspends nothing. */
    pushScope(scope: string, active?: () => boolean): () => void;
    activeScope(): string;
    /** Feed a keydown; returns true when a shortcut claimed it. Ignores
     * events whose default is already prevented (a component handled the
     * key first), events typed into an input method composition, and
     * auto-repeats for shortcuts without `repeat`, which it claims without
     * running the handler. */
    handleKeydown(event: KeyboardEvent): boolean;
    /** Registered shortcuts (for help dialogs). */
    list(): RegisteredShortcut[];
}
export declare function createShortcutManager(isMac?: boolean): ShortcutManager;
/** App-level singleton most apps should use. */
export declare const appShortcuts: ShortcutManager;
/** Wire the singleton to `window` keydown. Call once at app startup (like
 * `initTheme`); returns the detach function. SSR-safe no-op. Idempotent:
 * while already wired, repeat calls return a no-op detach instead of
 * stacking listeners (only the wiring call's detach unwires). */
export declare function initShortcuts(): () => void;

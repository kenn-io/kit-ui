/**
 * Whether a keydown belongs to an input method composing text, such as
 * Enter confirming a Japanese candidate, Escape cancelling it, or an arrow
 * moving between candidates. A handler that acts on those keys should leave
 * such an event alone. Safari ends a composition with a keydown whose
 * `isComposing` is false, so key code 229 counts too.
 */
export declare function isComposingKey(event: KeyboardEvent): boolean;
/**
 * Whether a keydown types a character, rather than being part of a shortcut.
 * AltGr types letters on many layouts, such as ł on a Polish one, and Windows
 * may report it as Ctrl and Alt held together.
 */
export declare function isTypingKey(event: KeyboardEvent): boolean;

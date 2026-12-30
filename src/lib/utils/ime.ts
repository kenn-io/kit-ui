/**
 * Whether a keydown belongs to an input method composing text, such as
 * Enter confirming a Japanese candidate, Escape cancelling it, or an arrow
 * moving between candidates. A handler that acts on those keys should leave
 * such an event alone. Safari ends a composition with a keydown whose
 * `isComposing` is false, so key code 229 counts too.
 */
export function isComposingKey(event: KeyboardEvent): boolean {
  // keyCode is deprecated, but it is the only signal Safari gives.
  return event.isComposing || event.keyCode === 229;
}

/**
 * Whether a keydown types a character, rather than being part of a shortcut.
 * AltGr types letters on many layouts, such as ł on a Polish one, and Windows
 * may report it as Ctrl and Alt held together.
 */
export function isTypingKey(event: KeyboardEvent): boolean {
  if (event.key.length !== 1 || event.metaKey) return false;
  return event.getModifierState("AltGraph") || (!event.ctrlKey && !event.altKey);
}

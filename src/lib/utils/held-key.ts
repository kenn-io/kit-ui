// A held key repeats, and each repeat of Enter clicks the button that has focus.
function stopRepeats(event: KeyboardEvent): void {
  if (event.repeat && (event.key === "Enter" || event.key === " ")) {
    event.preventDefault();
    event.stopImmediatePropagation();
  } else {
    document.removeEventListener("keydown", stopRepeats, true);
  }
}

/**
 * Ends the current key press, so that a held Enter or Space does nothing more
 * until it is pressed again. Call it when a picker opens or takes a choice.
 *
 * Both move focus, and the repeats would act on whatever has it next: the first
 * entry of the list that opened, the button that opened it, or the field that
 * the app went on to. Repeats that no picker acted on, such as line breaks in a
 * text area, are left alone.
 */
export function endKeyPress(): void {
  document.addEventListener("keydown", stopRepeats, true);
}

/**
 * Makes a held Enter count as one press in everything inside `node`. An
 * attachment: `{@attach ignoreHeldEnter}`.
 *
 * A held key repeats after about half a second, and each repeat clicks the
 * focused button. In a control that moves focus when it opens, such as a menu,
 * the press that opened it would go on to choose its first entry. A held Enter
 * in a text area the app puts there still adds lines.
 */
export function ignoreHeldEnter(node: HTMLElement): () => void {
  const onKeydown = (event: KeyboardEvent) => {
    if (event.key !== "Enter" || !event.repeat) return;
    const target = event.target;
    if (target instanceof HTMLTextAreaElement) return;
    if (target instanceof HTMLElement && target.isContentEditable) return;
    event.preventDefault();
    event.stopPropagation();
  };
  node.addEventListener("keydown", onKeydown, true);
  return () => node.removeEventListener("keydown", onKeydown, true);
}

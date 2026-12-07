export function hasTextSelection(element: HTMLElement): boolean {
  const selection = window.getSelection();
  return !!(
    selection &&
    !selection.isCollapsed &&
    selection.anchorNode &&
    element.contains(selection.anchorNode)
  );
}

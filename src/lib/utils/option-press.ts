import { isMacPlatform } from "./shortcuts.js";

/** Whether this event on a popup list's row chooses the row. For `mousedown`:
 * only the main button does, so a right click, or Ctrl+click on a Mac, can
 * open the browser menu. For `click`: only one with no mouse press before it,
 * which assistive tools may send and browsers give a `detail` of 0; any other
 * click follows a press that chose the row already. */
export function choosesOption(event: MouseEvent): boolean {
  if (event.type === "click") return event.detail === 0;
  return event.button === 0 && !(event.ctrlKey && isMacPlatform());
}

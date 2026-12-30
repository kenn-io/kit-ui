import { getContext, setContext } from "svelte";
import { ROOT_SCOPE } from "./shortcuts.js";

const contextKey = Symbol("kit-dialog-shortcuts");

/** The shortcut scope that is active inside the dialog around the calling
 * component when nothing is open over that dialog: the root scope outside
 * every dialog that pauses shortcuts. Call it while the component starts. */
export function surroundingShortcutScope(): () => string {
  return getContext<(() => string) | undefined>(contextKey) ?? (() => ROOT_SCOPE);
}

/** Tells the content of a dialog which scope the dialog pushes, if any. */
export function provideShortcutScope(own: () => string | undefined): void {
  const outer = surroundingShortcutScope();
  setContext(contextKey, () => own() ?? outer());
}

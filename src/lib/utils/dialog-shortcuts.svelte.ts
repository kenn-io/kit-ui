import { getContext, setContext } from "svelte";
import { appShortcuts, ROOT_SCOPE } from "./shortcuts.js";

const contextKey = Symbol("kit-dialog-shortcuts");

/** The shortcut scope that is active inside the dialog around the calling
 * component when nothing is open over that dialog: the root scope outside
 * every dialog that pauses shortcuts. Call it while the component starts. */
export function surroundingShortcutScope(): () => string {
  return getContext<(() => string) | undefined>(contextKey) ?? (() => ROOT_SCOPE);
}

/** Suspends the app's shortcuts while the calling dialog is mounted and `wanted`
 * returns true. Call it while the dialog starts. */
export function pauseAppShortcuts(scope: string, wanted: () => boolean): void {
  // A copy, because a dialog that fades out may no longer be able to read its
  // props: the data that they come from can be gone.
  let paused = true;
  $effect.pre(() => {
    paused = wanted();
  });
  // Once, before the content starts, so that a scope which the content or a
  // component around the dialog pushes when it mounts lands on top and stays
  // there.
  $effect.pre(() => appShortcuts.pushScope(scope, () => paused));
  const outer = surroundingShortcutScope();
  setContext(contextKey, () => (paused ? scope : outer()));
}

import { untrack } from "svelte";

/** Start work each time the page becomes visible and stop it when hidden.
 * Return a function that stops the work and removes the listener. */
export function whileVisible(start: () => () => void): () => void {
  let stop: (() => void) | undefined;
  let disposed = false;
  const update = () => {
    if (!disposed && !document.hidden) stop ??= untrack(start);
    // Starting work can synchronously dispose its owner.
    if (disposed || document.hidden) {
      const cleanup = stop;
      stop = undefined;
      cleanup?.();
    }
  };
  update();
  document.addEventListener("visibilitychange", update);
  return () => {
    document.removeEventListener("visibilitychange", update);
    disposed = true;
    update();
  };
}

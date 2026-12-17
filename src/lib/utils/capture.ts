// Count async rendering work (syntax highlighting, Mermaid, diff workers) so
// screenshot tooling can wait until the page stops changing. The count is
// mirrored to `<html data-kit-capture-pending>`, which `settleForCapture` in
// `@kenn-io/kit-ui/playwright` polls.

let pending = 0;

function mirror(): void {
  if (typeof document === "undefined") return;
  document.documentElement.dataset["kitCapturePending"] = String(pending);
}

/** Mark one unit of async rendering work as started. Returns a release
 * function; calling it more than once releases only once. */
export function beginCapturePending(): () => void {
  pending += 1;
  mirror();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    pending -= 1;
    mirror();
  };
}

/** Hold a capture-pending mark until `promise` settles. */
export function trackCapturePending<T>(promise: Promise<T>): Promise<T> {
  const release = beginCapturePending();
  return promise.finally(release);
}

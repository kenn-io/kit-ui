export const DEFAULT_REFRESH_INTERVAL_MS = 5 * 60 * 1000;

export type RefreshReason = "manual" | "auto";

export interface RefreshScheduler {
  /** Arm the interval without an immediate refresh. */
  scheduleNext: () => void;
  /** Refresh immediately for the given reason and reset the interval. */
  refreshNow: (reason: RefreshReason) => void;
  /** Refresh now if the interval ended while the timer stood still, as it does
   * while the computer sleeps. Call it when the page is shown again. */
  refreshIfDue: () => void;
  stop: () => void;
}

/**
 * Timer that invokes `refresh` on a fixed cadence. The owner decides when to
 * arm it (`scheduleNext`) so the first auto-refresh doesn't race the page's
 * initial load; a manual `refreshNow` fires immediately and resets the timer.
 */
export function createRefreshScheduler(
  refresh: (reason: RefreshReason) => void,
  intervalMs: number = DEFAULT_REFRESH_INTERVAL_MS,
): RefreshScheduler {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let dueAt = 0;

  function scheduleNext(): void {
    stop();
    dueAt = Date.now() + intervalMs;
    timer = setTimeout(() => {
      refresh("auto");
      scheduleNext();
    }, intervalMs);
  }

  function refreshNow(reason: RefreshReason): void {
    refresh(reason);
    scheduleNext();
  }

  function refreshIfDue(): void {
    if (timer !== undefined && Date.now() >= dueAt) refreshNow("auto");
  }

  function stop(): void {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  }

  return { scheduleNext, refreshNow, refreshIfDue, stop };
}

/** "Updated Xm ago" label for a refresh control. `now` is passed in so the
 * caller can drive re-evaluation from its own clock tick. */
export function formatRefreshAge(lastUpdatedAt: number | null, now: number): string {
  if (lastUpdatedAt === null) return "—";
  const diffMin = Math.floor((now - lastUpdatedAt) / 60_000);
  if (diffMin < 1) return "Updated just now";
  if (diffMin < 60) return `Updated ${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `Updated ${diffHours}h ago`;
  return `Updated ${Math.floor(diffHours / 24)}d ago`;
}

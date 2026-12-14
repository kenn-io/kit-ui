/**
 * Worker-pool lifecycle helpers for `@pierre/diffs`.
 *
 * Extracted from Forge's `components/diff/pierre-worker-pool.ts` and decoupled
 * from Effect so any Svelte app (Forge or standalone embeds) can
 * either share kit-ui's lazy singleton pool or create/dispose its own.
 */

import { setCustomExtension } from "@pierre/diffs";
import { WorkerPoolManager } from "@pierre/diffs/worker";

export const diffTokenizeMaxLineLength = 180;

export interface PierreDiffWorkerPoolOptions {
  /** Number of worker threads in the pool (default `4`). */
  poolSize?: number | undefined;
  /** Maximum AST entries cached across the pool (default `200`). */
  totalASTLRUCacheSize?: number | undefined;
  /** Maximum line length tokenized by Shiki in workers (default `180`). */
  tokenizeMaxLineLength?: number | undefined;
  /** Dual-theme names passed to `@pierre/diffs` (default `pierre-dark` / `pierre-light`). */
  theme?: { dark: string; light: string } | undefined;
  /** Intra-line diff granularity (default `"word"`). */
  lineDiffType?: "word-alt" | "word" | "char" | "none" | undefined;
  /** Custom worker constructor. Defaults to kit-ui's bundled relative worker entry. */
  workerFactory?: (() => Worker) | undefined;
  /** Disable worker highlighting when `navigator.webdriver === true` (default `true`). */
  disableInAutomation?: boolean | undefined;
}

let defaultExtensionsRegistered = false;
let sharedWorkerPool: WorkerPoolManager | undefined;

/** Register kit-ui's default custom file-extension overrides with `@pierre/diffs`
 * (idempotent). Pierre maps `.m` to Wolfram by default; setting `objective-c`
 * matches Linguist and keeps worker pools aligned with `fileLanguage()`. */
export function ensurePierreDefaultExtensions(): void {
  if (defaultExtensionsRegistered) return;
  defaultExtensionsRegistered = true;
  setCustomExtension("m", "objective-c");
}

/** Under browser automation (`navigator.webdriver === true`), diffs default to
 * plain text to avoid loading ~1 MB of Shiki worker + WASM per page. Tests can
 * opt back in by setting `globalThis.__kitUiForceSyntaxHighlight = true` from
 * an init script or passing `force: true`. */
export function syntaxHighlightingDisabledForAutomation(force = false): boolean {
  if (force) return false;
  if (typeof navigator === "undefined" || navigator.webdriver !== true) return false;
  const flag: unknown = (globalThis as { __kitUiForceSyntaxHighlight?: unknown })
    .__kitUiForceSyntaxHighlight;
  return flag !== true;
}

/** Create a new `@pierre/diffs` worker pool, or `undefined` when Web Workers
 * are unavailable or syntax highlighting is disabled under automation. */
export function createPierreDiffWorkerPool(
  options: PierreDiffWorkerPoolOptions = {},
): WorkerPoolManager | undefined {
  ensurePierreDefaultExtensions();
  if (typeof Worker === "undefined") return undefined;
  const disableInAutomation = options.disableInAutomation ?? true;
  if (disableInAutomation && syntaxHighlightingDisabledForAutomation()) return undefined;
  const workerFactory =
    options.workerFactory ??
    (() =>
      new Worker(new URL("./pierre-diff-worker-entry.js", import.meta.url), {
        type: "module",
      }));
  return new WorkerPoolManager(
    {
      workerFactory,
      poolSize: options.poolSize ?? 4,
      totalASTLRUCacheSize: options.totalASTLRUCacheSize ?? 200,
    },
    {
      theme: options.theme ?? { dark: "pierre-dark", light: "pierre-light" },
      lineDiffType: options.lineDiffType ?? "word",
      tokenizeMaxLineLength: options.tokenizeMaxLineLength ?? diffTokenizeMaxLineLength,
    },
  );
}

/** Return kit-ui's lazily initialized shared worker pool. Useful for apps that
 * don't manage a custom pool lifecycle (call `disposeSharedPierreDiffWorkerPool`
 * during teardown/tests if needed). */
export function getSharedPierreDiffWorkerPool(
  options?: PierreDiffWorkerPoolOptions,
): WorkerPoolManager | undefined {
  sharedWorkerPool ??= createPierreDiffWorkerPool(options);
  return sharedWorkerPool;
}

/** Terminate and clear the shared worker pool created by `getSharedPierreDiffWorkerPool`. */
export function disposeSharedPierreDiffWorkerPool(): void {
  sharedWorkerPool?.terminate();
  sharedWorkerPool = undefined;
}

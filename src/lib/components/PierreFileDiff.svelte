<script module lang="ts">
  import type {
    DiffContextLoadPriority,
    DiffContextScheduler,
    DiffContextSchedulerHandle,
    DiffFileContextText,
    LoadDiffFileContext,
    PierreDiffIndicators,
    PierreFileDiffHandle,
  } from "./pierre-file-diff.js";

  export type {
    DiffContextLoadPriority,
    DiffContextScheduler,
    DiffContextSchedulerHandle,
    DiffFileContextText,
    LoadDiffFileContext,
    PierreDiffIndicators,
    PierreFileDiffHandle,
  };
</script>

<script lang="ts">
  import { DEFAULT_TOKENIZE_MAX_LENGTH, FileDiff, VirtualizedFileDiff } from "@pierre/diffs";
  import type {
    DiffLineAnnotation,
    ExpansionDirections,
    FileContents,
    FileDiffMetadata,
    FileDiffOptions,
    GetLineIndexUtility,
    ResizeManager,
    SelectedLineRange,
    ThemeTypes,
    Virtualizer,
  } from "@pierre/diffs";
  import type { WorkerPoolManager } from "@pierre/diffs/worker";
  import { onMount, tick, untrack, type Snippet } from "svelte";
  import Button from "./Button.svelte";
  import Spinner from "./Spinner.svelte";
  import { beginCapturePending } from "../utils/capture.js";
  import type { DiffFileInput, DiffViewMode } from "../utils/diff.js";
  import { applyStyleDeclarations } from "../utils/inline-style.js";
  import {
    appThemeType,
    debugPierreDiff,
    diffFileWithPatch,
    effectiveDiffHunks,
    hasCollapsedContext,
    parsePierreFileDiff,
    parsePierreFileDiffWithContents,
    pierreDiffDebugEnabled,
    pierreFileContents,
    sparseContextMayDistortSyntax,
    validateFileContextForPatch,
  } from "../utils/pierre-diff.js";
  import {
    renderedCodeColumns,
    renderedCodeSide as renderedPierreCodeSide,
    type RenderedCodeSide,
  } from "../utils/pierre-dom.js";
  import {
    diffTokenizeMaxLineLength,
    getSharedPierreDiffWorkerPool,
  } from "../utils/pierre-worker-pool.js";

  interface Props {
    file: DiffFileInput | null | undefined;
    /** Whether this diff is active/visible; inactive non-virtualized diffs defer rendering. */
    active?: boolean | undefined;
    /** Generation key scoping cached file context and forwarded to `contextScheduler` (e.g. PR/commit identity). */
    contextPrefetchIdentity?: string | undefined;
    viewMode?: DiffViewMode | undefined;
    wordWrap?: boolean | undefined;
    tabWidth?: number | undefined;
    /** Diff gutter indicator style (`"bars"`, `"classic"`, or `"none"`). */
    diffIndicators?: PierreDiffIndicators | undefined;
    /** Explicit Pierre theme override; defaults to following kit-ui's `html.dark` class. */
    themeType?: ThemeTypes | undefined;
    /** Optional extra CSS injected inside `@pierre/diffs`'s shadow root after kit-ui defaults
     * (e.g. e-reader or app-specific Pierre token overrides). */
    unsafeCSS?: string | undefined;
    /** Worker pool for async Shiki highlighting. `undefined` uses kit-ui's shared pool;
     * `null` disables worker highlighting; pass an instance to manage lifecycle externally. */
    workerPool?: WorkerPoolManager | null | undefined;
    /** Defer initial rendering until an externally managed worker pool is ready (default `true`). */
    workerPoolReady?: boolean | undefined;
    /** Force plain-text rendering without Shiki tokenization. Defaults to kit-ui's
     * automation check (`syntaxHighlightingDisabledForAutomation()`). */
    disableSyntaxHighlighting?: boolean | undefined;
    /** Async loader for full before/after file contents (enables demand hunk expansion
     * and syntax-state gap prefetching). */
    loadFileContext?: LoadDiffFileContext | undefined;
    /** Optional external scheduler for prioritizing/throttling context prefetches across
     * many mounted diffs. Defaults to immediate foreground / idle-deferred background. */
    contextScheduler?: DiffContextScheduler | undefined;
    lineAnnotations?: DiffLineAnnotation<unknown>[] | undefined;
    transientLineAnnotation?: DiffLineAnnotation<unknown> | null | undefined;
    /** The active selection. Without it, the diff keeps the reader's own
     * selection; `null` shows none. */
    selectedRange?: SelectedLineRange | null | undefined;
    selectedRanges?: SelectedLineRange[] | undefined;
    enableLineSelection?: boolean | undefined;
    onLineSelected?: ((selection: SelectedLineRange | null) => void) | undefined;
    onGutterUtilityClick?: ((selection: SelectedLineRange) => void) | undefined;
    renderAnnotation?:
      | ((annotation: DiffLineAnnotation<unknown>) => HTMLElement | undefined)
      | undefined;
    virtualizer?: Virtualizer | undefined;
    /** Scroll-viewport ancestor selector used for virtualized visibility checks. */
    scrollViewportSelector?: string | undefined;
    loadingLabel?: string | undefined;
    emptyLabel?: string | undefined;
    contextErrorPrefix?: string | undefined;
    retryLabel?: string | undefined;
    gutterUtilityLabel?: string | undefined;
    lineSelectLabel?: ((side: "old" | "new", lineNumber: number) => string) | undefined;
    /** Accessible label of the buttons that show unmodified lines: `up` adds
     * lines after the change above, `down` adds lines before the change
     * below, and `both` does both. */
    expandLabel?: ((direction: "up" | "down" | "both") => string) | undefined;
    /** Says on a bar of unmodified lines how many annotations those lines have. */
    hiddenAnnotationsLabel?: ((count: number) => string) | undefined;
    /** Shown on a bar of unmodified lines while the file loads to open it. */
    loadingLinesLabel?: string | undefined;
    /** Extension snippets around the diff surface. */
    header?: Snippet | undefined;
    footer?: Snippet | undefined;
    empty?: Snippet | undefined;
    class?: string | undefined;
  }

  type PierreSide = NonNullable<Parameters<GetLineIndexUtility>[1]>;
  type RenderedLinePair = {
    content: HTMLElement;
    gutter: HTMLElement;
    side: PierreSide | undefined;
  };
  type TransientInsertedAnnotationRow = {
    content: HTMLElement;
    gutter: HTMLElement;
  };
  type TransientAnnotationRow = {
    content?: HTMLElement;
    gutter?: HTMLElement;
    insertedRows?: TransientInsertedAnnotationRow[];
    key: string;
    wrapper: HTMLElement;
  };
  type PendingContextExpansion = {
    direction: ExpansionDirections;
    expansionLineCount: number | undefined;
    fileKey: string;
    hunkIndex: number;
    /** Set by `scrollToLine`, which a newer jump calls off. */
    forJump?: boolean;
  };

  interface FrameScheduler {
    schedule(): boolean;
    cancel(): void;
  }

  function createAnimationFrameScheduler(run: () => void): FrameScheduler {
    let frameId: number | null = null;
    return {
      schedule(): boolean {
        if (frameId !== null || typeof requestAnimationFrame !== "function") return false;
        frameId = requestAnimationFrame(() => {
          frameId = null;
          run();
        });
        return true;
      },
      cancel(): void {
        if (frameId === null) return;
        if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(frameId);
        frameId = null;
      },
    };
  }

  function createMicrotaskScheduler(run: () => void): FrameScheduler {
    let scheduled = false;
    let cancelled = false;
    return {
      schedule(): boolean {
        if (scheduled) return false;
        scheduled = true;
        cancelled = false;
        queueMicrotask(() => {
          scheduled = false;
          if (!cancelled) run();
        });
        return true;
      },
      cancel(): void {
        cancelled = true;
      },
    };
  }

  function createDefaultContextScheduler(): DiffContextScheduler {
    return {
      schedule(request) {
        let priority: DiffContextLoadPriority = request.priority;
        let started = false;
        let idleId: number | null = null;
        let timeoutId: ReturnType<typeof setTimeout> | null = null;
        const controller = new AbortController();

        const clearDelay = (): void => {
          if (idleId !== null && typeof globalThis.cancelIdleCallback === "function") {
            globalThis.cancelIdleCallback(idleId);
            idleId = null;
          }
          if (timeoutId !== null) {
            clearTimeout(timeoutId);
            timeoutId = null;
          }
        };

        const launch = (): void => {
          if (started || controller.signal.aborted) return;
          started = true;
          clearDelay();
          void request.run(controller.signal, () => priority);
        };

        if (priority === "foreground") {
          launch();
        } else if (typeof globalThis.requestIdleCallback === "function") {
          idleId = globalThis.requestIdleCallback(launch, { timeout: 500 });
        } else {
          timeoutId = setTimeout(launch, 50);
        }

        return {
          setPriority(next: DiffContextLoadPriority): void {
            priority = next;
            if (next === "foreground" && !started) launch();
          },
          cancel(): void {
            clearDelay();
            controller.abort();
          },
        };
      },
    };
  }

  const defaultContextScheduler = createDefaultContextScheduler();

  const emptyFile: DiffFileInput = {
    path: "",
    old_path: "",
    status: "modified",
    patch: "",
    hunks: [],
  };

  const {
    file = null,
    active = true,
    contextPrefetchIdentity = "",
    viewMode = "unified",
    wordWrap = false,
    tabWidth = 4,
    diffIndicators = "bars",
    themeType: explicitThemeType = undefined,
    unsafeCSS = "",
    workerPool: workerPoolProp = undefined,
    workerPoolReady = true,
    disableSyntaxHighlighting = undefined,
    loadFileContext = undefined,
    contextScheduler = undefined,
    lineAnnotations = [],
    transientLineAnnotation = null,
    selectedRange = undefined,
    selectedRanges = [],
    enableLineSelection = false,
    onLineSelected = undefined,
    onGutterUtilityClick = undefined,
    renderAnnotation = undefined,
    virtualizer = undefined,
    scrollViewportSelector = ".kit-scrollbox__viewport",
    loadingLabel = "Loading diff",
    emptyLabel = "No textual changes",
    contextErrorPrefix = "Could not load more context:",
    retryLabel = "Retry",
    gutterUtilityLabel = "Add comment to selected lines",
    lineSelectLabel = (side: "old" | "new", lineNumber: number) =>
      `Select ${side} line ${lineNumber}`,
    expandLabel = (direction: "up" | "down" | "both") =>
      ({
        up: "Show more lines after the change above",
        down: "Show more lines before the change below",
        both: "Show unmodified lines",
      })[direction],
    hiddenAnnotationsLabel = (count: number) => (count === 1 ? "1 comment" : `${count} comments`),
    loadingLinesLabel = "Loading lines",
    header = undefined,
    footer = undefined,
    empty = undefined,
    class: className = "",
  }: Props = $props();

  let host = $state<HTMLElement>();
  let pierreDiff: FileDiff<unknown> | VirtualizedFileDiff<unknown> | undefined;
  let pierreDiffVirtualizer: Virtualizer | undefined;
  let demandContextHandlerRoot: ShadowRoot | undefined;
  let adoptedShadowStyleRoot: ShadowRoot | undefined;
  let adoptedShadowStyleSheet: CSSStyleSheet | undefined;
  let adoptedShadowCssText = "";
  let annotationFocusTarget: HTMLElement | undefined;
  let fullContext = $state<{ oldFile: FileContents; newFile: FileContents } | undefined>();
  let fullContextFileKey = "";
  let fullContextLoadPriority: DiffContextLoadPriority = "foreground";
  let fullContextFileDiff: FileDiffMetadata | undefined;
  let fullContextRendered = false;
  let contextRequestVersion = 0;
  let contextPrefetchHandle: DiffContextSchedulerHandle | undefined;
  let contextPrefetchTaskKey = "";
  let manualContextController: AbortController | undefined;
  let contextReadyVersion = $state(0);
  let contextError = $state<string | null>(null);
  let syntaxContextPrefetchFailedFileKey = $state("");
  let syntaxContextLoadFailedFileKey = $state("");
  let observedThemeType = $state<ThemeTypes>(appThemeType());
  let rendered = $state(false);
  let renderedFileKey = "";
  let renderAttemptKey = "";
  let renderRetryTick = $state(0);
  let renderRetryCount = 0;
  let renderedLineRows = new Map<number, RenderedLinePair[]>();
  let selectedRangeElements = new Set<HTMLElement>();
  // What the reader selected, kept while the app passes no `selectedRange`. It
  // belongs to one version of one file, whose lines it names, and to one view:
  // the unified view has no old side to an unchanged line.
  let readerSelection = $state.raw<{ key: string; range: SelectedLineRange | null }>();
  // The selection that Pierre last reported or was given.
  let pierreRange: SelectedLineRange | null = null;
  let pierreRangeKey = "";
  let lineAnnotationWrappers = new Map<string, HTMLElement>();
  let transientAnnotationRow: TransientAnnotationRow | undefined;
  let pendingContextExpansion: PendingContextExpansion | undefined;
  // The gap that waits for the file. Plain, so that drawing does not depend on it.
  let loadingGap: number | undefined;
  // Where `scrollToLine` goes once the folded line is drawn. Pierre can show
  // the folded diff for a while after the file arrives, until its colors are
  // ready.
  let pendingJump: { line: number; side: RenderedCodeSide; behavior: ScrollBehavior } | undefined;
  let loadingLines = $state(false);
  // The expand button or line number that a keyboard user is on. Every drawing
  // replaces these elements, so focus is put back on the new one.
  let keyboardPlace: KeyboardPlace | undefined;
  let restoringPlace = false;
  // The expansion whose context load failed, replayed by Retry.
  let failedContextExpansion: PendingContextExpansion | undefined;
  let syntaxHighlightWorkerActive = false;
  let syntaxHighlightWorkerPool: WorkerPoolManager | undefined;
  let mounted = $state(false);
  let unsubscribeWorkerStats: (() => void) | undefined;
  const maxImmediateRenderRetries = 5;

  const renderRetryScheduler = createAnimationFrameScheduler(() => {
    renderRetryTick += 1;
  });
  const reviewRangeScheduler = createAnimationFrameScheduler(() => {
    applyTransientLineAnnotation();
    sizeTransientAnnotationRows();
    applySelectedRanges();
  });
  const annotationFocusScheduler = createMicrotaskScheduler(() => {
    restoreAnnotationFocusAfterMicrotask();
  });
  const workerDrainScheduler = createMicrotaskScheduler(() => {
    finalizeRenderedDomIfPending();
  });

  const renderFile = $derived(file ? diffFileWithPatch(file) : diffFileWithPatch(emptyFile));
  const fileKey = $derived(
    `${contextPrefetchIdentity}\0${renderFile.path}\0${renderFile.old_path}\0${renderFile.patch}`,
  );
  const fileHunks = $derived(effectiveDiffHunks(renderFile));
  const resolvedThemeType = $derived<ThemeTypes>(explicitThemeType ?? observedThemeType);
  const matchesAppTheme = $derived(
    explicitThemeType === undefined || explicitThemeType === observedThemeType,
  );
  const activeWorkerPool = $derived<WorkerPoolManager | undefined>(
    !mounted || !workerPoolReady || disableSyntaxHighlighting === true
      ? undefined
      : workerPoolProp === null
        ? undefined
        : (workerPoolProp ?? getSharedPierreDiffWorkerPool()),
  );
  const pierreFile = $derived.by<FileDiffMetadata | undefined>(() => {
    return parsePierreFileDiff(renderFile, {
      // Pierre marks patch-only diffs as partial and hides expansion controls.
      // Give it sparse line arrays so the controls render; the first click is
      // intercepted, full contents are fetched, and the same expansion replays.
      enableDemandContextExpansion: Boolean(loadFileContext) && hasCollapsedContext(renderFile),
      disableSyntaxHighlighting,
    });
  });
  const hasRenderablePierreDiff = $derived(
    Boolean(
      pierreFile &&
      (pierreFile.hunks.length > 0 ||
        pierreFile.additionLines.length > 0 ||
        pierreFile.deletionLines.length > 0),
    ),
  );
  const readerSelectionKey = $derived(`${viewMode}\0${fileKey}`);
  const activeRange = $derived(
    selectedRange === undefined
      ? readerSelection?.key === readerSelectionKey
        ? readerSelection.range
        : null
      : selectedRange,
  );
  const emptyTextualDiff = $derived(!renderFile.patch.trim() || !hasRenderablePierreDiff);
  const needsFullContextForSyntax = $derived(
    Boolean(loadFileContext) &&
      hasCollapsedContext(renderFile) &&
      sparseContextMayDistortSyntax(renderFile),
  );

  const pierreOptions = $derived.by<FileDiffOptions<unknown, undefined>>(() => ({
    diffStyle: viewMode,
    diffIndicators,
    disableFileHeader: true,
    enableLineSelection,
    enableGutterUtility: enableLineSelection,
    hunkSeparators: "line-info",
    lineDiffType: "word",
    lineHoverHighlight: enableLineSelection ? "number" : "disabled",
    ...(onGutterUtilityClick && { onGutterUtilityClick }),
    onLineSelected: (range) => {
      pierreRange = range;
      keepReaderSelection(range);
      onLineSelected?.(range);
    },
    ...(renderAnnotation && { renderAnnotation }),
    overflow: wordWrap ? "wrap" : "scroll",
    theme: { dark: "pierre-dark", light: "pierre-light" },
    themeType: resolvedThemeType,
    expansionLineCount: 40,
    // Pierre draws a single hidden line instead of a separator. Until full
    // contents load, that line is a blank sparse placeholder, so keep it hidden.
    ...(!fullContext && { collapsedContextThreshold: 0 }),
    tokenizeMaxLineLength: diffTokenizeMaxLineLength,
    onPostRender: (_node, _instance, phase) => {
      if (phase !== "unmount") finalizeRenderedDom();
    },
    unsafeCSS: `
      :host {
        display: block;
        direction: ltr;
        text-align: left;
        font-family: var(--font-mono);
        --diffs-font-family: var(--font-mono);
        --diffs-tab-size: ${tabWidth};
        ${
          matchesAppTheme
            ? `
        --diffs-light: var(--text-primary);
        --diffs-light-bg: var(--bg-surface, #fff);
        --diffs-dark-bg: var(--bg-surface, #16161e);
        --diffs-bg-addition-override: light-dark(
          color-mix(in srgb, var(--accent-green) 12%, transparent),
          color-mix(in srgb, var(--accent-green) 38%, #000)
        );
        --diffs-bg-deletion-override: light-dark(
          color-mix(in srgb, var(--accent-red) 14%, transparent),
          color-mix(in srgb, var(--accent-red) 54%, #000)
        );
        --diffs-addition-color-override: var(--accent-green);
        --diffs-deletion-color-override: var(--accent-red);
        --diffs-fg-number-addition-override: var(--accent-green);
        --diffs-bg-addition-number-override: var(--accent-green);
        --diffs-fg-number-deletion-override: var(--accent-red);
        --diffs-bg-deletion-number-override: var(--accent-red);
        --diffs-bg-addition-emphasis-override: light-dark(
          color-mix(in srgb, var(--accent-green) 22%, transparent),
          color-mix(
            in srgb,
            transparent 76%,
            color-mix(in srgb, var(--accent-green) 42%, #000)
          )
        );
        --diffs-bg-deletion-emphasis-override: light-dark(
          color-mix(in srgb, var(--accent-red) 24%, transparent),
          color-mix(
            in srgb,
            transparent 76%,
            color-mix(in srgb, var(--accent-red) 58%, #000)
          )
        );`
            : ""
        }
      }
      pre {
        margin: 0;
        border-radius: 0;
      }
      code,
      [data-placeholder] {
        contain: none;
      }
      ${
        matchesAppTheme
          ? `
      [data-separator='line-info'] {
        color: var(--diff-text-muted, var(--text-muted));
      }`
          : ""
      }
      [data-expand-button] {
        cursor: pointer;
      }
      [data-kit-gap-note] {
        flex: none;
        margin-right: 2ch;
        color: ${matchesAppTheme ? "var(--text-primary)" : "inherit"};
      }
      /* A swipe over the line numbers scrolls; a tap still selects a line. */
      [data-interactive-line-numbers] [data-column-number] {
        touch-action: pan-y pinch-zoom;
      }
      [data-expand-button]:focus-visible,
      [data-column-number]:focus-visible,
      [data-kit-diff-line-number]:focus-visible {
        outline: 2px solid var(--accent-blue);
        outline-offset: -2px;
      }
      ${unsafeCSS}
    `,
  }));

  export function getHunkCount(): number {
    return fileHunks.length;
  }

  export function scrollToLine(
    lineNumber: number,
    side: RenderedCodeSide = "additions",
    behavior: ScrollBehavior = "smooth",
  ): boolean {
    dropPendingJump();
    const gap = gapAt(lineNumber, side);
    const drawn = !gap || showsWholeFile();
    if (drawn && scrollToDrawnLine(lineNumber, side, behavior)) return true;
    if (!gap || !pierreDiff) {
      return (
        scrollToLineIndex(lineNumber, side, behavior) ||
        scrollToVirtualizedLine(lineNumber, side, behavior)
      );
    }
    if (!loadFileContext) return false;
    if (fullContext && fullContextFileKey === fileKey) {
      const file = side === "deletions" ? fullContext.oldFile : fullContext.newFile;
      if (lineNumber > file.contents.replace(/\n$/, "").split("\n").length) return false;
      if (showsWholeFile() && pierreDiff.isLineRenderable(gap.newLine)) {
        return (
          scrollToLineIndex(lineNumber, side, behavior) ||
          scrollToVirtualizedLine(lineNumber, side, behavior)
        );
      }
    }
    pendingJump = { line: lineNumber, side, behavior };
    // Open the fold from the nearer end, up to a few lines past the target.
    const fromAbove = gap.fromAbove <= gap.fromBelow;
    openGap({
      direction: fromAbove ? "up" : "down",
      expansionLineCount: (fromAbove ? gap.fromAbove : gap.fromBelow) + 40,
      fileKey,
      hunkIndex: gap.hunkIndex,
      forJump: true,
    });
    return true;
  }

  function dropPendingJump(): void {
    pendingJump = undefined;
    if (failedContextExpansion?.forJump) failedContextExpansion = undefined;
    if (!pendingContextExpansion?.forJump) return;
    pendingContextExpansion = undefined;
    // The diff can need the file for its colors too, and then waits for it.
    if (!needsFullContextForSyntax) {
      manualContextController?.abort();
      manualContextController = undefined;
    }
    markLoadingGap(undefined);
  }

  function jumpOnceDrawn(): void {
    const jump = pendingJump;
    if (!jump) return;
    // The diff can still be hidden for loading until Svelte updates the page.
    void tick().then(() => {
      if (pendingJump !== jump || !rendered || !showsWholeFile()) return;
      if (
        scrollToDrawnLine(jump.line, jump.side, jump.behavior) ||
        scrollToVirtualizedLine(jump.line, jump.side, jump.behavior)
      ) {
        pendingJump = undefined;
      }
    });
  }

  /** Whether Pierre has drawn the loaded file. Until its colors are ready, it
   * goes on showing the patch, with blank lines in the gaps. */
  function showsWholeFile(): boolean {
    const drawn = pierreDiff?.["getRenderedDiff"]();
    if (!drawn || !fullContextFileDiff) return false;
    // Pierre goes on with its own copy of a diff that has the same key.
    const { cacheKey } = fullContextFileDiff;
    return drawn === fullContextFileDiff || (cacheKey !== undefined && drawn.cacheKey === cacheKey);
  }

  interface Gap {
    /** The change after the gap; one past the last for the lines after it. */
    hunkIndex: number;
    /** The line's number in the new file. */
    newLine: number;
    /** How many lines to show from either end of the gap to reach the line. */
    fromAbove: number;
    fromBelow: number;
  }

  /** The unmodified lines between two changes that hold a line. */
  function gapAt(line: number, side: RenderedCodeSide): Gap | undefined {
    if (line < 1 || isWholeFile()) return undefined;
    // Where the gap before the current change starts, on either side.
    let oldGap = 1;
    let newGap = 1;
    for (const [hunkIndex, hunk] of fileHunks.entries()) {
      // A side without lines names the line before the change.
      const oldFirst = hunk.old_start + (hunk.old_count === 0 ? 1 : 0);
      const newFirst = hunk.new_start + (hunk.new_count === 0 ? 1 : 0);
      const [start, first, count] =
        side === "deletions"
          ? [oldGap, oldFirst, hunk.old_count]
          : [newGap, newFirst, hunk.new_count];
      if (line < first) {
        const fromAbove = line - start + 1;
        return { hunkIndex, newLine: newGap + line - start, fromAbove, fromBelow: first - line };
      }
      if (line < first + count) return undefined;
      oldGap = oldFirst + hunk.old_count;
      newGap = newFirst + hunk.new_count;
    }
    if (fileHunks.length === 0) return undefined;
    const fromAbove = line - (side === "deletions" ? oldGap : newGap) + 1;
    const newLine = newGap + fromAbove - 1;
    return { hunkIndex: fileHunks.length, newLine, fromAbove, fromBelow: Infinity };
  }

  /** An added or deleted file has no unmodified lines. If the app leaves its
   * status out, its only change has an empty side. */
  function isWholeFile(): boolean {
    const status = file?.status;
    if (status === "added" || status === "deleted") return true;
    if (status === "modified" || status === "renamed" || status === "copied") return false;
    const [hunk, ...others] = fileHunks;
    if (!hunk || others.length > 0) return false;
    return (
      (hunk.old_start === 0 && hunk.old_count === 0) ||
      (hunk.new_start === 0 && hunk.new_count === 0)
    );
  }

  function scrollToDrawnLine(
    lineNumber: number,
    side: RenderedCodeSide,
    behavior: ScrollBehavior,
  ): boolean {
    const attr = side === "deletions" ? "data-diff-old-line" : "data-diff-new-line";
    const line = host?.shadowRoot?.querySelector<HTMLElement>(
      `[data-line][${attr}="${lineNumber}"]`,
    );
    line?.scrollIntoView({ block: "center", behavior });
    return line != null;
  }

  /** Finds a line by Pierre's index of it, for a row without line numbers. */
  function scrollToLineIndex(
    lineNumber: number,
    side: RenderedCodeSide,
    behavior: ScrollBehavior,
  ): boolean {
    const pre = renderedDiffPre(host?.shadowRoot);
    if (!pre || !pierreDiff) return false;
    const split = pre.getAttribute("data-diff-type") === "split";
    const indexes = getPierreLineIndex(pierreDiff)(lineNumber, side);
    if (!indexes) return false;
    const targetIndex = split ? indexes[1] : indexes[0];
    if (!Number.isFinite(targetIndex)) return false;
    const pair = renderedLinePair(pre, targetIndex, split, side);
    if (!pair) return false;
    pair.content.scrollIntoView({ block: "center", behavior });
    return true;
  }

  function scrollToVirtualizedLine(
    lineNumber: number,
    side: RenderedCodeSide,
    behavior: ScrollBehavior,
  ): boolean {
    if (!virtualizer || !(pierreDiff instanceof VirtualizedFileDiff) || !host) return false;
    const position = pierreDiff.getLinePosition(lineNumber, side);
    if (!position) return false;
    const hostTop = virtualizer.getOffsetInScrollContainer(host);
    const root = virtualizer.getRoot();
    const viewportHeight =
      root instanceof HTMLElement
        ? root.clientHeight
        : (host.closest(scrollViewportSelector)?.clientHeight ?? window.innerHeight);
    const top = Math.max(
      0,
      hostTop + position.top - Math.max(0, (viewportHeight - position.height) / 2),
    );
    virtualizer.scrollTo({ top, behavior });
    return true;
  }

  export function scrollToHunk(hunkIndex: number, behavior: ScrollBehavior = "smooth"): boolean {
    if (hunkIndex < 0 || hunkIndex >= fileHunks.length) return false;
    const hunk = fileHunks[hunkIndex];
    if (!hunk) return false;
    for (const line of hunk.lines ?? []) {
      if (line.new_num != null && scrollToLine(line.new_num, "additions", behavior)) return true;
      if (line.old_num != null && scrollToLine(line.old_num, "deletions", behavior)) return true;
    }
    const separator = host?.shadowRoot?.querySelector<HTMLElement>(
      `[data-separator][data-expand-index="${hunkIndex}"]`,
    );
    if (!separator) return false;
    separator.scrollIntoView({ block: "center", behavior });
    return true;
  }

  onMount(() => {
    mounted = true;
    let themeObserver: MutationObserver | undefined;
    if (typeof MutationObserver !== "undefined") {
      themeObserver = new MutationObserver(() => {
        observedThemeType = appThemeType();
      });
      themeObserver.observe(document.documentElement, { attributeFilter: ["class"] });
    }
    let resizeObserver: ResizeObserver | undefined;
    if (host && typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => {
        if (rendered || emptyTextualDiff) return;
        renderRetryCount = 0;
        renderRetryTick += 1;
      });
      resizeObserver.observe(host);
    }

    return () => {
      mounted = false;
      themeObserver?.disconnect();
      resizeObserver?.disconnect();
      contextPrefetchHandle?.cancel();
      contextPrefetchHandle = undefined;
      manualContextController?.abort();
      manualContextController = undefined;
      cancelSelectedRangesApplication();
      cancelRenderRetry();
      cleanUpPierreDiff();
      contextRequestVersion += 1;
    };
  });

  // Hold screenshot capture while an eagerly rendered diff waits for its
  // worker pool, loads, or highlights. Virtualized diffs render only once scrolled into view, so
  // they never hold it.
  $effect(() => {
    if (!mounted || !active || virtualizer || rendered) return;
    return beginCapturePending();
  });

  $effect(() => {
    const el = host;
    if (!el) return;
    el.addEventListener("focusin", handleAnnotationFocusIn);
    el.addEventListener("focusout", handleAnnotationFocusOut);
    el.addEventListener("pointercancel", handlePointerCancel);
    return () => {
      el.removeEventListener("focusin", handleAnnotationFocusIn);
      el.removeEventListener("focusout", handleAnnotationFocusOut);
      el.removeEventListener("pointercancel", handlePointerCancel);
      annotationFocusTarget = undefined;
    };
  });

  $effect(() => {
    if (renderedFileKey === fileKey && pierreDiffVirtualizer === virtualizer) return;
    renderedFileKey = fileKey;
    pierreDiffVirtualizer = virtualizer;
    cleanUpPierreDiff();
    contextRequestVersion += 1;
    contextError = null;
    contextPrefetchHandle?.cancel();
    contextPrefetchHandle = undefined;
    contextPrefetchTaskKey = "";
    manualContextController?.abort();
    manualContextController = undefined;
    syntaxContextPrefetchFailedFileKey = "";
    syntaxContextLoadFailedFileKey = "";
    fullContext = undefined;
    fullContextFileKey = "";
    fullContextLoadPriority = "foreground";
    fullContextFileDiff = undefined;
    fullContextRendered = false;
    pendingContextExpansion = undefined;
    pendingJump = undefined;
    markLoadingGap(undefined);
    keyboardPlace = undefined;
    failedContextExpansion = undefined;
    rendered = emptyTextualDiff;
    renderAttemptKey = "";
    renderRetryCount = 0;
    cancelRenderRetry();
  });

  $effect(() => {
    const generation = contextPrefetchIdentity;
    const requestFileKey = fileKey;
    const priority: DiffContextLoadPriority = active ? "foreground" : "background";
    if (!needsFullContextForSyntax || fullContext || (!active && !virtualizer)) return;
    if (priority === "foreground" && syntaxContextLoadFailedFileKey === requestFileKey) return;
    if (priority === "background" && syntaxContextPrefetchFailedFileKey === requestFileKey) return;
    scheduleContextPrefetch(generation, requestFileKey, priority);
  });

  $effect(() => {
    const currentRenderRetryTick = renderRetryTick;
    if (currentRenderRetryTick < 0) return;
    if (!mounted || !workerPoolReady) return;
    if (emptyTextualDiff) {
      cleanUpPierreDiff();
      renderAttemptKey = "";
      rendered = true;
      return;
    }
    if (!host) return;
    if (!pierreFile) return;
    if (!active && !virtualizer) return;
    const desiredPool = activeWorkerPool;
    if (pierreDiff && syntaxHighlightWorkerPool !== desiredPool) {
      cleanUpPierreDiff();
      renderAttemptKey = "";
    }
    pierreDiff ??= createPierreDiff(desiredPool);
    pierreDiff.setOptions(pierreOptions);
    if (pierreDiff instanceof VirtualizedFileDiff && isHostInScrollViewport()) {
      pierreDiff.setVisibility(true);
    }
    const nextRenderAttemptKey = [
      fileKey,
      viewMode,
      wordWrap,
      tabWidth,
      diffIndicators,
      matchesAppTheme,
      unsafeCSS,
      disableSyntaxHighlighting,
      fullContext ? "full" : "patch",
      Boolean(loadFileContext),
      enableLineSelection,
      annotationKey(lineAnnotations),
    ].join("\0");
    if (renderAttemptKey === nextRenderAttemptKey) {
      applyActiveRange();
      scheduleSelectedRangesApplication();
      return;
    }
    rendered = false;
    clearRenderedDomState();
    if (fullContext) {
      if (renderFullContext(fullContext)) {
        renderAttemptKey = nextRenderAttemptKey;
        renderRetryCount = 0;
      } else {
        scheduleRenderRetry();
      }
    } else {
      const didRender = pierreDiff.render({
        fileContainer: host,
        fileDiff: pierreFile,
        forceRender: true,
        lineAnnotations,
      });
      if (didRender) {
        renderAttemptKey = nextRenderAttemptKey;
        renderRetryCount = 0;
        finalizeRenderedDom();
      } else {
        scheduleRenderRetry();
      }
    }
    applyActiveRange();
    scheduleSelectedRangesApplication();
  });

  $effect(() => {
    if (pierreDiff && pierreFile) {
      pierreDiff.setThemeType(resolvedThemeType);
      syncShadowStyles();
    }
  });

  $effect(() => {
    applyActiveRange();
    labelGutterUtility();
    scheduleSelectedRangesApplication();
  });

  $effect(() => {
    // Forget it for good, so that it is not back when the same file is.
    if (
      selectedRange !== undefined ||
      !enableLineSelection ||
      readerSelection?.key !== readerSelectionKey
    )
      readerSelection = undefined;
  });

  $effect(() => {
    const rangeKey = selectedRangesKey(selectedRanges);
    if (rangeKey || selectedRanges.length === 0) {
      scheduleSelectedRangesApplication();
    }
  });

  $effect(() => {
    const transientAnnotationKey = transientLineAnnotation
      ? stableAnnotationKey(transientLineAnnotation)
      : "";
    if (!transientAnnotationKey && !transientAnnotationRow) return;
    if (!rendered || !host?.shadowRoot) return;
    cancelSelectedRangesApplication();
    applyTransientLineAnnotation();
    sizeTransientAnnotationRows();
    applySelectedRanges();
  });

  $effect(() => {
    void hiddenAnnotationsLabel;
    void loadingLinesLabel;
    untrack(markGapBars);
  });

  // A field cannot take focus back while the diff is hidden for loading.
  $effect(() => {
    if (rendered) restoreAnnotationFocus();
  });

  function installDemandContextHandler(): void {
    const root = host?.shadowRoot;
    if (!root || root === demandContextHandlerRoot) return;
    removeDemandContextHandler();
    demandContextHandlerRoot = root;
    root.addEventListener("click", handleDemandContextClick, { capture: true });
    root.addEventListener("click", handleGutterUtilityKeyboardClick, { capture: true });
    root.addEventListener("keydown", handleLineNumberKeyboardSelection, { capture: true });
    root.addEventListener("keydown", handleExpandKeydown, { capture: true });
    root.addEventListener("focusin", handlePlaceFocusIn);
    root.addEventListener("focusout", handlePlaceFocusOut);
    root.addEventListener("slotchange", handleAnnotationSlotChange);
  }

  function handleAnnotationSlotChange(): void {
    // Annotation content becomes focusable again only once a rebuilt shadow
    // DOM re-slots its wrapper; onPostRender runs before that happens.
    restoreAnnotationFocus();
  }

  function annotationWrapperFor(target: EventTarget | null): HTMLElement | undefined {
    if (!(target instanceof HTMLElement) || !host) return undefined;
    let wrapper: HTMLElement | null = target;
    while (wrapper && wrapper.parentElement !== host) wrapper = wrapper.parentElement;
    if (!wrapper) return undefined;
    const isAnnotation =
      wrapper.dataset["kitLineAnnotationWrapper"] !== undefined ||
      wrapper.dataset["transientAnnotationSlot"] !== undefined;
    return isAnnotation ? wrapper : undefined;
  }

  function handleAnnotationFocusIn(event: FocusEvent): void {
    const target = event.target;
    annotationFocusTarget =
      target instanceof HTMLElement && annotationWrapperFor(target) ? target : undefined;
  }

  function handleAnnotationFocusOut(event: FocusEvent): void {
    // Keep the restore target when a diff re-render involuntarily unslots the
    // annotation so `slotchange` can reclaim focus once the rebuilt shadow DOM
    // re-slots it.
    if (event.target !== annotationFocusTarget) return;
    if (event.relatedTarget === null) {
      const wrapper = annotationWrapperFor(event.target);
      if (wrapper && wrapper.assignedSlot === null) return;
    }
    annotationFocusTarget = undefined;
  }

  function restoreAnnotationFocus(): void {
    const target = annotationFocusTarget;
    if (!target) return;
    const attempt = (): void => {
      if (annotationFocusTarget !== target) return;
      if (!target.isConnected || host?.contains(target) !== true) return;
      // Firefox sends keys to the page until a field in a new slot has a layout.
      target.getClientRects();
      const activeEl = document.activeElement;
      if (activeEl === target) return;
      if (
        activeEl !== null &&
        activeEl !== document.body &&
        activeEl !== document.documentElement
      ) {
        return;
      }
      target.focus({ preventScroll: true });
    };
    attempt();
    // Firefox annuls focus for unslotted content asynchronously; re-check once
    // the annulment has landed.
    annotationFocusScheduler.schedule();
  }

  function restoreAnnotationFocusAfterMicrotask(): void {
    const target = annotationFocusTarget;
    if (!target) return;
    if (!target.isConnected || host?.contains(target) !== true) return;
    const activeEl = document.activeElement;
    if (activeEl === target) return;
    if (activeEl !== null && activeEl !== document.body && activeEl !== document.documentElement) {
      return;
    }
    target.focus({ preventScroll: true });
  }

  function removeDemandContextHandler(): void {
    demandContextHandlerRoot?.removeEventListener("click", handleDemandContextClick, {
      capture: true,
    });
    demandContextHandlerRoot?.removeEventListener("click", handleGutterUtilityKeyboardClick, {
      capture: true,
    });
    demandContextHandlerRoot?.removeEventListener("keydown", handleLineNumberKeyboardSelection, {
      capture: true,
    });
    demandContextHandlerRoot?.removeEventListener("keydown", handleExpandKeydown, {
      capture: true,
    });
    demandContextHandlerRoot?.removeEventListener("focusin", handlePlaceFocusIn);
    demandContextHandlerRoot?.removeEventListener("focusout", handlePlaceFocusOut);
    demandContextHandlerRoot?.removeEventListener("slotchange", handleAnnotationSlotChange);
    demandContextHandlerRoot = undefined;
  }

  function cleanUpPierreDiff(): void {
    removeDemandContextHandler();
    removeAdoptedShadowStyleSheet();
    annotationFocusScheduler.cancel();
    workerDrainScheduler.cancel();
    cancelSelectedRangesApplication();
    cancelRenderRetry();
    clearSelectedRangeElements();
    clearTransientLineAnnotation();
    clearLineAnnotationWrappers();
    renderedLineRows = new Map();
    fullContextFileDiff = undefined;
    syntaxHighlightWorkerActive = false;
    syntaxHighlightWorkerPool = undefined;
    unsubscribeWorkerStats?.();
    unsubscribeWorkerStats = undefined;
    pierreDiff?.cleanUp();
    pierreDiff = undefined;
    pierreRange = null;
  }

  function createPierreDiff(
    workerPool: WorkerPoolManager | undefined,
  ): FileDiff<unknown> | VirtualizedFileDiff<unknown> {
    syntaxHighlightWorkerActive = Boolean(workerPool);
    syntaxHighlightWorkerPool = workerPool;
    unsubscribeWorkerStats?.();
    unsubscribeWorkerStats = workerPool?.subscribeToStatChanges(() => {
      if (rendered) return;
      workerDrainScheduler.schedule();
    });
    if (!virtualizer) return new FileDiff<unknown>(pierreOptions, workerPool, rerenderPierreDiff);
    return new VirtualizedFileDiff<unknown>(
      pierreOptions,
      virtualizer,
      undefined,
      workerPool,
      rerenderPierreDiff,
    );
  }

  // Pierre hands its own rerenders (highlight results, theme changes, hunk
  // expansion) back to the owner, so they rerun the render with current inputs.
  function rerenderPierreDiff(): void {
    untrack(() => {
      if (!pierreDiff || !host) return;
      if (fullContext && fullContextFileDiff) {
        try {
          renderFullContextRange(fullContext, fullContextFileDiff);
        } catch (error) {
          recoverFromFullContextRenderError(error);
        }
      } else if (pierreFile) {
        pierreDiff.render({ fileContainer: host, fileDiff: pierreFile, lineAnnotations });
      }
    });
  }

  function finalizeRenderedDomIfPending(): void {
    if (!rendered) finalizeRenderedDom();
  }

  function cancelRenderRetry(): void {
    renderRetryScheduler.cancel();
  }

  function scheduleRenderRetry(): void {
    if (renderRetryCount >= maxImmediateRenderRetries) return;
    if (renderRetryScheduler.schedule()) renderRetryCount += 1;
  }

  function cancelSelectedRangesApplication(): void {
    reviewRangeScheduler.cancel();
  }

  function scheduleSelectedRangesApplication(): void {
    if (!rendered || !host?.shadowRoot) return;
    cancelSelectedRangesApplication();
    reviewRangeScheduler.schedule();
  }

  function keepReaderSelection(range: SelectedLineRange | null): void {
    if (selectedRange === undefined) readerSelection = { key: readerSelectionKey, range };
  }

  function applyActiveRange(): void {
    if (!pierreDiff) return;
    // Pierre draws the reader's selection again by itself. Setting it would end
    // a drag that is going on, and report the older selection as the new one.
    // Another view, or no selecting at all, does end the drag.
    const key = `${enableLineSelection}\0${readerSelectionKey}`;
    if (selectedRange === undefined && activeRange === pierreRange && key === pierreRangeKey)
      return;
    pierreRange = activeRange;
    pierreRangeKey = key;
    // The app has already heard of the reader's own selection, but not that a
    // switch to another view dropped it.
    pierreDiff.setSelectedLines(activeRange, {
      notify: selectedRange !== undefined || activeRange === null,
    });
  }

  // A touch on a line number selects at once. When it turns out to scroll the
  // page, the browser cancels it, and Pierre keeps the line without telling the
  // app. Wait for Pierre's own listener on the document.
  function handlePointerCancel(): void {
    setTimeout(() => {
      pierreDiff?.setSelectedLines(activeRange, { notify: false });
      // Pierre has cleared the marks of the app's `selectedRanges` too.
      scheduleSelectedRangesApplication();
    });
  }

  function applySelectedRanges(): void {
    const root = host?.shadowRoot;
    const pre = renderedDiffPre(root);
    if (!root || !pre) return;
    clearSelectedRangeElements();
    if ((!activeRange && !selectedRanges.length) || !pierreDiff) return;

    const split = pre.getAttribute("data-diff-type") === "split";
    const getLineIndex = getPierreLineIndex(pierreDiff);
    if (activeRange) {
      markSelectedRange(getLineIndex, split, activeRange, true);
    }
    for (const range of selectedRanges) {
      markSelectedRange(getLineIndex, split, range, false);
    }
  }

  function markSelectedRange(
    getLineIndex: GetLineIndexUtility,
    split: boolean,
    range: SelectedLineRange,
    isActive: boolean,
  ): void {
    const startIndexes = getLineIndex(range.start, range.side as PierreSide);
    const endIndexes = getLineIndex(range.end, (range.endSide ?? range.side) as PierreSide);
    if (!startIndexes || !endIndexes) return;
    const startIndex = split ? startIndexes[1] : startIndexes[0];
    const endIndex = split ? endIndexes[1] : endIndexes[0];
    markSelectedLineIndexes(
      Math.min(startIndex, endIndex),
      Math.max(startIndex, endIndex),
      range.side as PierreSide,
      isActive,
    );
  }

  function markSelectedLineIndexes(
    first: number,
    last: number,
    side: PierreSide,
    isActive: boolean,
  ): void {
    const isSingle = first === last;
    for (let lineIndex = first; lineIndex <= last; lineIndex += 1) {
      for (const { content: contentElement, gutter: gutterElement } of renderedLineRows.get(
        lineIndex,
      ) ?? []) {
        let value = isSingle
          ? "single"
          : lineIndex === first
            ? "first"
            : lineIndex === last
              ? "last"
              : "";
        markSelectedRangeElement(contentElement, value, undefined, isActive);
        markSelectedRangeElement(gutterElement, value, side, isActive);
        if (
          contentElement.nextSibling instanceof HTMLElement &&
          gutterElement.nextSibling instanceof HTMLElement &&
          contentElement.nextSibling.hasAttribute("data-line-annotation")
        ) {
          if (isSingle) {
            value = "last";
            contentElement.setAttribute("data-selected-line", "first");
          } else if (lineIndex === first || lineIndex === last) {
            value = "";
          }
          markSelectedRangeElement(contentElement.nextSibling, value, undefined, isActive);
          markSelectedRangeElement(gutterElement.nextSibling, value, side, isActive);
        }
      }
    }
  }

  function markSelectedRangeElement(
    element: HTMLElement,
    value: string,
    side?: PierreSide,
    isActive = false,
  ): void {
    selectedRangeElements.add(element);
    element.setAttribute("data-kit-diff-range-line", "");
    element.setAttribute("data-selected-line", value);
    if (isActive) {
      element.setAttribute("data-kit-diff-active-range-line", "");
    }
    if (side && element.hasAttribute("data-column-number")) {
      element.classList.add("gutter--selected", side === "deletions" ? "gutter-old" : "gutter-new");
    }
  }

  function clearSelectedRangeElements(): void {
    for (const element of selectedRangeElements) {
      element.removeAttribute("data-kit-diff-range-line");
      element.removeAttribute("data-selected-line");
      element.removeAttribute("data-kit-diff-active-range-line");
      element.classList.remove("gutter--selected", "gutter-new", "gutter-old");
    }
    selectedRangeElements.clear();
  }

  // Before the same file renders again. The annotations' own elements stay, so
  // text typed into one survives, and get a new slot from the render.
  function clearRenderedDomState(): void {
    clearSelectedRangeElements();
    removeTransientAnnotationRows();
    renderedLineRows = new Map();
  }

  function parseRenderedLineIndex(element: HTMLElement, split: boolean): number | undefined {
    const indexes = (element.getAttribute("data-line-index") ?? "")
      .split(",")
      .map((value) => Number.parseInt(value, 10))
      .filter((value) => !Number.isNaN(value));
    if (split && indexes.length === 2) return indexes[1];
    if (!split) return indexes[0];
    return undefined;
  }

  function handleDemandContextClick(event: Event): void {
    const target = closestFromEvent(
      event,
      "[data-expand-button], [data-unmodified-lines], [data-kit-gap-note]",
    );
    if (!target) return;
    const separator = target.closest("[data-separator][data-expand-index]");
    const hunkIndex = Number(separator?.getAttribute("data-expand-index"));
    if (!Number.isFinite(hunkIndex)) return;

    event.preventDefault();
    event.stopImmediatePropagation();
    const expandAll = isExpandAllClick(target, event);
    const direction = expandAll ? "both" : expansionDirection(target);
    const expansionLineCount = expandAll ? Number.POSITIVE_INFINITY : undefined;
    debugPierreDiff("expand click intercepted", {
      path: renderFile.path,
      hunkIndex,
      direction,
      expansionLineCount: expansionLineCount ?? "default",
      fullContextLoaded: Boolean(fullContext),
      fullContextRendered,
      sparseCacheKey: pierreFile?.cacheKey,
    });
    dropPendingJump();
    openGap({ direction, expansionLineCount, fileKey, hunkIndex });
  }

  function openGap(expansion: PendingContextExpansion): void {
    pendingContextExpansion = expansion;
    if (fullContext && fullContextFileKey === fileKey) {
      contextReadyVersion += 1;
      return;
    }
    startFullContextLoad(fileKey);
  }

  // The expand buttons are divs, so the browser gives them no key handling.
  function handleExpandKeydown(event: Event): void {
    if (!(event instanceof KeyboardEvent) || (event.key !== "Enter" && event.key !== " ")) return;
    if (!closestFromEvent(event, "[data-expand-button]")) return;
    event.preventDefault();
    if (event.repeat) event.stopImmediatePropagation();
    else handleDemandContextClick(event);
  }

  interface KeyboardPlace {
    /** The gap of an expand button, and which way the button opens it. */
    gap?: { hunkIndex: string; direction: ExpansionDirections };
    /** Selects the line number, or the first line that the gap hides. */
    line: string;
  }

  function handlePlaceFocusIn(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    // A mouse press focuses these too, but its user reads on without them.
    if (!restoringPlace && !target.matches(":focus-visible")) keyboardPlace = undefined;
    else keyboardPlace = placeOf(target);
  }

  // Focus left by itself when the element is still there after the event. One
  // that a new drawing replaces is gone by then.
  function handlePlaceFocusOut(event: Event): void {
    const left = event.target;
    const place = keyboardPlace;
    queueMicrotask(() => {
      if (left instanceof Element && left.isConnected && keyboardPlace === place) {
        keyboardPlace = undefined;
      }
    });
  }

  function placeOf(target: HTMLElement): KeyboardPlace | undefined {
    const separator = target
      .closest("[data-expand-button]")
      ?.closest("[data-separator][data-expand-index]");
    const row = separator ?? target.closest("[data-column-number]");
    if (!row) return undefined;
    // Split view has a column for each side, and the old side's comes first in
    // the page order. Staying in it lets Tab go on to the next gap.
    const oldSide = row.closest("code")?.hasAttribute("data-deletions") ?? false;
    const names = oldSide ? ["data-diff-old-line"] : ["data-diff-new-line", "data-diff-old-line"];
    const lineAt = (element: Element, offset: number): string | undefined => {
      const name = names.find((name) => element.hasAttribute(name));
      return name && `[${name}="${Number(element.getAttribute(name)) + offset}"]`;
    };
    const column = oldSide ? "code[data-deletions] " : "code:not([data-deletions]) ";
    if (!separator) {
      const line = lineAt(row, 0);
      return line ? { line: column + line } : undefined;
    }
    let line: string | undefined;
    for (let above = row.previousElementSibling; above && !line;) {
      line = lineAt(above, 1);
      above = above.previousElementSibling;
    }
    return {
      gap: {
        hunkIndex: separator.getAttribute("data-expand-index")!,
        direction: expansionDirection(target),
      },
      line: column + (line ?? `[${names[0]}="1"]`),
    };
  }

  // A button moves on to the one that shows the next lines of its gap, or to
  // the first line shown when none are left.
  function restoreKeyboardPlace(): void {
    const root = host?.shadowRoot;
    if (!root || !keyboardPlace) return;
    if (document.activeElement !== document.body && document.activeElement !== null) return;
    const { gap, line } = keyboardPlace;
    const buttons = gap
      ? Array.from(
          root.querySelectorAll<HTMLElement>(
            `[data-expand-index="${gap.hunkIndex}"] [data-expand-button]`,
          ),
        ).filter((button) => button.checkVisibility())
      : [];
    const target =
      buttons.find((button) => expansionDirection(button) === gap?.direction) ??
      buttons[0] ??
      root.querySelector<HTMLElement>(`${line} [data-kit-diff-line-number][tabindex="0"]`) ??
      root.querySelector<HTMLElement>(`${line}[data-column-number]`);
    restoringPlace = true;
    // The user may have scrolled on while the lines were loading.
    target?.focus({ preventScroll: true });
    restoringPlace = false;
  }

  function closestFromEvent(event: Event, selector: string): Element | null {
    for (const target of event.composedPath()) {
      if (target instanceof Element) {
        const match = target.closest(selector);
        if (match) return match;
      }
    }
    return null;
  }

  function expansionDirection(button: Element): ExpansionDirections {
    if (button.hasAttribute("data-expand-up")) return "up";
    if (button.hasAttribute("data-expand-down")) return "down";
    return "both";
  }

  function isExpandAllClick(target: Element, event: Event): boolean {
    return (
      target.hasAttribute("data-expand-all-button") ||
      ((event instanceof MouseEvent || event instanceof KeyboardEvent) && event.shiftKey)
    );
  }

  function expandRenderedHunk(expansion: PendingContextExpansion): void {
    const { hunkIndex, direction, expansionLineCount } = expansion;
    clearRenderedDomState();
    try {
      pierreDiff?.expandHunk(hunkIndex, direction, expansionLineCount);
      if (fullContext && fullContextFileDiff) {
        const didRender = renderFullContextRange(fullContext, fullContextFileDiff);
        debugPierreDiff("expand rerendered full context range", {
          path: renderFile.path,
          hunkIndex,
          didRender,
          fullCacheKey: fullContextFileDiff.cacheKey,
          rows: pierreDiffDebugEnabled() ? expandedContextDebugRows() : [],
        });
        if (!didRender) scheduleRenderRetry();
      }
    } catch (error) {
      recoverFromFullContextRenderError(error, expansion);
      return;
    }
    syncShadowStyles();
    removeStalePlaceholderPres();
    applyLineTargetAttributes();
    applyHunkHeaderLabels();
    configureExpandButtons();
    labelGutterUtility();
    syncLineAnnotationWrappers();
    installDemandContextHandler();
    scheduleSelectedRangesApplication();
    restoreAnnotationFocus();
    restoreKeyboardPlace();
    jumpOnceDrawn();
  }

  function renderFullContext(context: { oldFile: FileContents; newFile: FileContents }): boolean {
    if (!pierreDiff || !host) return false;
    fullContextRendered = false;
    rendered = false;
    clearRenderedDomState();
    fullContextFileDiff =
      parsePierreFileDiffWithContents(renderFile, context, { disableSyntaxHighlighting }) ??
      pierreFile;
    debugPierreDiff("render full context prepared", {
      path: renderFile.path,
      sparseCacheKey: pierreFile?.cacheKey,
      fullCacheKey: fullContextFileDiff?.cacheKey,
      oldCacheKey: context.oldFile.cacheKey,
      newCacheKey: context.newFile.cacheKey,
      oldLength: context.oldFile.contents.length,
      newLength: context.newFile.contents.length,
    });
    if (!fullContextFileDiff) return false;
    let didRender = false;
    try {
      didRender = renderFullContextRange(context, fullContextFileDiff);
    } catch (error) {
      recoverFromFullContextRenderError(error);
      return true;
    }
    applyActiveRange();
    if (didRender) {
      fullContextRendered = true;
      finalizeRenderedDom();
    }
    return didRender;
  }

  function recoverFromFullContextRenderError(
    error: unknown,
    expansion?: PendingContextExpansion,
  ): void {
    const message = error instanceof Error ? error.message : String(error);
    const backgroundPrefetch =
      fullContextLoadPriority === "background" &&
      !expansion &&
      !pendingContextExpansion &&
      !pendingJump;
    fullContext = undefined;
    fullContextFileKey = "";
    fullContextLoadPriority = "foreground";
    fullContextFileDiff = undefined;
    fullContextRendered = false;
    if (backgroundPrefetch) {
      syntaxContextPrefetchFailedFileKey = fileKey;
    } else {
      syntaxContextLoadFailedFileKey = fileKey;
      contextError = message;
      failedContextExpansion = expansion ?? pendingContextExpansion;
    }
    pendingContextExpansion = undefined;
    markLoadingGap(undefined);
    debugPierreDiff("full context render failed", {
      path: renderFile.path,
      error: message,
      backgroundPrefetch,
    });
    if (pierreDiff && host && pierreFile) {
      const didRender = pierreDiff.render({
        fileContainer: host,
        fileDiff: pierreFile,
        forceRender: true,
        lineAnnotations,
      });
      if (didRender) {
        finalizeRenderedDom();
      } else {
        scheduleRenderRetry();
      }
    }
  }

  function replayPendingContextExpansion(): void {
    const pending = pendingContextExpansion;
    if (!pending || pending.fileKey !== fileKey) return;
    pendingContextExpansion = undefined;
    expandRenderedHunk(pending);
  }

  function renderFullContextRange(
    context: { oldFile: FileContents; newFile: FileContents },
    fileDiff: FileDiffMetadata,
  ): boolean {
    if (!pierreDiff || !host) return false;
    const props = {
      fileContainer: host,
      fileDiff,
      oldFile: context.oldFile,
      newFile: context.newFile,
      forceRender: true,
      lineAnnotations,
    } satisfies Parameters<FileDiff<unknown>["render"]>[0];
    if (!(pierreDiff instanceof VirtualizedFileDiff)) {
      return pierreDiff.render({
        ...props,
        renderRange: {
          startingLine: 0,
          totalLines: Number.POSITIVE_INFINITY,
          bufferBefore: 0,
          bufferAfter: 0,
        },
      });
    }
    if (isHostInScrollViewport()) {
      pierreDiff.setVisibility(true);
    }
    if (pierreDiff.fileDiff !== fileDiff) {
      pierreDiff.fileDiff = fileDiff;
      pierreDiff.setMetrics(undefined, true);
    }
    return pierreDiff.render(props);
  }

  function debugVirtualizedRenderState(): void {
    if (!pierreDiffDebugEnabled()) return;
    if (!host || !(pierreDiff instanceof VirtualizedFileDiff)) return;
    const instance = pierreDiff as unknown as {
      height?: number;
      renderRange?: {
        bufferAfter: number;
        bufferBefore: number;
        startingLine: number;
        totalLines: number;
      };
      top?: number;
    };
    const area = host.closest(scrollViewportSelector);
    const hostRect = host.getBoundingClientRect();
    const areaRect = area?.getBoundingClientRect();
    const scrollTop = area instanceof HTMLElement ? area.scrollTop : undefined;
    const realTop =
      areaRect && scrollTop != null ? hostRect.top - areaRect.top + scrollTop : undefined;
    const windowSpecs = (
      virtualizer as unknown as
        | { getWindowSpecs?: () => { bottom: number; top: number } }
        | undefined
    )?.getWindowSpecs?.();
    debugPierreDiff("virtualized post-render", {
      path: renderFile.path,
      believedTop: instance.top,
      realTop,
      topDrift: instance.top != null && realTop != null ? instance.top - realTop : undefined,
      believedHeight: instance.height,
      realHeight: hostRect.height,
      heightDrift: instance.height != null ? instance.height - hostRect.height : undefined,
      renderRange: instance.renderRange,
      windowSpecs,
      scrollTop,
      viewportHeight: areaRect?.height,
      hostInViewport: isHostInScrollViewport(),
    });
  }

  function syncShadowStyles(): void {
    const root = host?.shadowRoot;
    if (!root) return;
    if (typeof CSSStyleSheet !== "undefined" && "adoptedStyleSheets" in root) {
      const styleCss = Array.from(
        root.querySelectorAll<HTMLStyleElement>("style"),
        (style) => style.textContent ?? "",
      )
        .filter((text) => text.length > 0)
        .join("\n");
      if (styleCss) {
        if (adoptedShadowStyleRoot !== root) {
          removeAdoptedShadowStyleSheet();
          adoptedShadowStyleSheet = new CSSStyleSheet();
          adoptedShadowStyleRoot = root;
          adoptedShadowCssText = "";
        }
        if (adoptedShadowStyleSheet && adoptedShadowCssText !== styleCss) {
          adoptedShadowStyleSheet.replaceSync(styleCss);
          adoptedShadowCssText = styleCss;
        }
        if (adoptedShadowStyleSheet && !root.adoptedStyleSheets.includes(adoptedShadowStyleSheet)) {
          root.adoptedStyleSheets = [...root.adoptedStyleSheets, adoptedShadowStyleSheet];
        }
      } else {
        removeAdoptedShadowStyleSheet();
      }
    }
    for (const element of root.querySelectorAll<HTMLElement | SVGElement>("[style]")) {
      if (element.style.length > 0) continue;
      const declarations = element.getAttribute("style");
      if (declarations) applyStyleDeclarations(element.style, declarations);
    }
    if (root.querySelector('[style=""]') !== null) {
      syncStrippedShadowStylesFromHast(root);
    }
  }

  interface PierreHastNode {
    type?: string;
    properties?: Record<string, unknown>;
    children?: PierreHastNode[];
  }

  interface PierreHunksRendererInternal {
    renderCache?: {
      diff?: FileDiffMetadata;
      renderRange?: unknown;
    };
    renderDiff?: (diff: FileDiffMetadata, renderRange?: unknown) => unknown;
    renderCodeAST?: (
      type: "unified" | "deletions" | "additions",
      result: unknown,
    ) => PierreHastNode[] | undefined;
  }

  // Firefox clears inline `style` attributes to "" when Pierre assigns
  // `innerHTML` under a strict style-src CSP. Walk Pierre's cached HAST in
  // lockstep with the rendered columns and re-apply each element's style
  // declarations through `CSSStyleDeclaration.setProperty`.
  function syncStrippedShadowStylesFromHast(root: ShadowRoot): void {
    const pre = renderedDiffPre(root);
    if (!pre || !pierreDiff) return;
    const renderer = (pierreDiff as unknown as { hunksRenderer?: PierreHunksRendererInternal })
      .hunksRenderer;
    const cache = renderer?.renderCache;
    if (!renderer?.renderDiff || !renderer.renderCodeAST || !cache?.diff) return;
    const hunksResult = renderer.renderDiff(cache.diff, cache.renderRange);
    if (!hunksResult) return;
    for (const code of renderedCodeColumns(pre)) {
      const columnType = code.hasAttribute("data-deletions")
        ? "deletions"
        : code.hasAttribute("data-additions")
          ? "additions"
          : "unified";
      const ast = renderer.renderCodeAST(columnType, hunksResult);
      if (!ast) continue;
      const count = Math.min(code.children.length, ast.length);
      for (let index = 0; index < count; index += 1) {
        applyHastInlineStyles(code.children[index]!, ast[index]!);
      }
    }
  }

  function applyHastInlineStyles(domElement: Element, hastNode: PierreHastNode): void {
    const style = hastNode.properties?.["style"];
    if (
      typeof style === "string" &&
      style.length > 0 &&
      "style" in domElement &&
      domElement.style instanceof CSSStyleDeclaration &&
      domElement.style.length === 0
    ) {
      applyStyleDeclarations(domElement.style, style);
    }
    const hastElements = (hastNode.children ?? []).filter(
      (child): child is PierreHastNode => child.type === "element",
    );
    if (hastElements.length === 0) return;
    const domChildren = domElement.children;
    const count = Math.min(domChildren.length, hastElements.length);
    for (let index = 0; index < count; index += 1) {
      applyHastInlineStyles(domChildren[index]!, hastElements[index]!);
    }
  }

  function removeAdoptedShadowStyleSheet(): void {
    if (adoptedShadowStyleRoot && adoptedShadowStyleSheet) {
      adoptedShadowStyleRoot.adoptedStyleSheets = adoptedShadowStyleRoot.adoptedStyleSheets.filter(
        (sheet) => sheet !== adoptedShadowStyleSheet,
      );
    }
    adoptedShadowStyleRoot = undefined;
    adoptedShadowStyleSheet = undefined;
    adoptedShadowCssText = "";
  }

  function finalizeRenderedDom(): boolean {
    debugVirtualizedRenderState();
    syncShadowStyles();
    removeStalePlaceholderPres();
    applyLineTargetAttributes();
    applyHunkHeaderLabels();
    configureExpandButtons();
    labelGutterUtility();
    syncLineAnnotationWrappers();

    // Latch visibility so scroll-driven virtualized re-renders never flicker
    // back behind the loading state while the worker pool services other files.
    if (renderedDomReady()) rendered = true;
    if (!rendered) return false;

    installDemandContextHandler();
    // Put the composer back before the browser notices that it had no place.
    if (transientAnnotationRow) applyTransientLineAnnotation();
    scheduleSelectedRangesApplication();
    restoreAnnotationFocus();
    restoreKeyboardPlace();
    if (fullContextRendered) {
      replayPendingContextExpansion();
    }
    jumpOnceDrawn();
    return true;
  }

  function renderedDomReady(): boolean {
    if (!syntaxHighlightWorkerActive) return true;
    if (diffRendersPlainText()) return true;
    if (host?.shadowRoot?.querySelector("[data-line] span[style]") != null) return true;
    return !syntaxHighlightWorkerHasPendingWork();
  }

  function diffRendersPlainText(): boolean {
    const fileDiff = fullContextFileDiff ?? pierreFile;
    if (!fileDiff) return false;
    if (fileDiff.lang === "text") return true;
    return (
      Math.max(fileDiff.additionLines.length, fileDiff.deletionLines.length) >
      DEFAULT_TOKENIZE_MAX_LENGTH
    );
  }

  function syntaxHighlightWorkerHasPendingWork(): boolean {
    const stats = syntaxHighlightWorkerPool?.getStats();
    return Boolean(stats && (stats.queuedTasks > 0 || stats.activeTasks > 0));
  }

  async function runFullContextLoad(
    requestFileKey: string,
    signal: AbortSignal,
    getPriority: () => DiffContextLoadPriority,
  ): Promise<void> {
    if (!loadFileContext) return;
    if (fullContext && fullContextFileKey === requestFileKey) return;
    const version = ++contextRequestVersion;
    contextError = null;
    debugPierreDiff("fetch full context start", {
      path: renderFile.path,
      status: renderFile.status,
    });
    try {
      const { oldText, newText } = await loadFileContext(signal);
      if (signal.aborted || version !== contextRequestVersion || fileKey !== requestFileKey) return;
      const mismatch = validateFileContextForPatch(renderFile, { oldText, newText });
      if (mismatch) throw new Error(mismatch);
      const context = {
        oldFile: pierreFileContents(renderFile.old_path || renderFile.path, oldText, "full-old"),
        newFile: pierreFileContents(renderFile.path, newText, "full-new"),
      };
      fullContext = context;
      fullContextFileKey = requestFileKey;
      fullContextLoadPriority = getPriority();
      contextReadyVersion += 1;
      markLoadingGap(undefined);
      debugPierreDiff("fetch full context complete", {
        path: renderFile.path,
        oldLength: oldText.length,
        newLength: newText.length,
        oldCacheKey: context.oldFile.cacheKey,
        newCacheKey: context.newFile.cacheKey,
      });
    } catch (error) {
      if (signal.aborted || version !== contextRequestVersion || fileKey !== requestFileKey) return;
      const message = error instanceof Error ? error.message : String(error);
      if (getPriority() === "background" && !pendingContextExpansion) {
        syntaxContextPrefetchFailedFileKey = requestFileKey;
        return;
      }
      syntaxContextLoadFailedFileKey = requestFileKey;
      contextError = message;
      failedContextExpansion = pendingContextExpansion;
      pendingContextExpansion = undefined;
      markLoadingGap(undefined);
      debugPierreDiff("expand failed", {
        path: renderFile.path,
        error: message,
      });
    }
  }

  function scheduleContextPrefetch(
    generation: string,
    requestFileKey: string,
    priority: DiffContextLoadPriority,
  ): void {
    const scheduledKey = `${generation}\0${requestFileKey}`;
    if (contextPrefetchTaskKey === scheduledKey && contextPrefetchHandle) {
      contextPrefetchHandle.setPriority(priority);
      return;
    }

    contextPrefetchHandle?.cancel();
    contextPrefetchTaskKey = scheduledKey;
    const scheduler = contextScheduler ?? defaultContextScheduler;
    contextPrefetchHandle = scheduler.schedule({
      generation,
      id: requestFileKey,
      priority,
      run: async (signal, getPriority) => {
        try {
          await runFullContextLoad(requestFileKey, signal, getPriority);
        } finally {
          if (contextPrefetchTaskKey === scheduledKey) {
            contextPrefetchTaskKey = "";
            contextPrefetchHandle = undefined;
          }
        }
      },
    });
  }

  function retryFullContextLoad(): void {
    syntaxContextPrefetchFailedFileKey = "";
    syntaxContextLoadFailedFileKey = "";
    pendingContextExpansion =
      failedContextExpansion?.fileKey === fileKey ? failedContextExpansion : undefined;
    failedContextExpansion = undefined;
    startFullContextLoad(fileKey);
  }

  function startFullContextLoad(requestFileKey: string): void {
    manualContextController?.abort();
    const controller = new AbortController();
    manualContextController = controller;
    markLoadingGap(pendingContextExpansion?.hunkIndex);
    void runFullContextLoad(requestFileKey, controller.signal, () => "foreground").finally(() => {
      if (manualContextController === controller) manualContextController = undefined;
    });
  }

  $effect(() => {
    const readyVersion = contextReadyVersion;
    const context = fullContext;
    const requestFileKey = fullContextFileKey;
    if (readyVersion < 0 || !context || requestFileKey !== fileKey) return;
    const pending = pendingContextExpansion;
    if (!fullContextRendered) {
      const didRender = renderFullContext(context);
      debugPierreDiff("expand full context render result", {
        path: renderFile.path,
        hunkIndex: pending?.hunkIndex,
        didRender,
        fullCacheKey: fullContextFileDiff?.cacheKey,
        sparseCacheKey: pierreFile?.cacheKey,
      });
      if (!didRender) {
        if (fullContextFileDiff) scheduleRenderRetry();
        return;
      }
    }
    replayPendingContextExpansion();
    if (pending) {
      debugPierreDiff("expand complete", {
        path: renderFile.path,
        hunkIndex: pending.hunkIndex,
        rows: pierreDiffDebugEnabled() ? expandedContextDebugRows() : [],
      });
    }
  });

  function annotationKey(annotations: DiffLineAnnotation<unknown>[]): string {
    return annotations
      .map((annotation) => {
        const metadata = annotation.metadata as { id?: unknown } | undefined;
        return [
          annotation.side,
          annotation.lineNumber,
          String(metadata?.id ?? ""),
          stableAnnotationKey(metadata),
        ].join(":");
      })
      .join("|");
  }

  function stableAnnotationKey(value: unknown): string {
    const seen = new WeakSet<object>();
    return (
      JSON.stringify(value, (_key, current: unknown) => {
        if (!current || typeof current !== "object") return current;
        if (seen.has(current)) return "[Circular]";
        seen.add(current);
        if (Array.isArray(current)) return current;
        return Object.keys(current)
          .sort()
          .reduce<Record<string, unknown>>((sorted, key) => {
            sorted[key] = (current as Record<string, unknown>)[key];
            return sorted;
          }, {});
      }) ?? ""
    );
  }

  function selectedRangesKey(ranges: SelectedLineRange[]): string {
    return ranges
      .map((range) => `${range.side}:${range.start}:${range.endSide ?? range.side}:${range.end}`)
      .join("|");
  }

  function getPierreLineIndex(diff: FileDiff<unknown>): GetLineIndexUtility {
    return diff.getLineIndex;
  }

  function applyLineTargetAttributes(): void {
    const root = host?.shadowRoot;
    const pre = renderedDiffPre(root);
    if (!root || !pre) return;
    for (const target of root.querySelectorAll<HTMLElement>("[data-kit-diff-line-number]")) {
      resetLineNumberKeyboardTarget(target);
    }
    for (const line of root.querySelectorAll<HTMLElement>("[data-diff-path]")) {
      line.removeAttribute("data-diff-path");
      line.removeAttribute("data-diff-old-line");
      line.removeAttribute("data-diff-new-line");
    }

    const split = pre.getAttribute("data-diff-type") === "split";
    refreshRenderedLineRows(pre, split);
    // Rendered rows carry their own line numbers. Looking each line of the file
    // up instead made every scroll of a virtualized diff cost its full length.
    for (const pairs of renderedLineRows.values()) {
      for (const pair of pairs) applyRenderedLineTarget(pair, split);
    }
  }

  function applyRenderedLineTarget(pair: RenderedLinePair, split: boolean): void {
    const lineNumber = Number.parseInt(pair.content.getAttribute("data-line") ?? "", 10);
    if (!Number.isFinite(lineNumber)) return;
    const lineType = pair.content.getAttribute("data-line-type");
    const altLineNumber = Number.parseInt(pair.content.getAttribute("data-alt-line") ?? "", 10);

    let side: PierreSide;
    const attributes: Record<string, string> = {};
    if (split) {
      side = pair.side ?? "additions";
      if (side === "deletions") {
        attributes["data-diff-old-line"] = String(lineNumber);
      } else {
        attributes["data-diff-new-line"] = String(lineNumber);
      }
    } else if (lineType === "change-deletion") {
      side = "deletions";
      attributes["data-diff-old-line"] = String(lineNumber);
    } else {
      side = "additions";
      attributes["data-diff-new-line"] = String(lineNumber);
      if (Number.isFinite(altLineNumber)) {
        attributes["data-diff-old-line"] = String(altLineNumber);
      }
    }

    // Read out as an inserted or deleted line: the bars and colors are only drawn.
    if (lineType === "change-addition") pair.content.setAttribute("role", "insertion");
    else if (lineType === "change-deletion") pair.content.setAttribute("role", "deletion");
    else pair.content.removeAttribute("role");
    pair.content.tabIndex = -1;
    configureLineNumberKeyboardTarget(pair.gutter, side, attributes);
    pair.content.setAttribute("data-diff-path", renderFile.path);
    pair.gutter.setAttribute("data-diff-path", renderFile.path);
    for (const [name, value] of Object.entries(attributes)) {
      pair.content.setAttribute(name, value);
      pair.gutter.setAttribute(name, value);
    }
  }

  function configureLineNumberKeyboardTarget(
    gutter: HTMLElement,
    side: PierreSide,
    attributes: Record<string, string>,
  ): void {
    gutter.tabIndex = -1;
    const target = gutter.querySelector<HTMLElement>("[data-line-number-content]");
    if (!target) return;
    if (!enableLineSelection || !(onLineSelected || onGutterUtilityClick)) {
      resetLineNumberKeyboardTarget(target);
      return;
    }
    const lineNumberText =
      attributes[side === "additions" ? "data-diff-new-line" : "data-diff-old-line"];
    const lineNumber = Number.parseInt(lineNumberText ?? "", 10);
    if (!Number.isFinite(lineNumber)) return;
    target.tabIndex = 0;
    target.setAttribute("role", "button");
    target.setAttribute("data-kit-diff-line-number", "");
    target.setAttribute(
      "aria-label",
      lineSelectLabel(side === "additions" ? "new" : "old", lineNumber),
    );
  }

  function resetLineNumberKeyboardTarget(target: HTMLElement): void {
    target.tabIndex = -1;
    target.removeAttribute("aria-label");
    target.removeAttribute("data-kit-diff-line-number");
    target.removeAttribute("role");
  }

  function handleLineNumberKeyboardSelection(event: Event): void {
    if (
      !(event instanceof KeyboardEvent) ||
      (event.key !== "Enter" && event.key !== " ") ||
      closestFromEvent(event, "[data-utility-button]")
    ) {
      return;
    }
    const target = closestFromEvent(event, "[data-kit-diff-line-number]");
    if (!(target instanceof HTMLElement)) return;
    const selection = keyboardLineSelection(target);
    if (!selection) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    // A held key is one press, such as the one that opened the hidden lines.
    if (event.repeat) return;
    const range =
      event.shiftKey && activeRange
        ? {
            start: activeRange.start,
            side: activeRange.side ?? selection.side,
            end: selection.end,
            endSide: selection.side,
          }
        : selection;
    keepReaderSelection(range);
    onLineSelected?.(range);
  }

  function keyboardLineSelection(
    target: HTMLElement,
  ): { start: number; end: number; side: PierreSide } | undefined {
    const gutter = target.closest<HTMLElement>("[data-column-number]");
    if (!gutter) return undefined;
    const newLine = Number.parseInt(gutter.getAttribute("data-diff-new-line") ?? "", 10);
    if (Number.isFinite(newLine)) {
      return { start: newLine, end: newLine, side: "additions" };
    }
    const oldLine = Number.parseInt(gutter.getAttribute("data-diff-old-line") ?? "", 10);
    if (Number.isFinite(oldLine)) {
      return { start: oldLine, end: oldLine, side: "deletions" };
    }
    return undefined;
  }

  function labelGutterUtility(): void {
    const button = host?.shadowRoot?.querySelector("[data-utility-button]");
    if (!(button instanceof HTMLButtonElement)) return;
    button.setAttribute("aria-label", gutterUtilityLabel);
    button.title = gutterUtilityLabel;
  }

  function handleGutterUtilityKeyboardClick(event: Event): void {
    // Pierre handles pointer activation itself. Native keyboard activation
    // emits a click with no detail, so bridge that path to the same callback.
    if (
      !(event instanceof MouseEvent) ||
      event.detail !== 0 ||
      !closestFromEvent(event, "[data-utility-button]") ||
      !activeRange
    ) {
      return;
    }
    const range = activeRange;
    onGutterUtilityClick?.(range);
    onLineSelected?.(range);
  }

  function applyTransientLineAnnotation(): void {
    const annotation = transientLineAnnotation;
    if (!annotation || !host || !renderAnnotation) {
      clearTransientLineAnnotation();
      return;
    }

    const slotName = annotationSlotName(annotation);
    const key = [slotName, stableAnnotationKey(annotation.metadata)].join(":");
    if (transientAnnotationRow?.key === key) {
      if (!hasAnnotationSlot(slotName)) {
        const row = insertTransientAnnotationRow(annotation);
        if (row) {
          transientAnnotationRow = {
            ...transientAnnotationRow,
            ...row,
          };
        }
      }
      return;
    }

    clearTransientLineAnnotation();

    const row = hasAnnotationSlot(slotName) ? undefined : insertTransientAnnotationRow(annotation);
    if (!hasAnnotationSlot(slotName) && !row) return;

    const content = renderAnnotation(annotation);
    if (!content) return;

    const wrapper = document.createElement("div");
    wrapper.dataset["transientAnnotationSlot"] = "";
    wrapper.slot = slotName;
    wrapper.style.whiteSpace = "normal";
    wrapper.appendChild(content);

    host.appendChild(wrapper);
    transientAnnotationRow = {
      key,
      wrapper,
      ...row,
    };
  }

  function clearTransientLineAnnotation(): void {
    removeTransientAnnotationRows();
    transientAnnotationRow?.wrapper.remove();
    transientAnnotationRow = undefined;
  }

  function removeTransientAnnotationRows(): void {
    const row = transientAnnotationRow;
    if (!row) return;
    const insertedRows =
      row.insertedRows ??
      (row.content && row.gutter ? [{ content: row.content, gutter: row.gutter }] : []);
    const adjustedColumns = new Map<HTMLElement, number>();
    for (const insertedRow of insertedRows) {
      queueColumnSpanAdjustment(adjustedColumns, insertedRow.content.parentElement, -1);
      queueColumnSpanAdjustment(adjustedColumns, insertedRow.gutter.parentElement, -1);
      insertedRow.content.remove();
      insertedRow.gutter.remove();
    }
    applyColumnSpanAdjustments(adjustedColumns);
    transientAnnotationRow = { key: row.key, wrapper: row.wrapper };
  }

  function syncLineAnnotationWrappers(): void {
    if (!host || !renderAnnotation) {
      clearLineAnnotationWrappers();
      return;
    }
    const activeKeys = new Set<string>();
    for (const annotation of lineAnnotations) {
      const slotName = annotationSlotName(annotation);
      const key = `${slotName}:${stableAnnotationKey(annotation)}`;
      if (lineAnnotationWrappers.has(key)) {
        activeKeys.add(key);
        continue;
      }

      const content = renderAnnotation(annotation);
      if (!content) continue;

      const wrapper = document.createElement("div");
      wrapper.dataset["kitLineAnnotationWrapper"] = "";
      wrapper.slot = slotName;
      wrapper.style.whiteSpace = "normal";
      wrapper.appendChild(content);
      lineAnnotationWrappers.set(key, wrapper);
      activeKeys.add(key);
    }

    for (const [key, wrapper] of lineAnnotationWrappers) {
      if (activeKeys.has(key)) continue;
      lineAnnotationWrappers.delete(key);
      wrapper.remove();
    }

    // Wrappers that share a line show in this order, the composer last. Moving
    // one takes its focus, so the others move around the one that has it.
    const order = [...activeKeys].map((key) => lineAnnotationWrappers.get(key)!);
    if (transientAnnotationRow) order.push(transientAnnotationRow.wrapper);
    const focused = order.findIndex((wrapper) => wrapper.contains(document.activeElement));
    const fixed = focused === -1 ? order.length - 1 : focused;
    if (order[fixed]?.isConnected === false) host.append(order[fixed]);
    for (let index = fixed - 1; index >= 0; index -= 1) {
      if (!precedes(order[index]!, order[index + 1]!)) order[index + 1]!.before(order[index]!);
    }
    for (let index = fixed + 1; index < order.length; index += 1) {
      if (!precedes(order[index - 1]!, order[index]!)) order[index - 1]!.after(order[index]!);
    }
  }

  function precedes(a: Node, b: Node): boolean {
    return (
      a.parentNode === b.parentNode &&
      (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
    );
  }

  function clearLineAnnotationWrappers(): void {
    for (const wrapper of lineAnnotationWrappers.values()) {
      wrapper.remove();
    }
    lineAnnotationWrappers.clear();
  }

  function hasAnnotationSlot(slotName: string): boolean {
    const root = host?.shadowRoot;
    if (!root) return false;
    for (const slot of root.querySelectorAll<HTMLSlotElement>("slot")) {
      if (slot.name === slotName) return true;
    }
    return false;
  }

  function insertTransientAnnotationRow(annotation: DiffLineAnnotation<unknown>):
    | {
        content: HTMLElement;
        gutter: HTMLElement;
        insertedRows: TransientInsertedAnnotationRow[];
      }
    | undefined {
    const root = host?.shadowRoot;
    const pre = renderedDiffPre(root);
    if (!pre || !pierreDiff) return undefined;

    const split = pre.getAttribute("data-diff-type") === "split";
    const indexes = getPierreLineIndex(pierreDiff)(
      annotation.lineNumber,
      annotation.side as PierreSide,
    );
    if (!indexes) return undefined;

    const lineIndex = split ? indexes[1] : indexes[0];
    const target = renderedLinePair(pre, lineIndex, split, annotation.side as PierreSide);
    if (!target) return undefined;

    const insertedRows: TransientInsertedAnnotationRow[] = [];
    const adjustedColumns = new Map<HTMLElement, number>();
    const targets = transientAnnotationInsertionTargets(pre, target, split);
    // Pierre pairs the two columns' rows by this value. A hunk number past the
    // last one keeps the composer apart from a saved comment beside it.
    const annotationLine = `${fileHunks.length},${lineIndex}`;
    const slotName = annotationSlotName(annotation);
    let primaryRow: TransientInsertedAnnotationRow | undefined;
    for (const insertionTarget of targets) {
      const insertedRow = insertAnnotationRowAfter(
        insertionTarget,
        annotationLine,
        insertionTarget.content === target.content ? slotName : undefined,
      );
      if (!insertedRow) continue;
      insertedRows.push(insertedRow);
      if (insertionTarget.content === target.content) {
        primaryRow = insertedRow;
      }
      queueColumnSpanAdjustment(adjustedColumns, insertedRow.content.parentElement, 1);
      queueColumnSpanAdjustment(adjustedColumns, insertedRow.gutter.parentElement, 1);
    }
    applyColumnSpanAdjustments(adjustedColumns);
    primaryRow ??= insertedRows[0];
    if (!primaryRow) return undefined;
    return { ...primaryRow, insertedRows };
  }

  /** How many rows an element covers: a filler across from several added or
   * removed lines stands for all of them. */
  function rowSpan(element: Element): number {
    return element instanceof HTMLElement ? Number(element.dataset["bufferSize"] ?? 1) : 1;
  }

  function transientAnnotationInsertionTargets(
    pre: HTMLPreElement,
    target: RenderedLinePair,
    split: boolean,
  ): RenderedLinePair[] {
    if (!split) return [target];
    const targetContentColumn = target.content.parentElement;
    if (!targetContentColumn) return [target];
    let targetRow = 0;
    for (const child of targetContentColumn.children) {
      if (child === target.content) break;
      targetRow += rowSpan(child);
    }

    const targets: RenderedLinePair[] = [];
    for (const code of renderedCodeColumns(pre)) {
      const [gutter, content] = Array.from(code.children);
      if (!(gutter instanceof HTMLElement) || !(content instanceof HTMLElement)) continue;
      // The element that covers the same row on this side.
      let end = 0;
      const index = Array.from(content.children).findIndex(
        (child) => (end += rowSpan(child)) > targetRow,
      );
      const contentElement = content.children[index];
      const gutterElement = gutter.children[index];
      if (!(contentElement instanceof HTMLElement) || !(gutterElement instanceof HTMLElement)) {
        continue;
      }
      targets.push({
        content: contentElement,
        gutter: gutterElement,
        side: renderedPierreCodeSide(code),
      });
    }
    return targets.length > 0 ? targets : [target];
  }

  let transientRowsSized = false;

  /** Pierre fits its own annotation rows to the visible width and keeps the
   * split columns level, but only once it drew one itself. Ask it to do so for
   * the composer's rows as well. */
  function sizeTransientAnnotationRows(): void {
    const inserted = Boolean(transientAnnotationRow?.insertedRows?.length);
    if (wordWrap || (!inserted && !transientRowsSized)) return;
    transientRowsSized = inserted;
    const pre = renderedDiffPre();
    const { resizeManager } = (pierreDiff ?? {}) as unknown as { resizeManager?: ResizeManager };
    if (!pre || !resizeManager) return;
    resizeManager.setup(pre, {
      disableAnnotations: false,
      columnVariables: inserted || lineAnnotations.length > 0 ? "apply" : "measure",
    });
  }

  function insertAnnotationRowAfter(
    target: RenderedLinePair,
    annotationLine: string,
    slotName: string | undefined,
  ): TransientInsertedAnnotationRow | undefined {
    if (!target.content.parentElement || !target.gutter.parentElement) return undefined;
    const gutter = document.createElement("div");
    gutter.setAttribute("data-gutter-buffer", "annotation");
    gutter.setAttribute("data-buffer-size", "1");
    gutter.style.gridRow = "span 1";

    const content = document.createElement("div");
    content.setAttribute("data-line-annotation", annotationLine);
    const annotationContent = document.createElement("div");
    annotationContent.setAttribute("data-annotation-content", "");
    if (slotName) {
      const slot = document.createElement("slot");
      slot.name = slotName;
      annotationContent.appendChild(slot);
    }
    content.appendChild(annotationContent);

    target.gutter.after(gutter);
    target.content.after(content);
    return { content, gutter };
  }

  function queueColumnSpanAdjustment(
    adjustments: Map<HTMLElement, number>,
    column: Element | null,
    delta: number,
  ): void {
    if (!(column instanceof HTMLElement)) return;
    adjustments.set(column, (adjustments.get(column) ?? 0) + delta);
  }

  function applyColumnSpanAdjustments(adjustments: Map<HTMLElement, number>): void {
    for (const [column, delta] of adjustments) {
      const nextSpan = Math.max(1, currentGridRowSpan(column) + delta);
      column.style.setProperty("grid-row", `span ${nextSpan}`);
    }
  }

  function currentGridRowSpan(column: HTMLElement): number {
    const span = /^span\s+(\d+)/.exec(column.style.getPropertyValue("grid-row").trim());
    const rowSpan = span?.[1];
    if (rowSpan) return Number.parseInt(rowSpan, 10);
    return Math.max(1, column.children.length);
  }

  function annotationSlotName(annotation: DiffLineAnnotation<unknown>): string {
    return `annotation-${annotation.side}-${annotation.lineNumber}`;
  }

  function isHostInScrollViewport(): boolean {
    if (!host) return false;
    const root = host.closest(scrollViewportSelector);
    const hostRect = host.getBoundingClientRect();
    const rootRect = root?.getBoundingClientRect() ?? {
      top: 0,
      bottom: window.innerHeight,
    };
    return hostRect.bottom > rootRect.top && hostRect.top < rootRect.bottom;
  }

  function renderedDiffPre(root = host?.shadowRoot): HTMLPreElement | null {
    return root?.querySelector<HTMLPreElement>("pre[data-diff]") ?? null;
  }

  function expandedContextDebugRows(): Array<{
    altLine: string | null;
    line: string | null;
    text: string;
    type: string | null;
  }> {
    const root = host?.shadowRoot;
    if (!root) return [];
    return Array.from(
      root.querySelectorAll<HTMLElement>("[data-line-type='context-expanded'][data-line]"),
    )
      .slice(0, 12)
      .map((row) => ({
        altLine: row.getAttribute("data-alt-line"),
        line: row.getAttribute("data-line"),
        text: (row.textContent ?? "").trim().slice(0, 120),
        type: row.getAttribute("data-line-type"),
      }));
  }

  function removeStalePlaceholderPres(): void {
    const root = host?.shadowRoot;
    if (!root) return;
    for (const pre of root.querySelectorAll<HTMLPreElement>("pre:not([data-diff])")) {
      if (pre.childElementCount === 0 && !pre.textContent?.trim()) {
        pre.remove();
      }
    }
  }

  function refreshRenderedLineRows(pre: HTMLPreElement, split: boolean): void {
    const next = new Map<number, RenderedLinePair[]>();
    for (const code of renderedCodeColumns(pre)) {
      const side = split ? renderedPierreCodeSide(code) : undefined;
      const [gutter, content] = Array.from(code.children);
      if (!gutter || !content) continue;
      const contentRows = Array.from(content.children);
      const gutterRows = Array.from(gutter.children);
      for (let index = 0; index < contentRows.length; index += 1) {
        const contentElement = contentRows[index];
        const gutterElement = gutterRows[index];
        if (!(contentElement instanceof HTMLElement) || !(gutterElement instanceof HTMLElement)) {
          continue;
        }
        const lineIndex = parseRenderedLineIndex(contentElement, split);
        if (lineIndex == null) continue;
        const rows = next.get(lineIndex) ?? [];
        rows.push({ content: contentElement, gutter: gutterElement, side });
        next.set(lineIndex, rows);
      }
    }
    renderedLineRows = next;
  }

  function linePairMatchesSide(
    pair: RenderedLinePair,
    split: boolean,
    side: PierreSide | undefined,
  ): boolean {
    return !split || side == null || pair.side === side;
  }

  function renderedLinePair(
    pre: HTMLPreElement,
    targetIndex: number,
    split: boolean,
    side?: PierreSide,
  ): RenderedLinePair | undefined {
    const cached = renderedLineRows
      .get(targetIndex)
      ?.find((pair) => linePairMatchesSide(pair, split, side));
    if (cached) return cached;
    for (const code of renderedCodeColumns(pre)) {
      const codeSide = split ? renderedPierreCodeSide(code) : undefined;
      if (split && side != null && codeSide !== side) continue;
      const [gutter, content] = Array.from(code.children);
      if (!gutter || !content) continue;
      const gutterRows = Array.from(gutter.children);
      const contentChildren = Array.from(content.children);
      for (let index = 0; index < contentChildren.length; index += 1) {
        const contentElement = contentChildren[index];
        if (!(contentElement instanceof HTMLElement)) continue;
        const lineIndex = parseRenderedLineIndex(contentElement, split);
        if (lineIndex === targetIndex) {
          const gutterElement = gutterRows[index];
          if (gutterElement instanceof HTMLElement) {
            return { content: contentElement, gutter: gutterElement, side: codeSide };
          }
        }
        if ((lineIndex ?? 0) > targetIndex) return undefined;
      }
    }
    return undefined;
  }

  function applyHunkHeaderLabels(): void {
    const root = host?.shadowRoot;
    if (!root || !pierreFile) return;

    const labels = root.querySelectorAll<HTMLElement>(
      "[data-separator='line-info'] [data-unmodified-lines]",
    );
    let nextSeparatorHunkIndex = 0;
    for (const label of labels) {
      const separator = label.closest("[data-separator][data-expand-index]");
      let hunkIndex = Number(separator?.getAttribute("data-expand-index"));
      if (!Number.isFinite(hunkIndex)) {
        hunkIndex = nextRenderedSeparatorHunkIndex(pierreFile, nextSeparatorHunkIndex);
      }
      if (Number.isFinite(hunkIndex)) {
        nextSeparatorHunkIndex = Math.max(nextSeparatorHunkIndex, hunkIndex + 1);
      }
      if (!fullContext && hunkIndex === pierreFile.hunks.length) {
        label.textContent = "Show unmodified lines";
        continue;
      }
      const hunkHeader = Number.isFinite(hunkIndex)
        ? pierreFile.hunks[hunkIndex]?.hunkSpecs?.trim()
        : undefined;
      if (!hunkHeader) continue;

      const lineInfo = label.textContent?.trim() ?? "";
      if (lineInfo.startsWith(`${hunkHeader} - `)) continue;
      label.textContent =
        lineInfo && lineInfo !== hunkHeader ? `${hunkHeader} - ${lineInfo}` : hunkHeader;
    }
  }

  function configureExpandButtons(): void {
    const buttons = host?.shadowRoot?.querySelectorAll<HTMLElement>("[data-expand-button]") ?? [];
    for (const button of buttons) {
      button.tabIndex = 0;
      // This one has a text of its own.
      if (button.hasAttribute("data-expand-all-button")) continue;
      button.setAttribute("aria-label", expandLabel(expansionDirection(button)));
    }
    untrack(markGapBars);
  }

  function markLoadingGap(hunkIndex: number | undefined): void {
    loadingGap = hunkIndex;
    loadingLines = hunkIndex !== undefined;
    untrack(markGapBars);
  }

  /** The change after a bar of unmodified lines. A bar that cannot be opened
   * does not name it, so look at the line below. A split view has the same bars
   * in each column, and that line can be missing in one of them. */
  function gapIndexOf(label: HTMLElement, root: ShadowRoot): number | undefined {
    const separator = label.closest("[data-separator]");
    const index = separator?.getAttribute("data-expand-index");
    if (index != null) return Number(index);
    const column = separator?.parentElement;
    if (!separator || !column) return undefined;
    const bars = Array.from(root.querySelectorAll("[data-separator]"));
    const nth = bars.filter((bar) => bar.parentElement === column).indexOf(separator);
    for (const other of new Set(bars.map((bar) => bar.parentElement))) {
      const row = bars.filter((bar) => bar.parentElement === other)[nth]?.nextElementSibling;
      const newLine = Number(row?.getAttribute("data-diff-new-line") ?? Number.NaN);
      const oldLine = Number(row?.getAttribute("data-diff-old-line") ?? Number.NaN);
      const hunkIndex = fileHunks.findIndex(
        (hunk) =>
          (newLine >= hunk.new_start && newLine < hunk.new_start + hunk.new_count) ||
          (oldLine >= hunk.old_start && oldLine < hunk.old_start + hunk.old_count),
      );
      if (hunkIndex >= 0) return hunkIndex;
    }
    return undefined;
  }

  /** Says on each bar of unmodified lines that it is loading, or how many
   * annotations are on the lines behind it. */
  function markGapBars(): void {
    const root = host?.shadowRoot;
    const labels = root?.querySelectorAll<HTMLElement>("[data-unmodified-lines]");
    if (!root || !labels?.length) return;
    const hidden = new Map<number, number>();
    for (const { lineNumber, side } of lineAnnotations) {
      const gap = gapAt(lineNumber, side);
      if (!gap || (fullContextRendered && pierreDiff?.isLineRenderable(gap.newLine))) continue;
      hidden.set(gap.hunkIndex, (hidden.get(gap.hunkIndex) ?? 0) + 1);
    }
    for (const [index, label] of labels.entries()) {
      const hunkIndex = gapIndexOf(label, root);
      const count = hunkIndex === undefined ? undefined : hidden.get(hunkIndex);
      const text =
        loadingGap !== undefined && hunkIndex === loadingGap
          ? loadingLinesLabel
          : count
            ? hiddenAnnotationsLabel(count)
            : "";
      const buttons =
        label.closest("[data-separator]")?.querySelectorAll("[data-expand-button]") ?? [];
      const noteId = `kit-gap-note-${index}`;
      for (const button of buttons) {
        if (text) button.setAttribute("aria-describedby", noteId);
        else button.removeAttribute("aria-describedby");
      }
      let note = label.parentElement?.querySelector("[data-kit-gap-note]");
      if (!text) {
        note?.remove();
        continue;
      }
      if (!note) {
        note = document.createElement("span");
        note.setAttribute("data-kit-gap-note", "");
        // First, since a long heading or a narrow split view cuts the bar off.
        label.before(note);
      }
      note.id = noteId;
      note.textContent = text;
    }
  }

  function nextRenderedSeparatorHunkIndex(fileDiff: FileDiffMetadata, startIndex: number): number {
    let hunkIndex = startIndex;
    while (hunkIndex < fileDiff.hunks.length) {
      if ((fileDiff.hunks[hunkIndex]?.collapsedBefore ?? 0) > 0) return hunkIndex;
      hunkIndex += 1;
    }
    return Number.NaN;
  }
</script>

<!-- A press means the user has turned to the mouse, or to another part of the page. -->
<svelte:document onpointerdowncapture={() => (keyboardPlace = undefined)} />
<div class={["kit-pierre-diff", !matchesAppTheme && "kit-pierre-diff--explicit-theme", className]}>
  {#if header}
    <div class="kit-pierre-diff__header">
      {@render header()}
    </div>
  {/if}

  <div
    class={["kit-pierre-diff__shell", !rendered && "kit-pierre-diff__shell--loading"]}
    aria-busy={!rendered}
  >
    <diffs-container
      class={["kit-pierre-diff__container", !rendered && "kit-pierre-diff__container--pending"]}
      hidden={emptyTextualDiff}
      bind:this={host}
    ></diffs-container>
    {#if rendered && emptyTextualDiff}
      {#if empty}
        {@render empty()}
      {:else}
        <div class="kit-pierre-diff__empty">{emptyLabel}</div>
      {/if}
    {/if}
    {#if !rendered}
      <div class="kit-pierre-diff__loading">
        <Spinner size={18} label={loadingLabel} />
        <span aria-hidden="true">{loadingLabel}</span>
      </div>
    {/if}
  </div>

  <span class="kit-sr-only" role="status">{loadingLines ? loadingLinesLabel : ""}</span>

  {#if contextError}
    <div class="kit-pierre-diff__context-error" role="alert">
      {contextErrorPrefix}
      {contextError}
      <Button size="sm" onclick={retryFullContextLoad}>{retryLabel}</Button>
    </div>
  {/if}

  {#if footer}
    <div class="kit-pierre-diff__footer">
      {@render footer()}
    </div>
  {/if}
</div>

<style>
  .kit-pierre-diff {
    min-width: 100%;
    width: 100%;
    background: var(--bg-surface);
  }

  .kit-pierre-diff__shell {
    position: relative;
    min-width: 100%;
    width: 100%;
    background: var(--bg-surface);
  }

  .kit-pierre-diff--explicit-theme,
  .kit-pierre-diff--explicit-theme .kit-pierre-diff__shell {
    background: transparent;
  }

  .kit-pierre-diff__shell--loading {
    min-height: 96px;
  }

  .kit-pierre-diff__container {
    direction: ltr;
    text-align: left;
    min-width: 100%;
    width: 100%;
  }

  .kit-pierre-diff__container--pending {
    visibility: hidden;
  }

  .kit-pierre-diff__container:empty {
    min-height: 48px;
  }

  .kit-pierre-diff__empty {
    padding: var(--space-6);
    color: var(--diff-line-num, var(--text-muted));
    font-size: var(--font-size-sm);
    font-style: italic;
    text-align: center;
  }

  .kit-pierre-diff__loading {
    position: absolute;
    inset: 0;
    display: flex;
    min-height: 96px;
    align-items: center;
    justify-content: center;
    gap: var(--space-4);
    color: var(--text-muted);
    font-size: var(--font-size-sm);
    background: var(--bg-surface);
  }

  .kit-pierre-diff__context-error {
    position: sticky;
    bottom: 0;
    z-index: 2;
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-5);
    color: var(--accent-red);
    background: var(--bg-surface);
    border-top: var(--border-width) solid var(--diff-border, var(--border-muted));
    font-size: var(--font-size-xs);
  }
</style>

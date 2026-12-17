/**
 * Shared Playwright layout, contrast, geometry, hit-target, and scroll
 * invariant assertions exported via `@kenn-io/kit-ui/testing`.
 *
 * Uses minimal structural interfaces compatible with `@playwright/test` so
 * consuming apps do not incur duplicate Playwright dependencies.
 */

export interface BoundingBoxLike {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface HitTargetEvalArg {
  minPx: number;
  enforceTouch: boolean;
}

export interface AxeEvalArg {
  ruleIds: string[];
  include?: string;
  exclude?: string[];
}

export interface LocatorLike {
  boundingBox(): Promise<BoundingBoxLike | null>;
  evaluate<R>(pageFunction: (element: HTMLElement | SVGElement) => R | Promise<R>): Promise<R>;
  evaluate<R>(
    pageFunction: (element: HTMLElement | SVGElement, arg: HitTargetEvalArg) => R | Promise<R>,
    arg: HitTargetEvalArg,
  ): Promise<R>;
}

export interface PageLike {
  viewportSize(): { width: number; height: number } | null;
  setViewportSize(size: { width: number; height: number }): Promise<void>;
  addScriptTag(options: { content?: string; path?: string }): Promise<unknown>;
  evaluate<R>(pageFunction: () => R | Promise<R>): Promise<R>;
  evaluate<R>(pageFunction: (arg: boolean) => R | Promise<R>, arg: boolean): Promise<R>;
  evaluate<R>(pageFunction: (arg: AxeEvalArg) => R | Promise<R>, arg: AxeEvalArg): Promise<R>;
}

export interface OverflowOptions {
  /** Viewport widths to sweep on the same page. Defaults to [375, 760, 1440]. */
  viewports?: readonly number[];
  /** Viewport height used during the sweep. Defaults to 900. */
  height?: number;
  /** Toggle `.kit-type-touch` at or below this width. Defaults to 375. */
  touchAt?: number;
  /** Allowed sub-pixel rounding slack in pixels. Defaults to 0. */
  tolerancePx?: number;
}

export interface ThemeContrastOptions {
  /** Themes to verify in the same browser session. Defaults to ["light", "dark"]. */
  themes?: readonly ("light" | "dark")[];
  /** axe-core rule IDs to enforce. Defaults to ["color-contrast", "button-name", "label"]. */
  rules?: readonly string[];
  /** Optional CSS selector restricting the audit root. */
  include?: string;
  /** Optional CSS selectors excluded from the audit. */
  exclude?: readonly string[];
  /** Optional pre-loaded axe-core source string (falls back to dynamic import("axe-core")). */
  axeSource?: string;
}

export interface StableGeometryOptions {
  /** Maximum allowed shift in pixels on the checked axes. Defaults to 1. */
  maxDeltaPx?: number;
  /** Axes to check for movement. Defaults to "both". */
  axes?: "both" | "x" | "y";
}

export interface HitTargetOptions {
  /** Minimum width and height in CSS pixels when touch-target checking is enabled. Defaults to 40. */
  minTouchSizePx?: number;
  /** Enforce touch hit-area dimensions (defaults to true when `.kit-type-touch` is active). */
  checkTouchTarget?: boolean;
}

interface OverflowOffender {
  selector: string;
  right: number;
  clientWidth: number;
}

interface AxeNodeResult {
  target: string[];
  failureSummary?: string;
}

interface AxeViolation {
  id: string;
  help: string;
  nodes: AxeNodeResult[];
}

interface AxeResults {
  violations: AxeViolation[];
}

interface WindowWithAxe extends Window {
  axe?: {
    run(
      context: unknown,
      options: { runOnly: { type: "rule"; values: string[] } },
    ): Promise<AxeResults>;
  };
}

async function nextFrame(page: PageLike): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
  );
}

/**
 * Sweep a page across mobile, tablet, and desktop widths in one session and
 * fail if `document.documentElement.scrollWidth` exceeds `clientWidth`.
 */
export async function assertNoHorizontalOverflow(
  page: PageLike,
  options: OverflowOptions = {},
): Promise<void> {
  const viewports = options.viewports ?? [375, 760, 1440];
  const height = options.height ?? 900;
  const touchAt = options.touchAt ?? 375;
  const tolerancePx = options.tolerancePx ?? 0;

  const originalViewport = page.viewportSize();
  const hadTouchClass = await page.evaluate(() =>
    document.documentElement.classList.contains("kit-type-touch"),
  );

  try {
    for (const width of viewports) {
      await page.setViewportSize({ width, height });
      await page.evaluate((touch) => {
        document.documentElement.classList.toggle("kit-type-touch", touch);
      }, width <= touchAt);
      await nextFrame(page);

      const report = await page.evaluate(() => {
        const doc = document.documentElement;
        const scrollWidth = doc.scrollWidth;
        const clientWidth = doc.clientWidth;
        const offenders: OverflowOffender[] = [];
        if (scrollWidth > clientWidth) {
          for (const el of document.querySelectorAll("*")) {
            const rect = el.getBoundingClientRect();
            if (rect.width === 0 || rect.height === 0) continue;
            if (rect.right > clientWidth + 1) {
              const cls =
                typeof el.className === "string" && el.className.trim()
                  ? `.${el.className.trim().split(/\s+/).slice(0, 2).join(".")}`
                  : "";
              offenders.push({
                selector: `${el.tagName.toLowerCase()}${cls}`,
                right: Math.round(rect.right),
                clientWidth,
              });
            }
          }
          offenders.sort((a, b) => b.right - a.right);
        }
        return { scrollWidth, clientWidth, offenders: offenders.slice(0, 5) };
      });

      if (report.scrollWidth > report.clientWidth + tolerancePx) {
        const detail = report.offenders
          .map((o) => `${o.selector} (right=${o.right}px > ${o.clientWidth}px)`)
          .join(", ");
        throw new Error(
          `Horizontal overflow at ${width}px: scrollWidth=${report.scrollWidth}px > clientWidth=${report.clientWidth}px${detail ? ` — offenders: ${detail}` : ""}`,
        );
      }
    }
  } finally {
    await page.evaluate((restore) => {
      document.documentElement.classList.toggle("kit-type-touch", restore);
    }, hadTouchClass);
    if (originalViewport) {
      await page.setViewportSize(originalViewport);
    }
  }
}

async function ensureAxe(page: PageLike, axeSource?: string): Promise<void> {
  const alreadyLoaded = await page.evaluate(() => Boolean((window as WindowWithAxe).axe));
  if (alreadyLoaded) return;
  if (axeSource) {
    await page.addScriptTag({ content: axeSource });
    return;
  }
  const mod = (await import("axe-core")) as { source?: string; default?: { source?: string } };
  const source = mod.source ?? mod.default?.source;
  if (!source) {
    throw new Error(
      "assertThemeContrastAndNames could not load axe-core source; install axe-core or pass options.axeSource",
    );
  }
  await page.addScriptTag({ content: source });
}

/**
 * Run axe-core contrast and accessible-name rules across both light and dark
 * themes in the same browser session.
 */
export async function assertThemeContrastAndNames(
  page: PageLike,
  options: ThemeContrastOptions = {},
): Promise<void> {
  const themes = options.themes ?? ["light", "dark"];
  const rules = [...(options.rules ?? ["color-contrast", "button-name", "label"])];

  await ensureAxe(page, options.axeSource);
  const hadDark = await page.evaluate(() => document.documentElement.classList.contains("dark"));
  // Pause color/background transitions so flipping light <-> dark settles immediately
  // before axe measures computed colors.
  await page.evaluate(() => {
    const style = document.createElement("style");
    style.dataset["kitTestingNoTransition"] = "true";
    style.textContent = "*, *::before, *::after { transition: none !important; }";
    document.head.append(style);
  });
  const failures: string[] = [];

  try {
    for (const theme of themes) {
      await page.evaluate((dark) => {
        document.documentElement.classList.toggle("dark", dark);
      }, theme === "dark");
      await nextFrame(page);

      const violations = await page.evaluate(
        async ({
          ruleIds,
          include,
          exclude,
        }: {
          ruleIds: string[];
          include?: string;
          exclude?: string[];
        }) => {
          const axe = (window as WindowWithAxe).axe;
          if (!axe) throw new Error("axe-core was not injected");
          const context: { include?: string[][]; exclude?: string[][] } = {};
          if (include) context.include = [[include]];
          if (exclude && exclude.length > 0) context.exclude = exclude.map((s) => [s]);
          const root = Object.keys(context).length > 0 ? context : document;
          const res = await axe.run(root, { runOnly: { type: "rule", values: ruleIds } });
          return res.violations;
        },
        {
          ruleIds: rules,
          include: options.include,
          exclude: options.exclude ? [...options.exclude] : undefined,
        },
      );

      for (const v of violations) {
        for (const node of v.nodes) {
          failures.push(
            `[${theme}] ${v.id} (${node.target.join(" ")}): ${node.failureSummary ?? v.help}`,
          );
        }
      }
    }
  } finally {
    await page.evaluate((restore) => {
      document.documentElement.classList.toggle("dark", restore);
      document.querySelector('style[data-kit-testing-no-transition="true"]')?.remove();
    }, hadDark);
  }

  if (failures.length > 0) {
    throw new Error(`Accessibility violations:\n${failures.join("\n")}`);
  }
}

/**
 * Capture an element's bounding box before and immediately after an interactive
 * action (such as clicking a sort header or toggling a filter) and assert its
 * geometry does not jump — catches immediate `< 500ms` shifts browser CLS ignores.
 */
export async function assertStableGeometryAcrossAction(
  page: PageLike,
  target: LocatorLike,
  action: () => Promise<void>,
  options: StableGeometryOptions = {},
): Promise<void> {
  const maxDeltaPx = options.maxDeltaPx ?? 1;
  const axes = options.axes ?? "both";

  const before = await target.boundingBox();
  if (!before) {
    throw new Error("assertStableGeometryAcrossAction: target had no bounding box before action");
  }
  await action();
  await nextFrame(page);
  const after = await target.boundingBox();
  if (!after) {
    throw new Error("assertStableGeometryAcrossAction: target had no bounding box after action");
  }

  const dx = Math.abs(after.x - before.x);
  const dy = Math.abs(after.y - before.y);
  const xFailed = (axes === "both" || axes === "x") && dx > maxDeltaPx;
  const yFailed = (axes === "both" || axes === "y") && dy > maxDeltaPx;

  if (xFailed || yFailed) {
    throw new Error(
      `Geometry shifted across action (dx=${dx.toFixed(2)}px, dy=${dy.toFixed(2)}px, limit=${maxDeltaPx}px): before=(${before.x.toFixed(1)}, ${before.y.toFixed(1)}) after=(${after.x.toFixed(1)}, ${after.y.toFixed(1)})`,
    );
  }
}

/**
 * Verify each target is reachable via `document.elementFromPoint` at its center
 * (not occluded by a sticky header or overlay) and meets touch-target dimensions
 * when `.kit-type-touch` or `checkTouchTarget` is enabled.
 */
export async function assertHitTargetsReachable(
  page: PageLike,
  locators: readonly LocatorLike[],
  options: HitTargetOptions = {},
): Promise<void> {
  const minTouchSizePx = options.minTouchSizePx ?? 40;
  const checkTouch =
    options.checkTouchTarget ??
    (await page.evaluate(() => document.documentElement.classList.contains("kit-type-touch")));

  for (let i = 0; i < locators.length; i += 1) {
    const locator = locators[i]!;
    const result = await locator.evaluate(
      (el, { minPx, enforceTouch }) => {
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) {
          return { ok: false, reason: "element has zero bounding box" };
        }
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const hit = document.elementFromPoint(cx, cy);
        if (!hit || (!el.contains(hit) && !hit.contains(el))) {
          const hitDesc = hit ? `${hit.tagName.toLowerCase()}.${hit.className}` : "null";
          return {
            ok: false,
            reason: `center (${Math.round(cx)}, ${Math.round(cy)}) is occluded by ${hitDesc}`,
          };
        }
        if (enforceTouch) {
          const beforeStyle = getComputedStyle(el, "::before");
          const beforeW = parseFloat(beforeStyle.width) || 0;
          const beforeH = parseFloat(beforeStyle.height) || 0;
          const effW = Math.max(rect.width, beforeStyle.content !== "none" ? beforeW : 0);
          const effH = Math.max(rect.height, beforeStyle.content !== "none" ? beforeH : 0);
          if (effW < minPx || effH < minPx) {
            return {
              ok: false,
              reason: `touch hit area ${Math.round(effW)}x${Math.round(effH)}px is smaller than ${minPx}px`,
            };
          }
        }
        return { ok: true, reason: "" };
      },
      { minPx: minTouchSizePx, enforceTouch: checkTouch },
    );

    if (!result.ok) {
      throw new Error(`Hit target [${i}] failed: ${result.reason}`);
    }
  }
}

/**
 * Scroll a container to its bottom and assert its last item becomes visible
 * inside both the container and the viewport.
 */
export async function assertScrollContainerReachesEnd(
  page: PageLike,
  container: LocatorLike,
  lastItem: LocatorLike,
): Promise<void> {
  await container.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  await nextFrame(page);

  const containerBox = await container.boundingBox();
  const itemBox = await lastItem.boundingBox();
  const viewportHeight = await page.evaluate(() => window.innerHeight);

  if (!containerBox || !itemBox) {
    throw new Error("assertScrollContainerReachesEnd: container or lastItem has no bounding box");
  }

  const containerBottom = Math.min(containerBox.y + containerBox.height, viewportHeight);
  const itemTop = itemBox.y;
  const itemBottom = itemBox.y + itemBox.height;

  if (itemTop < containerBox.y - 1 || itemBottom > containerBottom + 1) {
    throw new Error(
      `Last item is clipped after scrolling to end: item=[${Math.round(itemTop)}..${Math.round(itemBottom)}]px outside visible container=[${Math.round(containerBox.y)}..${Math.round(containerBottom)}]px`,
    );
  }
}

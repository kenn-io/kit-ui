import { expect, test } from "@playwright/test";
import { gotoPage, setTheme } from "./helpers.js";

test.describe("pierre-dom helpers", () => {
  test("identifies rendered code columns and sides", async ({ page }) => {
    await gotoPage(page, "pierre-file-diff");
    const result = await page.evaluate(async () => {
      const { renderedCodeColumns, renderedCodeSide } =
        await import("/src/lib/utils/pierre-dom.ts");

      const explicitPre = document.createElement("pre");
      const left = document.createElement("code");
      left.setAttribute("data-deletions", "");
      const right = document.createElement("code");
      right.setAttribute("data-additions", "");
      const sep = document.createElement("div");
      explicitPre.append(left, sep, right);

      const positionalPre = document.createElement("pre");
      const first = document.createElement("code");
      const second = document.createElement("code");
      positionalPre.append(first, second);

      return {
        columnCount: renderedCodeColumns(explicitPre).length,
        explicitLeft: renderedCodeSide(left),
        explicitRight: renderedCodeSide(right),
        positionalFirst: renderedCodeSide(first),
        positionalSecond: renderedCodeSide(second),
      };
    });

    expect(result).toEqual({
      columnCount: 2,
      explicitLeft: "deletions",
      explicitRight: "additions",
      positionalFirst: "deletions",
      positionalSecond: "additions",
    });
  });
});

test.describe("PierreFileDiff component", () => {
  test.beforeEach(async ({ page }) => gotoPage(page, "pierre-file-diff"));
  for (const [scenario, atEnd] of [
    ["at EOF", true],
    ["with trailing context", false],
  ] as const) {
    test(`first-line edit ${scenario}`, async ({ page }) => {
      await page.evaluate(async (atEnd) => {
        const { mount } = await import("/node_modules/.vite/deps/svelte.js");
        const { default: PierreFileDiff } =
          await import("/src/lib/components/PierreFileDiff.svelte");
        const context = atEnd
          ? ["", "export default timeout;"]
          : ["", "export function delay() {", "  return timeout;"];
        const before = "const timeout = 100;";
        const after = "const timeout = 200;";
        const size = context.length + 1;
        const patch = [
          `@@ -1,${size} +1,${size} @@`,
          `-${before}`,
          `+${after}`,
          ...context.map((line) => ` ${line}`),
          "",
        ].join("\n");
        const tail = atEnd ? [] : ["}", "", "export default delay;"];
        const full = (first: string) => [first, ...context, ...tail, ""].join("\n");
        document.body.replaceChildren();
        mount(PierreFileDiff, {
          target: document.body,
          props: {
            file: { path: "delay.ts", patch },
            disableSyntaxHighlighting: true,
            loadFileContext: async () => ({ oldText: full(before), newText: full(after) }),
          },
        });
      }, atEnd);
      const container = page.locator("diffs-container");
      await expect(container).toContainText("const timeout = 200;");
      const expand = container.locator("[data-expand-button]");
      if (atEnd) {
        await expect(expand).toHaveCount(0);
        return;
      }
      await expect(container).toContainText("Show unmodified lines");
      await expand.first().click();
      await expect(container).toContainText("export default delay;");
    });
  }

  // Both patches change lines of one 19-line file, with Git's three context lines.
  for (const { scenario, hidden, changed, patch } of [
    {
      scenario: "above the first change",
      hidden: 1,
      changed: [5],
      patch: [
        "@@ -2,7 +2,7 @@",
        " // line 2",
        " // line 3",
        " // line 4",
        "-// line 5",
        "+// line 5 changed",
        " // line 6",
        " // line 7",
        " // line 8",
      ],
    },
    {
      scenario: "between changes 7 unchanged lines apart",
      hidden: 6,
      changed: [2, 10],
      patch: [
        "@@ -1,5 +1,5 @@",
        " // line 1",
        "-// line 2",
        "+// line 2 changed",
        " // line 3",
        " // line 4",
        " // line 5",
        "@@ -7,7 +7,7 @@",
        " // line 7",
        " // line 8",
        " // line 9",
        "-// line 10",
        "+// line 10 changed",
        " // line 11",
        " // line 12",
        " // line 13",
      ],
    },
  ]) {
    for (const viewMode of ["unified", "split"] as const) {
      test(`one hidden line ${scenario} expands in ${viewMode} view`, async ({ page }) => {
        await page.evaluate(
          async ({ viewMode, hidden, changed, patch }) => {
            const { mount } = await import("/node_modules/.vite/deps/svelte.js");
            const { default: PierreFileDiff } =
              await import("/src/lib/components/PierreFileDiff.svelte");
            const oldLines = Array.from({ length: 19 }, (_, i) => `// line ${i + 1}`);
            oldLines[hidden - 1] = "// hidden line";
            const newLines = oldLines.map((line, i) =>
              changed.includes(i + 1) ? `${line} changed` : line,
            );
            document.body.replaceChildren();
            mount(PierreFileDiff, {
              target: document.body,
              props: {
                file: { path: "total.go", patch: [...patch, ""].join("\n") },
                viewMode,
                disableSyntaxHighlighting: true,
                loadFileContext: async () => ({
                  oldText: [...oldLines, ""].join("\n"),
                  newText: [...newLines, ""].join("\n"),
                }),
              },
            });
          },
          { viewMode, hidden, changed, patch },
        );
        const container = page.locator("diffs-container");
        await expect(container).toContainText("changed");
        // The hidden line sits behind a control, not behind an empty numbered row.
        const rows = container.locator(`[data-line="${hidden}"]`);
        await expect(rows).toHaveCount(0);
        await container
          .locator(`[data-expand-index="${changed.length - 1}"] [data-expand-button]`)
          .first()
          .click();
        await expect(rows.first()).toHaveText("// hidden line");
      });
    }
  }

  test("renders unified and split code diffs, expands context on demand, and supports keyboard line selection", async ({
    page,
  }) => {
    const demo = page.getByTestId("pierre-file-diff-demo");
    const container = demo.locator("diffs-container");

    // Wait for Pierre shadow DOM to render the unified diff with line target attributes.
    const unifiedPre = container.locator('pre[data-diff][data-diff-type="single"]');
    await expect(unifiedPre).toBeVisible();
    await expect(
      container.locator('[data-diff-path="src/scheduler.ts"][data-diff-new-line="10"]').first(),
    ).toBeVisible();

    // Keyboard line selection updates the active range and reports selection state.
    const lineTarget = container
      .locator('[data-column-number][data-diff-new-line="10"] [data-kit-diff-line-number]')
      .first();
    await lineTarget.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByText("Lines 10–10")).toBeVisible();
    await expect(
      container.locator('[data-kit-diff-active-range-line][data-diff-new-line="10"]').first(),
    ).toBeVisible();

    // Clicking an expand separator fetches full context and renders expanded lines.
    const expandButton = container.locator("[data-expand-button]").first();
    await expect(expandButton).toBeVisible();
    await expandButton.click();
    await expect(container.locator('[data-line-type="context-expanded"]').first()).toBeVisible();
    await expect(container).toContainText("export interface Task");

    // Expanded unchanged lines are keyboard-focusable and selectable in unified view.
    const expandedUnifiedTarget = container
      .locator('[data-column-number][data-diff-new-line="1"] [data-kit-diff-line-number]')
      .first();
    await expect(expandedUnifiedTarget).toHaveAttribute("role", "button");
    await expect(expandedUnifiedTarget).toHaveAttribute("tabindex", "0");
    await expandedUnifiedTarget.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByText("Lines 1–1")).toBeVisible();

    // Switching to split view renders two side-by-side code columns and preserves
    // keyboard selection on expanded lines in both old and new columns.
    await page.getByRole("radio", { name: "Split" }).click();
    const splitPre = container.locator('pre[data-diff][data-diff-type="split"]');
    await expect(splitPre).toBeVisible();
    expect(await container.locator("pre[data-diff] > code").count()).toBe(2);

    const expandedSplitOldTarget = container
      .locator(
        'code[data-deletions] [data-column-number][data-diff-old-line="2"] [data-kit-diff-line-number]',
      )
      .first();
    const expandedSplitNewTarget = container
      .locator(
        'code[data-additions] [data-column-number][data-diff-new-line="2"] [data-kit-diff-line-number]',
      )
      .first();
    await expect(expandedSplitOldTarget).toHaveAttribute("role", "button");
    await expect(expandedSplitNewTarget).toHaveAttribute("role", "button");
    await expandedSplitOldTarget.focus();
    await page.keyboard.press("Space");
    await expect(page.getByText("Lines 2–2")).toBeVisible();

    // Theme switching updates Pierre's rendered surface background color.
    await setTheme(page, { dark: false });
    const lightBg = await splitPre.evaluate((el) => getComputedStyle(el).backgroundColor);
    await setTheme(page, { dark: true });
    const darkBg = await splitPre.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(lightBg).not.toBe(darkBg);
  });

  test("syntax prefetch preserves the trailing line count", async ({ page }) => {
    await page.evaluate(async () => {
      const { mount } = await import("/node_modules/.vite/deps/svelte.js");
      const { default: Fixture } =
        await import("/tests/browser/fixtures/PierreFileDiffContextFixture.svelte");
      document.body.replaceChildren();
      mount(Fixture, {
        target: document.body,
        props: { initialDisableSyntaxHighlighting: false, withSyntaxGap: true },
      });
      // A later syntax render can restore the count and hide a wrong initial label.
      const root = document.querySelector("diffs-container")?.shadowRoot;
      if (!root) throw new Error("Missing diff shadow root");
      new MutationObserver((records) => {
        for (const record of records) {
          if (
            Array.from(record.addedNodes).some(
              (node) => node.textContent === "Show unmodified lines",
            )
          ) {
            document.body.dataset["placeholder"] = "shown";
          }
        }
      }).observe(root, { childList: true, subtree: true });
    });
    await expect(page.locator("diffs-container [data-unmodified-lines]").last()).toHaveText(
      "12 unmodified lines",
    );
    await expect(page.locator("body")).not.toHaveAttribute("data-placeholder", "shown");
  });

  test("invalidates cached context on identity change and announces load errors with Retry", async ({
    page,
  }) => {
    await page.evaluate(async () => {
      const { mount } = await import("/node_modules/.vite/deps/svelte.js");
      const { default: Fixture } =
        await import("/tests/browser/fixtures/PierreFileDiffContextFixture.svelte");
      document.body.replaceChildren();
      mount(Fixture, { target: document.body });
    });

    const fixture = page.getByTestId("context-fixture");
    const container = fixture.locator("diffs-container");
    const loadCalls = page.getByTestId("load-calls");

    // Diff without a syntax-state gap renders immediately without eager context loading.
    await expect(container.locator('pre[data-diff][data-diff-type="single"]')).toBeVisible();
    await expect(loadCalls).toHaveText("0");

    // Toggling loadFileContext after initial render adds and removes expansion controls.
    await expect(container.locator("[data-expand-button]").first()).toBeVisible();
    await page.getByRole("button", { name: "Toggle loader" }).click();
    await expect(container.locator("[data-expand-button]")).toHaveCount(0);
    await page.getByRole("button", { name: "Toggle loader" }).click();
    await expect(container.locator("[data-expand-button]").first()).toBeVisible();

    // Manual expansion still loads full context for commit-a.
    await container.locator("[data-expand-button]").first().click();
    await expect(loadCalls).toHaveText("1");
    await expect(container).toContainText("// commit-a-line-1");

    // Switching contextPrefetchIdentity with identical path/patch invalidates cached context.
    await page.getByRole("button", { name: "Switch to commit-b" }).click();
    await expect(container.locator("[data-expand-button]").first()).toBeVisible();
    await container.locator("[data-expand-button]").first().click();
    await expect(loadCalls).toHaveText("2");
    await expect(container).toContainText("// commit-b-line-1");
    await expect(container).not.toContainText("// commit-a-line-1");

    // Context loading failures are announced via role="alert" and Retry replays the expansion.
    await page.getByRole("button", { name: "Switch to failing commit" }).click();
    await container.locator("[data-expand-button]").first().click();
    const alert = fixture.getByRole("alert");
    await expect(alert).toBeVisible();
    await expect(alert).toContainText("context fetch failed");
    await alert.getByRole("button", { name: "Retry" }).click();
    await expect(alert).toHaveCount(0);
    await expect(container).toContainText("// commit-err-line-1");
  });

  test("renders available patch after background syntax-context failure and retries on activation", async ({
    page,
  }) => {
    await page.evaluate(async () => {
      const { mount } = await import("/node_modules/.vite/deps/svelte.js");
      const { default: Fixture } =
        await import("/tests/browser/fixtures/PierreFileDiffContextFixture.svelte");
      document.body.replaceChildren();
      mount(Fixture, {
        target: document.body,
        props: {
          initialActive: false,
          initialDisableSyntaxHighlighting: false,
          failFirstLoadOnly: true,
          useVirtualizer: true,
          withSyntaxGap: true,
        },
      });
    });

    const fixture = page.getByTestId("context-fixture");
    const container = fixture.locator("diffs-container");
    const loadCalls = page.getByTestId("load-calls");

    // Background prefetch fails once, releasing rendering so the patch is shown instead of staying loading.
    await expect(loadCalls).toHaveText("1");
    await expect(container.locator('pre[data-diff][data-diff-type="single"]')).toBeVisible();
    await expect(fixture.locator(".kit-pierre-diff__loading")).toHaveCount(0);

    // Activating the viewer retries syntax-context loading in the foreground and succeeds.
    await page.getByRole("button", { name: "Activate viewer" }).click();
    await expect(loadCalls).toHaveText("2");
    await expect(container.locator('pre[data-diff][data-diff-type="single"]')).toBeVisible();
  });

  for (const viewMode of ["unified", "split"] as const) {
    test(`a jump in a long ${viewMode} diff does work only for the rows it draws`, async ({
      page,
    }) => {
      // Line 2 of the old file goes, so every later line is one lower in the new.
      // The jump stops in the middle, with undrawn lines above and below.
      const lines = Array.from({ length: 300 }, (_, i) => `${i === 1 ? "-" : " "}line ${i + 1}`);
      const patch = `--- a/big.txt\n+++ b/big.txt\n@@ -1,300 +1,299 @@\n${lines.join("\n")}\n`;
      const work = await page.evaluateHandle(
        async ([patch, viewMode]) => {
          const { mountWindowedDiff } =
            await import("/tests/browser/fixtures/mount-windowed-diff.ts");
          return mountWindowedDiff(patch, viewMode);
        },
        [patch, viewMode] as const,
      );
      const area = page.locator("#windowed-diff");
      const rows = area.locator("[data-line]");
      const target = rows.filter({ hasText: /^line 130\s*$/ });
      await expect(rows.first()).toBeVisible();
      await expect(target).toHaveCount(0);

      await work.evaluate((work) => (work.indexReads = 0));
      await area.evaluate((el) => (el.scrollTop = el.scrollHeight * (125 / 300)));
      await expect(target.first()).toBeVisible();
      await expect(rows.filter({ hasText: /^line 290\s*$/ })).toHaveCount(0);

      const reads = await work.evaluate((work) => work.indexReads);
      const drawn = await rows.count();
      expect(reads).toBeLessThan(drawn * 10);

      // The drawn rows still carry both sides' line numbers.
      const numbers = await target.evaluateAll((rows) =>
        rows.map((row) => [
          row.getAttribute("data-diff-old-line"),
          row.getAttribute("data-diff-new-line"),
        ]),
      );
      expect(numbers).toEqual(
        viewMode === "unified"
          ? [["130", "129"]]
          : [
              ["130", null],
              [null, "129"],
            ],
      );
    });
  }

  test("scrollToLine and scrollToHunk use instant scrolling when reduced motion is enabled", async ({
    page,
  }) => {
    const handle = await page.evaluateHandle(async () => {
      const { mount } = await import("/node_modules/.vite/deps/svelte.js");
      const { default: PierreFileDiff } = await import("/src/lib/components/PierreFileDiff.svelte");
      document.body.replaceChildren();
      return mount(PierreFileDiff, {
        target: document.body,
        props: {
          file: {
            path: "demo.ts",
            patch: "@@ -1,2 +1,2 @@\n-const a = 1;\n+const a = 2;\n export { a };\n",
          },
          disableSyntaxHighlighting: true,
        },
      });
    });
    await expect(page.locator("diffs-container pre[data-diff]")).toBeVisible();

    for (const [reducedMotion, expected] of [
      ["reduce", "instant"],
      ["no-preference", "smooth"],
    ] as const) {
      await page.emulateMedia({ reducedMotion });
      const recorded = await handle.evaluate((diff) => {
        const behaviors: (ScrollBehavior | undefined)[] = [];
        const original = Object.getOwnPropertyDescriptor(Element.prototype, "scrollIntoView")!
          .value as (this: Element, arg?: boolean | ScrollIntoViewOptions) => void;
        Element.prototype.scrollIntoView = function (arg?: boolean | ScrollIntoViewOptions) {
          if (typeof arg === "object" && arg !== null) behaviors.push(arg.behavior);
          return original.call(this, arg);
        };
        try {
          const okLine = diff.scrollToLine(1, "additions");
          const okHunk = diff.scrollToHunk(0);
          return { okLine, okHunk, behaviors };
        } finally {
          Element.prototype.scrollIntoView = original;
        }
      });

      expect(recorded.okLine, reducedMotion).toBe(true);
      expect(recorded.okHunk, reducedMotion).toBe(true);
      expect(recorded.behaviors, reducedMotion).toEqual([expected, expected]);
    }
  });
});

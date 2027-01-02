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
    });
    const lastBar = page.locator("diffs-container [data-unmodified-lines]").last();
    await expect(lastBar).toHaveText("12 unmodified lines");
    // Once full context has rendered, subsequent updates must not overwrite the count with the sparse placeholder.
    await page.evaluate(() => {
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
    await setTheme(page, { dark: true });
    await expect(lastBar).toHaveText("12 unmodified lines");
    await expect(page.locator("body")).not.toHaveAttribute("data-placeholder", "shown");
  });

  test("mismatched loaded file contents keep the patch visible and recover on Retry", async ({
    page,
  }) => {
    await page.evaluate(async () => {
      const { mount } = await import("/node_modules/.vite/deps/svelte.js");
      const { default: PierreFileDiff } = await import("/src/lib/components/PierreFileDiff.svelte");
      const patch = [
        "diff --git a/src/drift.ts b/src/drift.ts",
        "--- a/src/drift.ts",
        "+++ b/src/drift.ts",
        "@@ -4,3 +4,3 @@",
        " const a = 1;",
        "-const b = 2;",
        "+const b = 3;",
        " const c = 4;",
        "",
      ].join("\n");
      let attempt = 0;
      document.body.replaceChildren();
      mount(PierreFileDiff, {
        target: document.body,
        props: {
          file: { path: "src/drift.ts", patch },
          disableSyntaxHighlighting: true,
          loadFileContext: async () => {
            attempt += 1;
            if (attempt === 1) {
              return {
                oldText: "// completely different file\n",
                newText: "// completely different file\n",
              };
            }
            return {
              oldText:
                "// line 1\n// line 2\n// line 3\nconst a = 1;\nconst b = 2;\nconst c = 4;\n",
              newText:
                "// line 1\n// line 2\n// line 3\nconst a = 1;\nconst b = 3;\nconst c = 4;\n",
            };
          },
        },
      });
    });

    const container = page.locator("diffs-container");
    await expect(container).toContainText("const b = 3;");
    await container.locator("[data-expand-button]").first().click();

    // Patch stays visible instead of going blank, and Retry recovers once matching contents return.
    const alert = page.getByRole("alert");
    await expect(alert).toBeVisible();
    await expect(
      container.locator("[data-line]").filter({ hasText: "const b = 3;" }).first(),
    ).toBeVisible();
    await alert.getByRole("button", { name: "Retry" }).click();
    await expect(alert).toHaveCount(0);
    await expect(container).toContainText("// line 1");
  });

  test("patch stays visible while syntax prefetch is pending, and Markdown fences never prefetch", async ({
    page,
  }) => {
    const patch = [
      "diff --git a/src/template.ts b/src/template.ts",
      "--- a/src/template.ts",
      "+++ b/src/template.ts",
      "@@ -10,3 +10,4 @@",
      " const html = `",
      "+  <span>new</span>",
      "   <div>",
      "@@ -20,2 +21,2 @@",
      "-const oldTail = 1;",
      "+const newTail = 2;",
      " export default html;",
      "",
    ].join("\n");

    const oldLines = Array.from({ length: 22 }, (_, i) => `// line ${i + 1}`);
    oldLines[9] = "const html = `";
    oldLines[10] = "  <div>";
    oldLines[11] = "  </div>`;";
    oldLines[19] = "const oldTail = 1;";
    oldLines[20] = "export default html;";
    const newLines = [...oldLines];
    newLines.splice(10, 0, "  <span>new</span>");
    newLines[20] = "const newTail = 2;";

    await page.evaluate(
      async ({ patch, oldText, newText }) => {
        const { mount } = await import("/node_modules/.vite/deps/svelte.js");
        const { default: PierreFileDiff } =
          await import("/src/lib/components/PierreFileDiff.svelte");
        let resolveLoad!: (value: { oldText: string; newText: string }) => void;
        let loadStarts = 0;
        const win = window as unknown as {
          __pendingSyntaxPrefetch?: {
            getStarts: () => number;
            finish: () => void;
          };
        };
        win.__pendingSyntaxPrefetch = {
          getStarts: () => loadStarts,
          finish: () => resolveLoad({ oldText, newText }),
        };
        document.body.replaceChildren();
        mount(PierreFileDiff, {
          target: document.body,
          props: {
            file: { path: "src/template.ts", patch },
            disableSyntaxHighlighting: false,
            workerPool: null,
            loadFileContext: () => {
              loadStarts += 1;
              return new Promise((resolve) => {
                resolveLoad = resolve;
              });
            },
          },
        });
      },
      { patch, oldText: `${oldLines.join("\n")}\n`, newText: `${newLines.join("\n")}\n` },
    );

    await expect
      .poll(() =>
        page.evaluate(() =>
          (
            window as unknown as { __pendingSyntaxPrefetch?: { getStarts: () => number } }
          ).__pendingSyntaxPrefetch?.getStarts(),
        ),
      )
      .toBe(1);

    const container = page.locator("diffs-container");
    await expect(
      container.locator("[data-line]").filter({ hasText: "<span>new</span>" }).first(),
    ).toBeVisible();
    await expect(page.locator(".kit-pierre-diff__loading")).toHaveCount(0);

    await page.evaluate(() =>
      (
        window as unknown as { __pendingSyntaxPrefetch?: { finish: () => void } }
      ).__pendingSyntaxPrefetch?.finish(),
    );
    await container.locator("[data-expand-button]").first().click();
    await expect(container).toContainText("// line 1");

    // Markdown fences with triple backticks must not start syntax prefetch at all.
    await page.evaluate(async () => {
      const { mount } = await import("/node_modules/.vite/deps/svelte.js");
      const { default: PierreFileDiff } = await import("/src/lib/components/PierreFileDiff.svelte");
      const mdPatch = [
        "diff --git a/README.md b/README.md",
        "--- a/README.md",
        "+++ a/README.md",
        "@@ -2,3 +2,4 @@",
        " ```ts",
        "-const a = 1;",
        "+const a = 2;",
        " const b = 3;",
        "@@ -20,2 +21,2 @@",
        " ```",
        "-old note",
        "+new note",
        "",
      ].join("\n");
      const win = window as unknown as { __markdownPrefetchCalls?: number };
      win.__markdownPrefetchCalls = 0;
      document.body.replaceChildren();
      mount(PierreFileDiff, {
        target: document.body,
        props: {
          file: { path: "README.md", patch: mdPatch },
          disableSyntaxHighlighting: false,
          workerPool: null,
          loadFileContext: async () => {
            win.__markdownPrefetchCalls = (win.__markdownPrefetchCalls ?? 0) + 1;
            return { oldText: "", newText: "" };
          },
        },
      });
    });
    await expect(container).toContainText("const a = 2;");
    const markdownLoads = await page.evaluate(
      () =>
        new Promise<number>((resolve) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() =>
              resolve(
                (window as unknown as { __markdownPrefetchCalls?: number })
                  .__markdownPrefetchCalls ?? -1,
              ),
            ),
          ),
        ),
    );
    expect(markdownLoads).toBe(0);
  });

  test("failed context load keeps the alert and Retry visible in a long diff", async ({ page }) => {
    await page.evaluate(async () => {
      const { mount } = await import("/node_modules/.vite/deps/svelte.js");
      const { default: PierreFileDiff } = await import("/src/lib/components/PierreFileDiff.svelte");
      const body = Array.from({ length: 180 }, (_, index) =>
        index === 0
          ? "-const first = 0;\n+const first = 1;"
          : ` const line${index + 1} = ${index};`,
      ).join("\n");
      const patch = [
        "diff --git a/src/long.ts b/src/long.ts",
        "--- a/src/long.ts",
        "+++ b/src/long.ts",
        "@@ -10,180 +10,180 @@",
        body,
        "",
      ].join("\n");
      document.body.replaceChildren();
      mount(PierreFileDiff, {
        target: document.body,
        props: {
          file: { path: "src/long.ts", patch },
          disableSyntaxHighlighting: true,
          loadFileContext: async () => {
            throw new Error("network unavailable");
          },
        },
      });
    });

    const container = page.locator("diffs-container");
    await expect(container).toContainText("const first = 1;");
    await container.locator("[data-expand-button]").first().click();

    const alert = page.getByRole("alert");
    await expect(alert).toBeVisible();
    await expect(alert).toBeInViewport();
    await expect(alert.getByRole("button", { name: "Retry" })).toBeInViewport();
  });

  test("virtualized scrollToLine and scrollToHunk jump to unrendered rows", async ({ page }) => {
    const hunkOne = Array.from({ length: 120 }, (_, i) =>
      i === 0 ? "-old first\n+new first" : ` line ${i + 1}`,
    );
    const hunkTwo = Array.from({ length: 120 }, (_, i) =>
      i === 80 ? "-old target 221\n+new target 221" : ` second ${i + 141}`,
    );
    const patch = [
      "diff --git a/big.txt b/big.txt",
      "--- a/big.txt",
      "+++ b/big.txt",
      "@@ -1,120 +1,120 @@",
      ...hunkOne,
      "@@ -141,120 +141,120 @@",
      ...hunkTwo,
      "",
    ].join("\n");

    const handle = await page.evaluateHandle(async (patch) => {
      const { mountWindowedDiff } = await import("/tests/browser/fixtures/mount-windowed-diff.ts");
      return mountWindowedDiff(patch, "unified");
    }, patch);

    const area = page.locator("#windowed-diff");
    await expect(area.locator("[data-line]").first()).toBeVisible();
    await expect(area.locator('[data-diff-new-line="221"]')).toHaveCount(0);

    const lineInScroller = (newLine: number) =>
      area.evaluate((scroller, line) => {
        const host = scroller.querySelector("diffs-container");
        const row = host?.shadowRoot?.querySelector(`[data-diff-new-line="${line}"]`);
        if (!row) return false;
        const box = scroller.getBoundingClientRect();
        const rect = row.getBoundingClientRect();
        return rect.bottom > box.top && rect.top < box.bottom;
      }, newLine);

    const jumpLine = await handle.evaluate((diff) => ({
      missing: diff.scrollToLine(99999, "additions", "instant"),
      found: diff.scrollToLine(221, "additions", "instant"),
    }));
    expect(jumpLine.missing).toBe(false);
    expect(jumpLine.found).toBe(true);
    await expect.poll(() => lineInScroller(221)).toBe(true);

    const jumpHunk0 = await handle.evaluate((diff) => diff.scrollToHunk(0, "instant"));
    expect(jumpHunk0).toBe(true);
    await expect.poll(() => lineInScroller(1)).toBe(true);

    const jumpHunk1 = await handle.evaluate((diff) => diff.scrollToHunk(1, "instant"));
    expect(jumpHunk1).toBe(true);
    await expect.poll(() => lineInScroller(141)).toBe(true);
  });

  test("explicit themeType overrides keep readable contrast against an opposite app theme", async ({
    page,
  }) => {
    const contrast = async (themeType: "dark" | "light", appDark: boolean) => {
      await setTheme(page, { dark: appDark });
      await page.evaluate(async (themeType) => {
        const { mount } = await import("/node_modules/.vite/deps/svelte.js");
        const { default: PierreFileDiff } =
          await import("/src/lib/components/PierreFileDiff.svelte");
        const patch = [
          "diff --git a/src/theme.ts b/src/theme.ts",
          "--- a/src/theme.ts",
          "+++ b/src/theme.ts",
          "@@ -1,2 +1,2 @@",
          "-const mode = 'old';",
          "+const mode = 'new';",
          " export default mode;",
          "",
        ].join("\n");
        document.body.replaceChildren();
        mount(PierreFileDiff, {
          target: document.body,
          props: {
            file: { path: "src/theme.ts", patch },
            themeType,
            disableSyntaxHighlighting: true,
          },
        });
      }, themeType);

      const pre = page.locator("diffs-container pre[data-diff]");
      await expect(pre).toBeVisible();
      return pre.evaluate((el) => {
        const parseRgb = (value: string): [number, number, number] => {
          const match = value.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
          if (!match) throw new Error(`Unexpected color: ${value}`);
          return [Number(match[1]), Number(match[2]), Number(match[3])];
        };
        const lum = ([r, g, b]: [number, number, number]) => {
          const toLinear = (c: number) => {
            const s = c / 255;
            return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
          };
          return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
        };
        const cs = getComputedStyle(el);
        const fgLum = lum(parseRgb(cs.color));
        const bgLum = lum(parseRgb(cs.backgroundColor));
        const ratio = (Math.max(fgLum, bgLum) + 0.05) / (Math.min(fgLum, bgLum) + 0.05);
        return { ratio, bgLum };
      });
    };

    // Dark diff in light app has dark background and >= 4.5 contrast.
    const darkInLight = await contrast("dark", false);
    expect(darkInLight.bgLum).toBeLessThan(0.15);
    expect(darkInLight.ratio).toBeGreaterThanOrEqual(4.5);

    // Light diff in dark app has light background and >= 4.5 contrast.
    const lightInDark = await contrast("light", true);
    expect(lightInDark.bgLum).toBeGreaterThan(0.6);
    expect(lightInDark.ratio).toBeGreaterThanOrEqual(4.5);
  });

  test("toggling disableSyntaxHighlighting after mount switches between plain and highlighted tokens", async ({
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
          initialDisableSyntaxHighlighting: true,
          initialHasLoader: false,
          useVirtualizer: true,
        },
      });
    });

    const container = page.locator("diffs-container");
    await expect(container.locator("pre[data-diff]")).toBeVisible();
    await expect(container.locator("[data-line] span[style]")).toHaveCount(0);

    const toggle = page.getByRole("button", { name: "Toggle syntax highlighting" });
    await toggle.click();
    await expect
      .poll(() => container.locator("[data-line] span[style]").count(), { timeout: 15_000 })
      .toBeGreaterThan(0);

    await toggle.click();
    await expect(container.locator("[data-line] span[style]")).toHaveCount(0);
  });

  test("code and diff views stay left-to-right inside an RTL container", async ({ page }) => {
    await page.evaluate(async () => {
      const { mount } = await import("/node_modules/.vite/deps/svelte.js");
      const { default: PierreFileDiff } = await import("/src/lib/components/PierreFileDiff.svelte");
      const { default: CodeBlock } = await import("/src/lib/components/CodeBlock.svelte");
      const { default: CopyCommand } = await import("/src/lib/components/CopyCommand.svelte");
      const { default: Markdown } = await import("/src/lib/components/Markdown.svelte");
      const { default: MarkdownDiff } = await import("/src/lib/components/MarkdownDiff.svelte");

      const wrapper = document.createElement("div");
      wrapper.dir = "rtl";
      const slots = ["diff", "code", "cmd", "md", "mddiff"].map((id) => {
        const el = document.createElement("section");
        el.dataset["testid"] = `rtl-${id}`;
        wrapper.append(el);
        return el;
      });
      document.body.replaceChildren(wrapper);

      mount(PierreFileDiff, {
        target: slots[0]!,
        props: {
          file: { path: "src/rtl.ts", patch: "@@ -1,1 +1,1 @@\n-const a = 1;\n+const a = 2;\n" },
          disableSyntaxHighlighting: true,
        },
      });
      mount(CodeBlock, {
        target: slots[1]!,
        props: { code: "const x = 1;", language: "ts" },
      });
      mount(CopyCommand, {
        target: slots[2]!,
        props: { command: "git status --short" },
      });
      mount(Markdown, {
        target: slots[3]!,
        props: { source: "Inline `a / b` and:\n\n```ts\nconst y = 2;\n```" },
      });
      mount(MarkdownDiff, {
        target: slots[4]!,
        props: {
          source: {
            before: "Inline `a / b`\n\n```ts\nconst z = 1;\n```",
            after: "Inline `a / c`\n\n```ts\nconst z = 2;\n```",
          },
        },
      });
    });

    await expect(
      page.getByTestId("rtl-diff").locator("diffs-container pre[data-diff]"),
    ).toBeVisible();
    await expect(page.getByTestId("rtl-md").locator("pre")).toBeVisible();
    await expect(page.getByTestId("rtl-mddiff").locator("pre").first()).toBeVisible();

    const directions = await page.evaluate(() => {
      const dir = (el: Element | null | undefined) => (el ? getComputedStyle(el).direction : null);
      const diffPre = document
        .querySelector('[data-testid="rtl-diff"] diffs-container')
        ?.shadowRoot?.querySelector("pre[data-diff]");
      return {
        diff: dir(diffPre),
        codeBlock: dir(document.querySelector('[data-testid="rtl-code"] .kit-code-block__body')),
        copyCommand: dir(document.querySelector('[data-testid="rtl-cmd"] .kit-copy-command__text')),
        markdownPre: dir(document.querySelector('[data-testid="rtl-md"] pre')),
        markdownInlineCode: dir(document.querySelector('[data-testid="rtl-md"] p code')),
        markdownDiffPre: dir(document.querySelector('[data-testid="rtl-mddiff"] pre')),
        markdownDiffInlineCode: dir(document.querySelector('[data-testid="rtl-mddiff"] p code')),
      };
    });
    expect(directions).toEqual({
      diff: "ltr",
      codeBlock: "ltr",
      copyCommand: "ltr",
      markdownPre: "ltr",
      markdownInlineCode: "ltr",
      markdownDiffPre: "ltr",
      markdownDiffInlineCode: "ltr",
    });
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

  test("inactive virtualized full-context render error stops background loop and retries on activation", async ({
    page,
  }) => {
    await page.evaluate(async () => {
      const { failNextFullContextRenderOnce } =
        await import("/tests/browser/fixtures/fail-pierre-full-context-render.ts");
      const { mount } = await import("/node_modules/.vite/deps/svelte.js");
      const { default: Fixture } =
        await import("/tests/browser/fixtures/PierreFileDiffContextFixture.svelte");
      failNextFullContextRenderOnce(
        "virtualized",
        "simulated virtualized full-context render failure",
      );
      document.body.replaceChildren();
      mount(Fixture, {
        target: document.body,
        props: {
          initialActive: false,
          initialDisableSyntaxHighlighting: false,
          useVirtualizer: true,
          withSyntaxGap: true,
        },
      });
    });

    const fixture = page.getByTestId("context-fixture");
    const container = fixture.locator("diffs-container");
    const loadCalls = page.getByTestId("load-calls");

    // Background render error falls back to the patch without looping or raising a foreground alert.
    await expect(loadCalls).toHaveText("1");
    await expect(container.locator('pre[data-diff][data-diff-type="single"]')).toBeVisible();
    await expect(fixture.locator(".kit-pierre-diff__loading")).toHaveCount(0);
    await expect(fixture.getByRole("alert")).toHaveCount(0);
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    await expect(loadCalls).toHaveText("1");

    // Activating the viewer retries once in the foreground and succeeds.
    await page.getByRole("button", { name: "Activate viewer" }).click();
    await expect(loadCalls).toHaveText("2");
    await container.locator("[data-expand-button]").first().click();
    await expect(container).toContainText("// commit-a-line-1");
    await expect(loadCalls).toHaveText("2");

    // Switching files resets recovery state and prefetches the new identity.
    await page.getByRole("button", { name: "Switch to commit-b" }).click();
    await expect(loadCalls).toHaveText("3");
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
});

import { expect, test } from "@playwright/test";
import { gotoPage, setTheme } from "./helpers.js";

test.describe("DiffViewer & PierreDiffViewer", () => {
  test.beforeEach(async ({ page }) => gotoPage(page, "diff-viewer"));

  test("renders multi-file shell, directory grouping, bulk-deleted auto-collapse, and stepping", async ({
    page,
  }) => {
    const demo = page.getByTestId("diff-viewer-demo");
    const viewer = demo.locator(".kit-diff-viewer");

    // Sidebar file tree is an accessible navigation landmark.
    const treeNav = demo.getByRole("navigation", { name: "Changed files" });
    await expect(treeNav).toBeVisible();

    // Toolbar shows custom metadata, viewed progress, and layout toggle; Wrap is hidden on Rendered view.
    await expect(demo.getByText("Ready")).toBeVisible();
    await expect(demo.locator("[data-kit-diff-progress]")).toHaveText("0 / 8 viewed");
    await expect(demo.getByRole("radio", { name: "Unified" })).toBeVisible();
    await expect(demo.getByRole("radio", { name: "Split" })).toBeVisible();
    await expect(demo.getByRole("switch", { name: "Wrap" })).toHaveCount(0);

    // Default active file is the first non-deleted file in Rendered mode with frontmatter strip.
    await expect(demo.locator('[data-kit-diff-active-file="docs/release-notes.md"]')).toBeVisible();
    await expect(demo.locator(".kit-markdown-diff__surface--unified")).toBeVisible();
    await expect(demo.getByRole("region", { name: "Frontmatter changes" })).toBeVisible();

    // Bulk-deleted changelog.d directory (5 files) starts collapsed by default.
    const deletedGroup = demo.locator('[data-kit-diff-group="del:changelog.d"]');
    const deletedGroupToggle = deletedGroup.locator(".kit-diff-tree__group-toggle");
    await expect(deletedGroupToggle).toHaveAttribute("aria-expanded", "false");
    await expect(deletedGroup.locator(".kit-diff-tree__list")).toHaveCount(0);

    // Stepping changes starts at the leading frontmatter change, then steps into MarkdownDiff blocks.
    await demo.getByRole("button", { name: "Next change in docs/release-notes.md" }).click();
    await expect(demo.locator('[data-kit-diff-frontmatter-active="true"]')).toBeVisible();

    await demo.getByRole("button", { name: "Next change in docs/release-notes.md" }).click();
    await expect(demo.locator('[data-kit-diff-frontmatter-active="true"]')).toHaveCount(0);
    await expect(
      demo.locator('[data-kit-diff-change-index="0"][data-kit-diff-active-change="true"]'),
    ).toBeVisible();

    // Switching the Markdown file to Diff view renders PierreFileDiff and reveals the Wrap switch.
    await demo.getByRole("radio", { name: "Diff" }).click();
    await expect(
      demo.locator('diffs-container pre[data-diff][data-diff-type="single"]'),
    ).toBeVisible();
    await expect(demo.getByRole("switch", { name: "Wrap" })).toBeVisible();

    // Selecting a multi-hunk code file shows PierreFileDiff, hunk stepper, and demand context expansion.
    const schedulerRow = demo.locator('[data-kit-diff-file="src/scheduler.ts"]');
    await schedulerRow.click();
    await expect(demo.locator('[data-kit-diff-active-file="src/scheduler.ts"]')).toBeVisible();
    const container = demo.locator("diffs-container");
    await expect(container.locator('pre[data-diff][data-diff-type="single"]')).toBeVisible();
    await expect(demo.getByRole("group", { name: "Hunks in src/scheduler.ts" })).toContainText(
      "2 hunks",
    );
    await demo.getByRole("button", { name: "Next hunk in src/scheduler.ts" }).click();
    await expect(demo.getByRole("group", { name: "Hunks in src/scheduler.ts" })).toContainText(
      "1 / 2",
    );

    const expandButton = container.locator("[data-expand-button]").first();
    await expect(expandButton).toBeVisible();
    await expandButton.click();
    await expect(container).toContainText("export interface Task");

    // Marking a file Viewed updates toolbar progress, sidebar indicator, and accessible button name.
    await demo.getByRole("checkbox", { name: "Viewed src/scheduler.ts" }).click();
    await expect(demo.locator("[data-kit-diff-progress]")).toHaveText("1 / 8 viewed");
    await expect(schedulerRow.locator(".kit-diff-tree__viewed")).toBeVisible();
    await expect(
      treeNav.getByRole("button", { name: /modified.*src\/scheduler\.ts.*Viewed/i }),
    ).toBeVisible();

    // Custom top sidebar item switches to the custom overview pane and back.
    await demo.getByRole("button", { name: "Overview & PR" }).click();
    await expect(demo.getByTestId("diff-viewer-overview")).toBeVisible();
    await expect(demo.getByRole("radio", { name: "Split" })).toHaveCount(0);
    await demo.getByRole("button", { name: "Review files (8)" }).click();
    await expect(demo.locator('[data-kit-diff-active-file="docs/release-notes.md"]')).toBeVisible();

    // Change filter tabs filter between All / Changed / Deleted and expand deleted groups.
    await demo.getByRole("radio", { name: "Deleted (5)" }).click();
    await expect(deletedGroupToggle).toHaveAttribute("aria-expanded", "true");
    await expect(deletedGroup.locator(".kit-diff-tree__row")).toHaveCount(5);
    await expect(demo.locator('[data-kit-diff-file="src/scheduler.ts"]')).toHaveCount(0);

    await demo.getByRole("radio", { name: "All (8)" }).click();
    // Searching auto-expands matches, lets headers toggle during search, and restores state on clear.
    const filterInput = demo.getByRole("searchbox", { name: "Filter files" });
    await filterInput.fill("src/");
    const srcGroup = demo.locator('[data-kit-diff-group="chg:src"]');
    const srcToggle = srcGroup.locator(".kit-diff-tree__group-toggle");
    await expect(srcToggle).toHaveAttribute("aria-expanded", "true");
    await srcToggle.click();
    await expect(srcToggle).toHaveAttribute("aria-expanded", "false");
    await filterInput.fill("");
    await expect(srcToggle).toHaveAttribute("aria-expanded", "true");

    await filterInput.fill("003-note");
    await expect(demo.locator('[data-kit-diff-file="changelog.d/003-note.md"]')).toBeVisible();
    await filterInput.fill("");

    // Dark theme changes the viewer surface background token.
    await setTheme(page, { dark: false });
    const lightBg = await viewer.evaluate((el) => getComputedStyle(el).backgroundColor);
    await setTheme(page, { dark: true });
    const darkBg = await viewer.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(lightBg).not.toBe(darkBg);
  });

  test("falls back to Unified layout on narrow viewports, keeps Split side-by-side at 641-760px, and closes overlay on Escape or custom pane", async ({
    page,
  }) => {
    const demo = page.getByTestId("diff-viewer-demo");
    const viewer = demo.locator(".kit-diff-viewer");

    // Switch to Split view on desktop width.
    await demo.getByRole("radio", { name: "Split" }).click();
    await expect(viewer).toHaveAttribute("data-kit-diff-effective-view", "split");
    await expect(demo.locator(".kit-markdown-diff__surface--split")).toBeVisible();

    // At 720px (between 641px and 760px with default "compact" breakpoint), MarkdownDiff stays side-by-side Split.
    await page.setViewportSize({ width: 720, height: 900 });
    await expect(viewer).toHaveAttribute("data-kit-diff-effective-view", "split");
    await expect(demo.locator(".kit-markdown-diff__split-header")).toBeVisible();

    // Narrow to <= 640px: Unified/Split toggle hides, layout automatically falls back to Unified,
    // and sidebar collapses into overlay mode.
    await page.setViewportSize({ width: 600, height: 900 });
    await expect(demo.locator(".kit-diff-toolbar__layout-toggle")).toBeHidden();
    await expect(viewer).toHaveAttribute("data-kit-diff-effective-view", "unified");
    await expect(demo.locator(".kit-markdown-diff__surface--unified")).toBeVisible();
    await expect(demo.locator(".kit-sidebar-layout__sidebar")).toHaveCount(0);

    // Expanding the overlay and clicking Overview & PR closes the overlay on narrow viewports.
    await demo.getByRole("button", { name: "Expand file tree" }).click();
    await expect(demo.locator(".kit-sidebar-layout__sidebar")).toBeVisible();
    await demo.getByRole("button", { name: "Overview & PR" }).click();
    await expect(demo.getByTestId("diff-viewer-overview")).toBeVisible();
    await expect(demo.locator(".kit-sidebar-layout__sidebar")).toHaveCount(0);

    // Reopening the overlay and pressing Escape closes it.
    await demo.getByRole("button", { name: "Expand file tree" }).click();
    await expect(demo.locator(".kit-sidebar-layout__sidebar")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(demo.locator(".kit-sidebar-layout__sidebar")).toHaveCount(0);

    // Selecting a file from the overlay closes it and activates that file.
    await demo.getByRole("button", { name: "Expand file tree" }).click();
    await demo.locator('[data-kit-diff-file="src/worker.ts"]').click();
    await expect(demo.locator('[data-kit-diff-active-file="src/worker.ts"]')).toBeVisible();
    await expect(demo.locator(".kit-sidebar-layout__sidebar")).toHaveCount(0);

    // Widening back above 640px restores the user's Split preference.
    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(demo.locator(".kit-diff-toolbar__layout-toggle")).toBeVisible();
    await expect(viewer).toHaveAttribute("data-kit-diff-effective-view", "split");
  });

  test("supports keyboard shortcuts, auto-expands collapsed groups on step, and pauses behind overlays", async ({
    page,
  }) => {
    const demo = page.getByTestId("diff-viewer-demo");
    const viewer = demo.locator(".kit-diff-viewer");

    await expect(demo.locator('[data-kit-diff-active-file="docs/release-notes.md"]')).toBeVisible();

    // `]` advances to next file, `[` goes back.
    await page.keyboard.press("]");
    await expect(demo.locator('[data-kit-diff-active-file="src/scheduler.ts"]')).toBeVisible();
    await page.keyboard.press("[");
    await expect(demo.locator('[data-kit-diff-active-file="docs/release-notes.md"]')).toBeVisible();

    // Stepping into the default-collapsed changelog.d group auto-expands and highlights the selected file.
    await page.keyboard.press("]");
    await page.keyboard.press("]");
    await page.keyboard.press("]");
    await expect(
      demo.locator('[data-kit-diff-active-file="changelog.d/001-note.md"]'),
    ).toBeVisible();
    const deletedGroup = demo.locator('[data-kit-diff-group="del:changelog.d"]');
    await expect(deletedGroup.locator(".kit-diff-tree__group-toggle")).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await expect(demo.locator('[data-kit-diff-file="changelog.d/001-note.md"]')).toHaveAttribute(
      "aria-current",
      "page",
    );

    // `v` marks active file viewed, `s` toggles split layout.
    await page.keyboard.press("v");
    await expect(demo.locator("[data-kit-diff-progress]")).toHaveText("1 / 8 viewed");
    await page.keyboard.press("s");
    await expect(viewer).toHaveAttribute("data-kit-diff-effective-view", "split");

    // When an external modal overlay is open, DiffViewer shortcuts pause.
    await page.evaluate(() => {
      const dialog = document.createElement("div");
      dialog.setAttribute("role", "dialog");
      dialog.setAttribute("aria-modal", "true");
      dialog.id = "test-foreign-modal";
      const btn = document.createElement("button");
      btn.textContent = "Modal action";
      dialog.append(btn);
      document.body.append(dialog);
      btn.focus();
    });

    await page.keyboard.press("v");
    await page.keyboard.press("s");
    await page.keyboard.press("]");
    await expect(demo.locator("[data-kit-diff-progress]")).toHaveText("1 / 8 viewed");
    await expect(viewer).toHaveAttribute("data-kit-diff-effective-view", "split");
    await expect(
      demo.locator('[data-kit-diff-active-file="changelog.d/001-note.md"]'),
    ).toBeVisible();

    await page.evaluate(() => {
      document.getElementById("test-foreign-modal")?.remove();
    });
  });

  test("root DiffViewer renders structured hunks, steps fallback hunks, and falls back on stale selectedPath", async ({
    page,
  }) => {
    await page.evaluate(async () => {
      const { mount } = await import("/node_modules/.vite/deps/svelte.js");
      const { default: DiffViewer } = await import("/src/lib/components/DiffViewer.svelte");
      document.body.replaceChildren();
      const host = document.createElement("div");
      host.style.height = "500px";
      host.style.display = "flex";
      document.body.append(host);
      mount(DiffViewer, {
        target: host,
        props: {
          selectedPath: "deleted-missing-file.ts",
          files: [
            {
              path: "src/hunks-only.ts",
              status: "modified",
              hunks: [
                {
                  old_start: 1,
                  old_count: 1,
                  new_start: 1,
                  new_count: 1,
                  lines: [
                    { type: "delete", content: "const a = 1;" },
                    { type: "add", content: "const a = 2;" },
                  ],
                },
                {
                  old_start: 20,
                  old_count: 1,
                  new_start: 20,
                  new_count: 1,
                  lines: [
                    { type: "delete", content: "const b = 1;" },
                    { type: "add", content: "const b = 2;" },
                  ],
                },
              ],
            },
          ],
        },
      });
    });

    // Stale selectedPath falls back to the first valid file instead of showing "No changed files".
    await expect(page.locator('[data-kit-diff-active-file="src/hunks-only.ts"]')).toBeVisible();
    // Single-column plain-text fallback hides the Unified/Split toggle.
    await expect(page.getByRole("radio", { name: "Split" })).toHaveCount(0);
    // Structured hunks render without needing a patch string or PierreFileDiff.
    await expect(page.locator('[data-kit-diff-fallback-hunk="0"]')).toContainText("+const a = 2;");
    await expect(page.locator('[data-kit-diff-fallback-hunk="1"]')).toContainText("+const b = 2;");

    // Stepping hunks highlights the active fallback hunk block.
    await page.getByRole("button", { name: "Next hunk in src/hunks-only.ts" }).click();
    await expect(page.locator('[data-kit-diff-fallback-hunk="0"]')).toHaveAttribute(
      "data-kit-diff-active-hunk",
      "true",
    );
    await page.getByRole("button", { name: "Next hunk in src/hunks-only.ts" }).click();
    await expect(page.locator('[data-kit-diff-fallback-hunk="1"]')).toHaveAttribute(
      "data-kit-diff-active-hunk",
      "true",
    );
  });

  test("keeps root files visible when collapsed group loses header, scrolls only tree container, and reruns onRenderedRoot", async ({
    page,
  }) => {
    await page.evaluate(async () => {
      const { mount } = await import("/node_modules/.vite/deps/svelte.js");
      const { default: DiffViewer } = await import("/src/lib/components/DiffViewer.svelte");
      document.body.replaceChildren();

      // Put the viewer below a tall spacer to verify row reveal never scrolls the document.
      const spacer = document.createElement("div");
      spacer.style.height = "1400px";
      document.body.append(spacer);

      const host = document.createElement("div");
      host.style.height = "420px";
      host.style.display = "flex";
      document.body.append(host);

      const calls: string[] = [];
      (window as unknown as { __renderedRootCalls: string[] }).__renderedRootCalls = calls;

      const files = [
        {
          path: "README.md",
          status: "modified",
          markdownSource: { before: "# Title\n\nOld text.\n", after: "# Title\n\nNew text.\n" },
        },
        {
          path: "src/old.ts",
          status: "deleted",
          patch: "@@ -1,1 +0,0 @@\n-old\n",
        },
      ];

      mount(DiffViewer, {
        target: host,
        props: {
          files,
          onRenderedRoot: (root, file) => {
            const mode = root.querySelector(".kit-markdown-diff__surface--split")
              ? "split"
              : "unified";
            calls.push(`mount:${file.path}:${mode}`);
            return () => {
              calls.push(`cleanup:${file.path}:${mode}`);
            };
          },
        },
      });
    });

    // Mounting below the fold must not jump the window scroll position.
    const initialScrollY = await page.evaluate(() => window.scrollY);
    expect(initialScrollY).toBe(0);

    // Collapse "Repository root" while two groups are visible, then switch filter to Changed
    // (leaving only README.md at root with no group header). README.md must remain visible.
    const rootToggle = page.locator('[data-kit-diff-group="chg:"] .kit-diff-tree__group-toggle');
    await expect(rootToggle).toHaveAttribute("aria-expanded", "true");
    await rootToggle.click();
    await expect(rootToggle).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator('[data-kit-diff-file="README.md"]')).toHaveCount(0);

    await page.getByRole("radio", { name: "Changed (1)" }).click();
    await expect(page.locator('[data-kit-diff-file="README.md"]')).toBeVisible();

    // Toggling Unified -> Split cleans up and re-runs onRenderedRoot with the updated DOM.
    await page.getByRole("radio", { name: "Split" }).click();
    await expect(page.locator(".kit-markdown-diff__surface--split")).toBeVisible();
    const calls = await page.evaluate(
      () => (window as unknown as { __renderedRootCalls: string[] }).__renderedRootCalls,
    );
    expect(calls).toEqual([
      "mount:README.md:unified",
      "cleanup:README.md:unified",
      "mount:README.md:split",
    ]);

    // Switching to the plain-text source fallback hides the layout toggle and ignores `s`
    // while preserving Split when returning to rendered Markdown.
    await page.getByRole("radio", { name: "All (2)" }).click();
    await page.locator('[data-kit-diff-file="src/old.ts"]').click();
    await expect(page.locator('[data-kit-diff-active-file="src/old.ts"]')).toBeVisible();
    await expect(page.getByRole("radio", { name: "Split" })).toHaveCount(0);
    await page.keyboard.press("s");

    await rootToggle.click();
    await page.locator('[data-kit-diff-file="README.md"]').click();
    await expect(page.getByRole("radio", { name: "Split" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await expect(page.locator(".kit-markdown-diff__surface--split")).toBeVisible();
  });

  test("PierreDiffViewer with custom sourceDiff renders without inline patch and omits unused hunk stepper", async ({
    page,
  }) => {
    await page.evaluate(async () => {
      const { createRawSnippet, mount } = await import("/node_modules/.vite/deps/svelte.js");
      const { default: PierreDiffViewer } =
        await import("/src/lib/components/PierreDiffViewer.svelte");
      document.body.replaceChildren();
      const host = document.createElement("div");
      host.style.height = "420px";
      host.style.display = "flex";
      document.body.append(host);

      const customSource = createRawSnippet((ctx: () => { file: { path: string } }) => ({
        render: () => `<div data-testid="lazy-custom-diff">Loaded ${ctx().file.path}</div>`,
      }));

      mount(PierreDiffViewer, {
        target: host,
        props: {
          sourceDiff: customSource as never,
          files: [
            {
              path: "src/lazy.ts",
              status: "modified",
              // No patch or hunks inline; custom sourceDiff loads by path.
            },
            {
              path: "src/multi.ts",
              status: "modified",
              patch: "@@ -1,1 +1,1 @@\n-a\n+b\n@@ -10,1 +10,1 @@\n-c\n+d\n",
            },
            {
              path: "assets/logo.png",
              status: "modified",
              isBinary: true,
            },
          ],
        },
      });
    });

    // Custom sourceDiff runs even without inline patch/hunks.
    await expect(page.getByTestId("lazy-custom-diff")).toHaveText("Loaded src/lazy.ts");

    // Multi-hunk file with custom sourceDiff and no onStepHunk must not show a broken hunk stepper.
    await page.locator('[data-kit-diff-file="src/multi.ts"]').click();
    await expect(page.locator('[data-kit-diff-active-file="src/multi.ts"]')).toBeVisible();
    await expect(page.getByTestId("lazy-custom-diff")).toBeVisible();
    await expect(page.getByRole("group", { name: "Hunks in src/multi.ts" })).toHaveCount(0);

    // Binary files render the binary placeholder and hide the Unified/Split toggle.
    await expect(page.getByRole("radio", { name: "Split" })).toBeVisible();
    await page.locator('[data-kit-diff-file="assets/logo.png"]').click();
    await expect(page.locator('[data-kit-diff-active-file="assets/logo.png"]')).toBeVisible();
    await expect(page.getByText("Binary file changed")).toBeVisible();
    await expect(page.getByRole("radio", { name: "Split" })).toHaveCount(0);
  });
});

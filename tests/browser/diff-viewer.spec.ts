import { expect, test } from "@playwright/test";
import { gotoPage, setTheme } from "./helpers.js";

test.describe("DiffViewer & PierreDiffViewer", () => {
  test.beforeEach(async ({ page }) => gotoPage(page, "diff-viewer"));

  test("renders multi-file shell, directory grouping, bulk-deleted auto-collapse, and stepping", async ({
    page,
  }) => {
    const demo = page.getByTestId("diff-viewer-demo");
    const viewer = demo.locator(".kit-diff-viewer");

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
    await demo.locator('[data-kit-diff-file="src/scheduler.ts"]').click();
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

    // Marking a file Viewed updates both toolbar progress and the sidebar indicator.
    await demo.getByRole("checkbox", { name: "Viewed" }).click();
    await expect(demo.locator("[data-kit-diff-progress]")).toHaveText("1 / 8 viewed");
    await expect(
      demo.locator('[data-kit-diff-file="src/scheduler.ts"] .kit-diff-tree__viewed'),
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
    // Searching auto-expands matching collapsed groups.
    const filterInput = demo.getByRole("searchbox", { name: "Filter files" });
    await filterInput.fill("003-note");
    await expect(demo.locator('[data-kit-diff-file="changelog.d/003-note.md"]')).toBeVisible();
    await filterInput.fill("");

    // Dark theme keeps viewer rendered cleanly.
    await setTheme(page, { dark: true });
    await expect(viewer).toBeVisible();
  });

  test("falls back to Unified layout automatically on narrow viewports and restores Split when widened", async ({
    page,
  }) => {
    const demo = page.getByTestId("diff-viewer-demo");
    const viewer = demo.locator(".kit-diff-viewer");

    // Switch to Split view on desktop width.
    await demo.getByRole("radio", { name: "Split" }).click();
    await expect(viewer).toHaveAttribute("data-kit-diff-effective-view", "split");
    await expect(demo.locator(".kit-markdown-diff__surface--split")).toBeVisible();

    // Narrow to <= 640px: Unified/Split toggle hides, layout automatically falls back to Unified,
    // and sidebar collapses into overlay mode.
    await page.setViewportSize({ width: 600, height: 900 });
    await expect(demo.locator(".kit-diff-toolbar__layout-toggle")).toBeHidden();
    await expect(viewer).toHaveAttribute("data-kit-diff-effective-view", "unified");
    await expect(demo.locator(".kit-markdown-diff__surface--unified")).toBeVisible();
    await expect(demo.locator(".kit-sidebar-layout__sidebar")).toHaveCount(0);

    // Expanding the sidebar overlay at narrow width shows the file tree, and selecting a file closes it.
    await demo.getByRole("button", { name: "Expand file tree" }).click();
    await expect(demo.locator(".kit-sidebar-layout__sidebar")).toBeVisible();
    await demo.locator('[data-kit-diff-file="src/worker.ts"]').click();
    await expect(demo.locator('[data-kit-diff-active-file="src/worker.ts"]')).toBeVisible();
    await expect(demo.locator(".kit-sidebar-layout__sidebar")).toHaveCount(0);

    // Widening back above 640px restores the user's Split preference.
    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(demo.locator(".kit-diff-toolbar__layout-toggle")).toBeVisible();
    await expect(viewer).toHaveAttribute("data-kit-diff-effective-view", "split");
  });

  test("supports keyboard shortcuts for file navigation, viewed toggle, and layout toggle", async ({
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

    // `v` marks active file viewed.
    await page.keyboard.press("v");
    await expect(demo.locator("[data-kit-diff-progress]")).toHaveText("1 / 8 viewed");

    // `s` toggles split layout.
    await page.keyboard.press("s");
    await expect(viewer).toHaveAttribute("data-kit-diff-effective-view", "split");
  });
});

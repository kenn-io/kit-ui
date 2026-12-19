import { expect, test, type Page } from "@playwright/test";
import { gotoPage, setTheme } from "./helpers.js";

async function mountDiffViewer(
  page: Page,
  options: {
    component?: "DiffViewer" | "PierreDiffViewer";
    spacerHeight?: number;
    props: Record<string, unknown>;
    trackRenderedRoot?: boolean;
    customSourceDiff?: boolean;
  },
): Promise<void> {
  await gotoPage(page, "button");
  await page.evaluate(async (opts) => {
    const { createRawSnippet, mount } = await import("/node_modules/.vite/deps/svelte.js");
    const mod =
      opts.component === "PierreDiffViewer"
        ? await import("/src/lib/components/PierreDiffViewer.svelte")
        : await import("/src/lib/components/DiffViewer.svelte");
    document.body.replaceChildren();
    if (opts.spacerHeight) {
      const spacer = document.createElement("div");
      spacer.style.height = `${opts.spacerHeight}px`;
      document.body.append(spacer);
    }
    const host = document.createElement("div");
    host.style.cssText = "height:420px;display:flex";
    document.body.append(host);

    const props: Record<string, unknown> = { ...opts.props };
    if (opts.trackRenderedRoot) {
      const calls: string[] = [];
      (window as unknown as { __renderedRootCalls: string[] }).__renderedRootCalls = calls;
      props["onRenderedRoot"] = (root: HTMLElement, file: { path: string }) => {
        const mode = root.querySelector(".kit-markdown-diff__surface--split") ? "split" : "unified";
        calls.push(`mount:${file.path}:${mode}`);
        return () => {
          calls.push(`cleanup:${file.path}:${mode}`);
        };
      };
    }
    if (opts.customSourceDiff) {
      props["sourceDiff"] = createRawSnippet((ctx: () => { file: { path: string } }) => ({
        render: () => `<div data-testid="lazy-custom-diff">Loaded ${ctx().file.path}</div>`,
      }));
    }
    mount(mod.default, { target: host, props: props as never });
  }, options);
}

test.describe("DiffViewer & PierreDiffViewer", () => {
  test("renders multi-file shell, directory grouping, bulk-deleted auto-collapse, and stepping", async ({
    page,
  }) => {
    await gotoPage(page, "diff-viewer");
    const demo = page.getByTestId("diff-viewer-demo");
    const viewer = demo.locator(".kit-diff-viewer");
    const treeNav = demo.getByRole("navigation", { name: "Changed files" });
    await expect(treeNav).toBeVisible();

    await expect(demo.getByText("Ready")).toBeVisible();
    await expect(demo.locator("[data-kit-diff-progress]")).toHaveText("0 / 8 viewed");
    await expect(demo.getByRole("radio", { name: "Unified" })).toBeVisible();
    await expect(demo.getByRole("radio", { name: "Split" })).toBeVisible();
    await expect(demo.getByRole("switch", { name: "Wrap" })).toHaveCount(0);

    await expect(demo.locator('[data-kit-diff-active-file="docs/release-notes.md"]')).toBeVisible();
    await expect(demo.locator(".kit-markdown-diff__surface--unified")).toBeVisible();
    await expect(demo.getByRole("region", { name: "Frontmatter changes" })).toBeVisible();

    const deletedGroup = demo.locator('[data-kit-diff-group="del:changelog.d"]');
    const deletedToggle = deletedGroup.locator(".kit-diff-tree__group-toggle");
    await expect(deletedToggle).toHaveAttribute("aria-expanded", "false");
    await expect(deletedGroup.locator(".kit-diff-tree__list")).toHaveCount(0);

    // Leading frontmatter change, then MarkdownDiff block change.
    await demo.getByRole("button", { name: "Next change in docs/release-notes.md" }).click();
    await expect(demo.locator('[data-kit-diff-frontmatter-active="true"]')).toBeVisible();
    await demo.getByRole("button", { name: "Next change in docs/release-notes.md" }).click();
    await expect(demo.locator('[data-kit-diff-frontmatter-active="true"]')).toHaveCount(0);
    await expect(
      demo.locator('[data-kit-diff-change-index="0"][data-kit-diff-active-change="true"]'),
    ).toBeVisible();

    // Per-file Rendered -> Diff reveals PierreFileDiff and Wrap toggle.
    await demo.getByRole("radio", { name: "Diff" }).click();
    await expect(
      demo.locator('diffs-container pre[data-diff][data-diff-type="single"]'),
    ).toBeVisible();
    await expect(demo.getByRole("switch", { name: "Wrap" })).toBeVisible();

    // Multi-hunk code file with demand context expansion and Viewed checkbox a11y.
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
    await container.locator("[data-expand-button]").first().click();
    await expect(container).toContainText("export interface Task");

    await demo.getByRole("checkbox", { name: "Viewed src/scheduler.ts" }).click();
    await expect(demo.locator("[data-kit-diff-progress]")).toHaveText("1 / 8 viewed");
    await expect(schedulerRow.locator(".kit-diff-tree__viewed")).toBeVisible();
    await expect(
      treeNav.getByRole("button", { name: /modified.*src\/scheduler\.ts.*Viewed/i }),
    ).toBeVisible();

    // Overview & PR custom pane and back.
    await demo.getByRole("button", { name: "Overview & PR" }).click();
    await expect(demo.getByTestId("diff-viewer-overview")).toBeVisible();
    await expect(demo.getByRole("radio", { name: "Split" })).toHaveCount(0);
    await demo.getByRole("button", { name: "Review files (8)" }).click();
    await expect(demo.locator('[data-kit-diff-active-file="docs/release-notes.md"]')).toBeVisible();

    // Deleted filter expands deleted groups; search isolates collapse state and restores on clear.
    await demo.getByRole("radio", { name: "Deleted (5)" }).click();
    await expect(deletedToggle).toHaveAttribute("aria-expanded", "true");
    await expect(deletedGroup.locator(".kit-diff-tree__row")).toHaveCount(5);
    await expect(demo.locator('[data-kit-diff-file="src/scheduler.ts"]')).toHaveCount(0);

    await demo.getByRole("radio", { name: "All (8)" }).click();
    const filterInput = demo.getByRole("searchbox", { name: "Filter files" });
    await filterInput.fill("src/");
    const srcToggle = demo.locator('[data-kit-diff-group="chg:src"] .kit-diff-tree__group-toggle');
    await expect(srcToggle).toHaveAttribute("aria-expanded", "true");
    await srcToggle.click();
    await expect(srcToggle).toHaveAttribute("aria-expanded", "false");
    await filterInput.fill("");
    await expect(srcToggle).toHaveAttribute("aria-expanded", "true");

    await filterInput.fill("003-note");
    await expect(demo.locator('[data-kit-diff-file="changelog.d/003-note.md"]')).toBeVisible();
    await filterInput.fill("");

    await setTheme(page, { dark: false });
    const lightBg = await viewer.evaluate((el) => getComputedStyle(el).backgroundColor);
    await setTheme(page, { dark: true });
    expect(await viewer.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe(lightBg);
  });

  test("falls back to Unified on narrow viewports, keeps Split at 641-760px, and closes overlay", async ({
    page,
  }) => {
    await gotoPage(page, "diff-viewer");
    const demo = page.getByTestId("diff-viewer-demo");
    const viewer = demo.locator(".kit-diff-viewer");

    await demo.getByRole("radio", { name: "Split" }).click();
    await expect(viewer).toHaveAttribute("data-kit-diff-effective-view", "split");

    await page.setViewportSize({ width: 720, height: 900 });
    await expect(viewer).toHaveAttribute("data-kit-diff-effective-view", "split");
    await expect(demo.locator(".kit-markdown-diff__split-header")).toBeVisible();

    await page.setViewportSize({ width: 600, height: 900 });
    await expect(demo.locator(".kit-diff-toolbar__layout-toggle")).toBeHidden();
    await expect(viewer).toHaveAttribute("data-kit-diff-effective-view", "unified");
    await expect(demo.locator(".kit-markdown-diff__surface--unified")).toBeVisible();
    await expect(demo.locator(".kit-sidebar-layout__sidebar")).toHaveCount(0);

    await demo.getByRole("button", { name: "Expand file tree" }).click();
    await demo.getByRole("button", { name: "Overview & PR" }).click();
    await expect(demo.getByTestId("diff-viewer-overview")).toBeVisible();
    await expect(demo.locator(".kit-sidebar-layout__sidebar")).toHaveCount(0);

    await demo.getByRole("button", { name: "Expand file tree" }).click();
    await page.keyboard.press("Escape");
    await expect(demo.locator(".kit-sidebar-layout__sidebar")).toHaveCount(0);

    await demo.getByRole("button", { name: "Expand file tree" }).click();
    await demo.locator('[data-kit-diff-file="src/worker.ts"]').click();
    await expect(demo.locator('[data-kit-diff-active-file="src/worker.ts"]')).toBeVisible();
    await expect(demo.locator(".kit-sidebar-layout__sidebar")).toHaveCount(0);

    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(demo.locator(".kit-diff-toolbar__layout-toggle")).toBeVisible();
    await expect(viewer).toHaveAttribute("data-kit-diff-effective-view", "split");
  });

  test("supports keyboard shortcuts, auto-expands collapsed groups, and pauses behind modals", async ({
    page,
  }) => {
    await gotoPage(page, "diff-viewer");
    const demo = page.getByTestId("diff-viewer-demo");
    const viewer = demo.locator(".kit-diff-viewer");

    await page.keyboard.press("]");
    await expect(demo.locator('[data-kit-diff-active-file="src/scheduler.ts"]')).toBeVisible();
    await page.keyboard.press("[");
    await expect(demo.locator('[data-kit-diff-active-file="docs/release-notes.md"]')).toBeVisible();

    for (let i = 0; i < 3; i += 1) await page.keyboard.press("]");
    await expect(
      demo.locator('[data-kit-diff-active-file="changelog.d/001-note.md"]'),
    ).toBeVisible();
    await expect(
      demo.locator('[data-kit-diff-group="del:changelog.d"] .kit-diff-tree__group-toggle'),
    ).toHaveAttribute("aria-expanded", "true");
    await expect(demo.locator('[data-kit-diff-file="changelog.d/001-note.md"]')).toHaveAttribute(
      "aria-current",
      "page",
    );

    await page.keyboard.press("v");
    await expect(demo.locator("[data-kit-diff-progress]")).toHaveText("1 / 8 viewed");
    await page.keyboard.press("s");
    await expect(viewer).toHaveAttribute("data-kit-diff-effective-view", "split");

    await page.evaluate(() => {
      document.body.insertAdjacentHTML(
        "beforeend",
        '<div id="test-foreign-modal" role="dialog" aria-modal="true"><button>Modal</button></div>',
      );
      document.querySelector<HTMLElement>("#test-foreign-modal button")?.focus();
    });
    for (const key of ["v", "s", "]"]) await page.keyboard.press(key);
    await expect(demo.locator("[data-kit-diff-progress]")).toHaveText("1 / 8 viewed");
    await expect(viewer).toHaveAttribute("data-kit-diff-effective-view", "split");
    await expect(
      demo.locator('[data-kit-diff-active-file="changelog.d/001-note.md"]'),
    ).toBeVisible();
    await page.evaluate(() => document.getElementById("test-foreign-modal")?.remove());
  });

  test("handles stale selectedPath, headerless collapsed root, container-only scroll, and onRenderedRoot", async ({
    page,
  }) => {
    await mountDiffViewer(page, {
      spacerHeight: 1400,
      trackRenderedRoot: true,
      props: {
        selectedPath: "deleted-missing-file.ts",
        files: [
          {
            path: "README.md",
            status: "modified",
            markdownSource: { before: "# Title\n\nOld.\n", after: "# Title\n\nNew.\n" },
          },
          {
            path: "src/old.ts",
            status: "deleted",
            patch: "@@ -1,1 +0,0 @@\n-old\n@@ -10,1 +0,0 @@\n-old2\n",
          },
        ],
      },
    });

    await expect(page.locator('[data-kit-diff-active-file="README.md"]')).toBeVisible();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);

    const rootToggle = page.locator('[data-kit-diff-group="chg:"] .kit-diff-tree__group-toggle');
    await rootToggle.click();
    await expect(page.locator('[data-kit-diff-file="README.md"]')).toHaveCount(0);
    await page.getByRole("radio", { name: "Changed (1)" }).click();
    await expect(page.locator('[data-kit-diff-file="README.md"]')).toBeVisible();

    await page.getByRole("radio", { name: "Split" }).click();
    await expect(page.locator(".kit-markdown-diff__surface--split")).toBeVisible();
    expect(
      await page.evaluate(
        () => (window as unknown as { __renderedRootCalls: string[] }).__renderedRootCalls,
      ),
    ).toEqual(["mount:README.md:unified", "cleanup:README.md:unified", "mount:README.md:split"]);

    // Source view without sourceDiff shows emptyDiffLabel, hides Split/stepper, and ignores `s`.
    await page.getByRole("radio", { name: "All (2)" }).click();
    await page.locator('[data-kit-diff-file="src/old.ts"]').click();
    await expect(page.getByText("No textual diff")).toBeVisible();
    await expect(page.getByRole("radio", { name: "Split" })).toHaveCount(0);
    await expect(page.getByRole("group", { name: "Hunks in src/old.ts" })).toHaveCount(0);
    await page.keyboard.press("s");

    await rootToggle.click();
    await page.locator('[data-kit-diff-file="README.md"]').click();
    await expect(page.getByRole("radio", { name: "Split" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  test("PierreDiffViewer custom sourceDiff renders without inline patch and handles binary placeholders", async ({
    page,
  }) => {
    await mountDiffViewer(page, {
      component: "PierreDiffViewer",
      customSourceDiff: true,
      props: {
        files: [
          { path: "src/lazy.ts", status: "modified" },
          {
            path: "src/multi.ts",
            status: "modified",
            patch: "@@ -1,1 +1,1 @@\n-a\n+b\n@@ -10,1 +10,1 @@\n-c\n+d\n",
          },
          { path: "assets/logo.png", status: "modified", isBinary: true },
        ],
      },
    });

    await expect(page.getByTestId("lazy-custom-diff")).toHaveText("Loaded src/lazy.ts");
    await page.locator('[data-kit-diff-file="src/multi.ts"]').click();
    await expect(page.getByTestId("lazy-custom-diff")).toHaveText("Loaded src/multi.ts");
    await expect(page.getByRole("group", { name: "Hunks in src/multi.ts" })).toHaveCount(0);

    await expect(page.getByRole("radio", { name: "Split" })).toBeVisible();
    await page.locator('[data-kit-diff-file="assets/logo.png"]').click();
    await expect(page.getByText("Binary file changed")).toBeVisible();
    await expect(page.getByRole("radio", { name: "Split" })).toHaveCount(0);
  });
});

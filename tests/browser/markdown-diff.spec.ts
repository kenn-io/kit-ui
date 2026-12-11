import { expect, test } from "@playwright/test";
import { gotoPage, setTheme } from "./helpers.js";

test.describe("markdown-diff utilities", () => {
  test.beforeEach(async ({ page }) => gotoPage(page, "markdown-diff"));

  test("diffs inline prose, block additions, links, lists, and tables while preserving structure", async ({
    page,
  }) => {
    const result = await page.evaluate(async () => {
      const { renderMarkdownDiff, renderMarkdownSplitDiff } =
        await import("/src/lib/utils/markdown-diff.ts");

      const parse = (html: string) => {
        const template = document.createElement("template");
        template.innerHTML = html;
        return template.content;
      };

      const prose = renderMarkdownDiff("<p>Hello old world</p>", "<p>Hello new world</p>");
      const block = renderMarkdownDiff("<h2>Intro</h2>", "<h2>Intro</h2><p>Added note</p>");
      const link = renderMarkdownDiff(
        '<p><a href="/old">docs</a></p>',
        '<p><a href="/new">docs</a></p>',
      );
      const paired = renderMarkdownDiff(
        "<p><em>alpha</em><strong>beta</strong><code>gamma</code></p>",
        '<p><a href="/link">link</a><strong>two</strong><code>three</code></p>',
      );

      const listFrag = parse(
        renderMarkdownDiff(
          "<ul><li>Removed</li><li>Keep</li></ul>",
          "<ul><li>Keep</li><li>Added</li></ul>",
        ),
      );
      const tableRowFrag = parse(
        renderMarkdownDiff(
          "<table><tbody><tr><td>Removed</td></tr><tr><td>Keep</td></tr></tbody></table>",
          "<table><tbody><tr><td>Keep</td></tr><tr><td>Added</td></tr></tbody></table>",
        ),
      );
      const splitBlock = renderMarkdownSplitDiff(
        "<h2>Intro</h2>",
        "<h2>Intro</h2><p>Added note</p>",
      );
      const splitList = renderMarkdownSplitDiff(
        "<ul><li>Keep</li></ul>",
        "<ul><li>Keep</li><li>Added</li></ul>",
      );
      const splitListBefore = parse(splitList.beforeHtml);

      return {
        prose,
        block,
        link,
        paired,
        listHasDirectDel: listFrag.querySelector("ul > del") !== null,
        listDeletedText: listFrag.querySelector('ul > li[data-diff-kind="delete"] > del')
          ?.textContent,
        listInsertedText: listFrag.querySelector('ul > li[data-diff-kind="insert"] > ins')
          ?.textContent,
        tableHasDirectDel: tableRowFrag.querySelector("tbody > del") !== null,
        tableInsertedText: tableRowFrag.querySelector(
          'tbody > tr[data-diff-kind="insert"] > td > ins',
        )?.textContent,
        splitBeforeHasPlaceholder: splitBlock.beforeHtml.includes(
          'class="kit-markdown-diff__block kit-markdown-diff__placeholder" aria-hidden="true"',
        ),
        splitAfterHasBlock: splitBlock.afterHtml.includes(
          '<ins class="kit-markdown-diff__block"><p>Added note</p></ins>',
        ),
        splitListPlaceholderText: splitListBefore.querySelector(
          'ul > li.kit-markdown-diff__placeholder[data-diff-kind="insert"] > ins',
        )?.textContent,
      };
    });

    expect(result.prose).toContain("<del>old</del>");
    expect(result.prose).toContain("<ins>new</ins>");
    expect(result.block).toContain('<ins class="kit-markdown-diff__block"><p>Added note</p></ins>');
    expect(result.link).toContain('<del><a href="/old">docs</a></del>');
    expect(result.link).toContain('<ins><a href="/new">docs</a></ins>');
    expect(result.paired).toContain("<strong><del>beta</del><ins>two</ins></strong>");
    expect(result.paired).toContain("<code><del>gamma</del><ins>three</ins></code>");
    expect(result.listHasDirectDel).toBe(false);
    expect(result.listDeletedText).toBe("Removed");
    expect(result.listInsertedText).toBe("Added");
    expect(result.tableHasDirectDel).toBe(false);
    expect(result.tableInsertedText).toBe("Added");
    expect(result.splitBeforeHasPlaceholder).toBe(true);
    expect(result.splitAfterHasBlock).toBe(true);
    expect(result.splitListPlaceholderText).toBe("Added");
  });

  test("sanitizes unsafe markup and runs rewrite hooks before DOMPurify", async ({ page }) => {
    const result = await page.evaluate(async () => {
      const { renderMarkdownDiff, renderMarkdownSplitDiff } =
        await import("/src/lib/utils/markdown-diff.ts");

      // Even equal inputs must pass sanitization.
      const equalUnsafe = renderMarkdownDiff(
        '<p>Safe</p><script>alert(1)</script><style>body{display:none}</style><img src=x onerror="alert(2)">',
        '<p>Safe</p><script>alert(1)</script><style>body{display:none}</style><img src=x onerror="alert(2)">',
      );

      // Rewriter returning a javascript: URL or injecting a script tag is still sanitized.
      const hostileRewriter = renderMarkdownDiff(
        '<p><a href="./old.md" target="_blank">doc</a><a href="kenn://notes/123">note</a></p>',
        '<p><a href="./new.md" target="_blank">doc</a><a href="kenn://notes/123">note</a></p>',
        {
          allowedAttributes: ["data-doc-id", "onclick"],
          rewriteLinkHref: (href) => (href.endsWith(".md") ? "javascript:alert(1)" : href),
          transformFragment: (root) => {
            const p = root.querySelector("p");
            p?.setAttribute("data-doc-id", "42");
            p?.setAttribute("onclick", "alert(3)");
            const s = document.createElement("script");
            s.textContent = "alert(4)";
            root.append(s);
          },
        },
      );

      // Side-aware link/image rewriting works on both changed and unchanged split blocks.
      const rewrittenSplit = renderMarkdownSplitDiff(
        '<p><a href="./guide.md">Guide</a><img src="./arch.png" alt="arch"></p>',
        '<p><a href="./guide.md">Guide</a><img src="./arch.png" alt="arch"></p>',
        {
          rewriteLinkHref: (href, side) => `https://docs.example.com/${side}/${href.slice(2)}`,
          rewriteImageSrc: (src, side) => `/assets/${side}/${src.slice(2)}`,
        },
      );

      return { equalUnsafe, hostileRewriter, rewrittenSplit };
    });

    expect(result.equalUnsafe).not.toContain("<script");
    expect(result.equalUnsafe).not.toContain("<style");
    expect(result.equalUnsafe).not.toContain("onerror");

    expect(result.hostileRewriter).not.toContain("javascript:");
    expect(result.hostileRewriter).not.toContain("<script");
    expect(result.hostileRewriter).not.toContain("onclick");
    expect(result.hostileRewriter).toContain('data-doc-id="42"');
    expect(result.hostileRewriter).toContain('href="kenn://notes/123"');
    expect(result.hostileRewriter).toContain('rel="noopener noreferrer"');

    expect(result.rewrittenSplit.beforeHtml).toContain(
      'href="https://docs.example.com/before/guide.md"',
    );
    expect(result.rewrittenSplit.beforeHtml).toContain('src="/assets/before/arch.png"');
    expect(result.rewrittenSplit.afterHtml).toContain(
      'href="https://docs.example.com/after/guide.md"',
    );
    expect(result.rewrittenSplit.afterHtml).toContain('src="/assets/after/arch.png"');
  });

  test("buildMarkdownRichPreview aligns blocks, splits targeted lists, and hides synthetic separators", async ({
    page,
  }) => {
    const result = await page.evaluate(async () => {
      const { buildMarkdownRichPreview } = await import("/src/lib/utils/markdown-rich-preview.ts");

      // 1. Ordered list splitting with aligned unchanged trailing chunk
      const ordered = buildMarkdownRichPreview(
        {
          path: "README.md",
          hunks: [
            {
              old_start: 1,
              old_count: 3,
              new_start: 1,
              new_count: 4,
              lines: [
                { type: "context", content: "1. Alpha", old_num: 1, new_num: 1 },
                { type: "add", content: "2. Inserted", new_num: 2 },
                { type: "context", content: "3. Beta", old_num: 2, new_num: 3 },
                { type: "context", content: "4. Gamma", old_num: 3, new_num: 4 },
              ],
            },
          ],
        },
        { splitOldLines: [1], splitNewLines: [1, 2] },
      );
      const trailing = ordered.blocks.find(
        (block) => block.oldLines?.includes(2) && block.newLines?.includes(3),
      );

      // 2. Patch-only input with multiple hunks hides synthetic `---` separators
      const patchOnly = buildMarkdownRichPreview({
        path: "CHANGELOG.md",
        patch: [
          "diff --git a/CHANGELOG.md b/CHANGELOG.md",
          "--- a/CHANGELOG.md",
          "+++ b/CHANGELOG.md",
          "@@ -1,1 +1,1 @@",
          " # First hunk",
          "@@ -20,1 +20,1 @@",
          "-Old second hunk",
          "+New second hunk",
          "",
        ].join("\n"),
      });

      // 3. Before/after pair marks unchanged vs changed blocks accurately
      const pair = buildMarkdownRichPreview({
        before: "# Title\n\nUnchanged paragraph.\n\nOld body.\n",
        after: "# Title\n\nUnchanged paragraph.\n\nNew body.\n",
      });

      return {
        trailingHasChanges: trailing?.hasChanges,
        trailingUnified: trailing?.unifiedHtml,
        trailingBefore: trailing?.beforeHtml,
        trailingAfter: trailing?.afterHtml,
        patchOnlyHtml: patchOnly.blocks.map((b) => b.unifiedHtml).join(""),
        patchOnlyChangedFlags: patchOnly.blocks.map((b) => b.hasChanges),
        pairChangedFlags: pair.blocks.map((b) => b.hasChanges),
      };
    });

    expect(result.trailingHasChanges).toBe(false);
    expect(result.trailingUnified).toContain('start="3"');
    expect(result.trailingUnified).not.toContain("<ins");
    expect(result.trailingBefore).toContain('start="2"');
    expect(result.trailingAfter).toContain('start="3"');

    expect(result.patchOnlyHtml).toContain("First hunk");
    expect(result.patchOnlyHtml).toContain("<del>Old</del>");
    expect(result.patchOnlyHtml).toContain("<ins>New</ins>");
    expect(result.patchOnlyHtml).not.toContain("<hr");
    expect(result.patchOnlyChangedFlags).toEqual([false, true]);
    expect(result.pairChangedFlags).toEqual([false, false, true]);
  });
});

test.describe("MarkdownDiff component", () => {
  test.beforeEach(async ({ page }) => gotoPage(page, "markdown-diff"));

  test("renders unified and split modes, rewritten links, slots, and change navigation", async ({
    page,
  }) => {
    const demo = page.getByTestId("markdown-diff-demo");

    // Unified view renders inline diff, rewritten relative links, and inline slot.
    await expect(demo.locator(".kit-markdown-diff__surface--unified")).toBeVisible();
    await expect(demo.locator("del").first()).toBeVisible();
    await expect(demo.locator("ins").first()).toBeVisible();
    await expect(demo.getByTestId("markdown-diff-inline-slot")).toBeVisible();
    await expect(
      demo.locator('a[href="https://docs.example.com/releases/migrate-v25.md"]'),
    ).toBeVisible();

    // Next change activates the first changed block.
    await page.getByRole("button", { name: "Next change" }).click();
    await expect(
      demo.locator('[data-kit-diff-change-index="0"][data-kit-diff-active-change="true"]'),
    ).toBeVisible();

    await page.getByRole("button", { name: "Next change" }).click();
    await expect(
      demo.locator('[data-kit-diff-change-index="1"][data-kit-diff-active-change="true"]'),
    ).toBeVisible();

    // Switching to split view shows aligned before/after panes.
    await page.getByRole("radio", { name: "Split" }).click();
    await expect(demo.locator(".kit-markdown-diff__surface--split")).toBeVisible();
    await expect(demo.locator('[data-markdown-rich-side="before"]').first()).toBeVisible();
    await expect(demo.locator('[data-markdown-rich-side="after"]').first()).toBeVisible();

    // Dark mode toggle keeps the component rendered without errors.
    await setTheme(page, { dark: true });
    await expect(demo.locator(".kit-markdown-diff__surface--split")).toBeVisible();
  });
});

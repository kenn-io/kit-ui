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
      const { finalizeMarkdownDiffHtml, renderMarkdownDiff, renderMarkdownSplitDiff } =
        await import("/src/lib/utils/markdown-diff.ts");

      const win = window as unknown as {
        __markdownDiffXssCount?: number;
        __markdownDiffControlCount?: number;
      };
      win.__markdownDiffXssCount = 0;
      win.__markdownDiffControlCount = 0;

      // Positive control: prove local decoding failure fires inline onerror in the
      // active document deterministically without network requests.
      const invalidImageDataUri = "data:image/gif;base64,invalid";
      await new Promise<void>((resolve, reject) => {
        const control = document.createElement("div");
        control.innerHTML = `<img src="${invalidImageDataUri}" onerror="window.__markdownDiffControlCount++">`;
        const controlImg = control.querySelector("img");
        if (!controlImg) {
          reject(new Error("Missing control image"));
          return;
        }
        controlImg.addEventListener("error", () => resolve(), { once: true });
      });

      // Untrusted img onerror handlers must never execute before or after sanitization
      // across unified, split, finalized, or transformFragment paths.
      const xssPayloadA = `<p>Before</p><img src="${invalidImageDataUri}" onerror="window.__markdownDiffXssCount++">`;
      const xssPayloadB = `<p>After</p><img src="${invalidImageDataUri}" onerror="window.__markdownDiffXssCount++">`;
      const unifiedXss = renderMarkdownDiff(xssPayloadA, xssPayloadB, {
        transformFragment: (root) => {
          root.innerHTML += `<img src="${invalidImageDataUri}" onerror="window.__markdownDiffXssCount++">`;
        },
      });
      const splitXss = renderMarkdownSplitDiff(xssPayloadA, xssPayloadB, {
        transformFragment: (root) => {
          root.innerHTML += `<img src="${invalidImageDataUri}" onerror="window.__markdownDiffXssCount++">`;
        },
      });
      const finalizedXss = finalizeMarkdownDiffHtml(xssPayloadA, "unified", {
        transformFragment: (root) => {
          root.innerHTML += `<img src="${invalidImageDataUri}" onerror="window.__markdownDiffXssCount++">`;
        },
      });

      // Even equal inputs must pass sanitization.
      const equalUnsafe = renderMarkdownDiff(
        `<p>Safe</p><script>alert(1)</script><style>body{display:none}</style><img src="${invalidImageDataUri}" onerror="window.__markdownDiffXssCount++">`,
        `<p>Safe</p><script>alert(1)</script><style>body{display:none}</style><img src="${invalidImageDataUri}" onerror="window.__markdownDiffXssCount++">`,
      );

      // Flush pending local image decode events using a second deterministic control image.
      await new Promise<void>((resolve, reject) => {
        const flush = document.createElement("div");
        flush.innerHTML = `<img src="${invalidImageDataUri}">`;
        const flushImg = flush.querySelector("img");
        if (!flushImg) {
          reject(new Error("Missing flush image"));
          return;
        }
        flushImg.addEventListener("error", () => resolve(), { once: true });
      });

      // Arbitrary inline styles are stripped everywhere, while verified Shiki hex color
      // variables on pre.shiki and its span tokens survive.
      const clickjackBefore =
        '<p><a href="https://evil.example" style="position:fixed;inset:0;z-index:9999">Click</a></p>' +
        '<pre class="shiki" style="--shiki-light:#111;--shiki-dark:#eee;position:fixed"><code><span style="--shiki-light:#005cc5;--shiki-dark:#79b8ff;font-size:99px">const</span></code></pre>';
      const clickjackAfter =
        '<p><a href="https://evil.example" style="position:fixed;inset:0;z-index:9999">Click now</a></p>' +
        '<pre class="shiki" style="--shiki-light:#111;--shiki-dark:#eee;position:fixed"><code><span style="--shiki-light:#005cc5;--shiki-dark:#79b8ff;font-size:99px">let</span></code></pre>';
      const styledUnified = renderMarkdownDiff(clickjackBefore, clickjackAfter, {
        transformFragment: (root) => {
          root.querySelector("p")?.setAttribute("style", "position:fixed;inset:0");
        },
      });
      const styledSplit = renderMarkdownSplitDiff(clickjackBefore, clickjackAfter);
      const styledFinalized = finalizeMarkdownDiffHtml(clickjackBefore, "unified");
      const styledUnchanged = renderMarkdownDiff(clickjackBefore, clickjackBefore);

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

      return {
        controlCount: win.__markdownDiffControlCount,
        xssCount: win.__markdownDiffXssCount,
        unifiedXss,
        splitXss,
        finalizedXss,
        equalUnsafe,
        styledUnified,
        styledSplit,
        styledFinalized,
        styledUnchanged,
        hostileRewriter,
        rewrittenSplit,
      };
    });

    expect(result.controlCount).toBe(1);
    expect(result.xssCount).toBe(0);
    expect(result.unifiedXss).not.toContain("onerror");
    expect(result.splitXss.beforeHtml).not.toContain("onerror");
    expect(result.splitXss.afterHtml).not.toContain("onerror");
    expect(result.finalizedXss).not.toContain("onerror");

    expect(result.equalUnsafe).not.toContain("<script");
    expect(result.equalUnsafe).not.toContain("<style");
    expect(result.equalUnsafe).not.toContain("onerror");

    for (const html of [
      result.styledUnified,
      result.styledSplit.beforeHtml,
      result.styledSplit.afterHtml,
      result.styledFinalized,
      result.styledUnchanged,
    ]) {
      expect(html).not.toContain("position:fixed");
      expect(html).not.toContain("z-index");
      expect(html).not.toContain("font-size");
      expect(html).toContain("--shiki-light:#005cc5;--shiki-dark:#79b8ff");
    }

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

  test("preserves exact whitespace in split diffs, keeps authored del/ins, and marks added/removed table sections", async ({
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

      // 1. Whitespace-only indentation and newline edits in code blocks must not duplicate.
      const wsSplit = renderMarkdownSplitDiff(
        "<pre><code> a\nb</code></pre>",
        "<pre><code>  a\n\nb</code></pre>",
      );
      const wsBeforeText = parse(wsSplit.beforeHtml).querySelector("code")?.textContent;
      const wsAfterText = parse(wsSplit.afterHtml).querySelector("code")?.textContent;

      // 2. Authored <del> (strikethrough) and <ins> inside changed paragraphs stay on both sides.
      const authoredSplit = renderMarkdownSplitDiff(
        "<p>Keep <del>struck</del> and <ins>authored</ins> old</p>",
        "<p>Keep <del>struck</del> and <ins>authored</ins> new</p>",
      );
      const authoredBefore = parse(authoredSplit.beforeHtml);
      const authoredAfter = parse(authoredSplit.afterHtml);

      // 3. Adding and removing the first body row of a header-only table preserves change markers
      // in valid table markup and aligned split placeholders.
      const headerOnly = "<table><thead><tr><th>Name</th></tr></thead></table>";
      const withBody =
        "<table><thead><tr><th>Name</th></tr></thead><tbody><tr><td>Alice</td></tr></tbody></table>";
      const addedBodyUnified = parse(renderMarkdownDiff(headerOnly, withBody));
      const removedBodyUnified = parse(renderMarkdownDiff(withBody, headerOnly));
      const addedBodySplit = renderMarkdownSplitDiff(headerOnly, withBody);
      const addedBodySplitBefore = parse(addedBodySplit.beforeHtml);

      // 4. Split ordered lists preserve visible item numbers around hidden placeholders.
      const insertedOrdered = renderMarkdownSplitDiff(
        "<ol><li>First</li><li>Second</li></ol>",
        "<ol><li>First</li><li>Inserted</li><li>Second</li></ol>",
      );
      const insertedOrderedBefore = parse(insertedOrdered.beforeHtml);
      const deletedOrdered = renderMarkdownSplitDiff(
        "<ol><li>First</li><li>Removed</li><li>Third</li></ol>",
        "<ol><li>First</li><li>Third</li></ol>",
      );
      const deletedOrderedAfter = parse(deletedOrdered.afterHtml);

      return {
        wsBeforeText,
        wsAfterText,
        authoredBeforeHasDel: authoredBefore.querySelector("del")?.textContent,
        authoredBeforeHasIns: authoredBefore.querySelector("ins")?.textContent,
        authoredAfterHasDel: authoredAfter.querySelector("del")?.textContent,
        authoredAfterHasIns: authoredAfter.querySelector("ins")?.textContent,
        authoredBeforeText: authoredBefore.textContent,
        authoredAfterText: authoredAfter.textContent,
        addedBodyHasTableCellIns: addedBodyUnified.querySelector(
          'table > tbody[data-diff-kind="insert"] > tr > td > ins',
        )?.textContent,
        addedBodyHasOrphanIns: addedBodyUnified.querySelector(":scope > ins") !== null,
        removedBodyHasTableCellDel: removedBodyUnified.querySelector(
          'table > tbody[data-diff-kind="delete"] > tr > td > del',
        )?.textContent,
        addedBodySplitPlaceholder: addedBodySplitBefore.querySelector(
          'table > tbody.kit-markdown-diff__placeholder[data-diff-kind="insert"] > tr > td > ins',
        )?.textContent,
        insertedBeforeSecondValue: insertedOrderedBefore
          .querySelector("ol > li:last-child")
          ?.getAttribute("value"),
        insertedBeforeHasPlaceholder:
          insertedOrderedBefore.querySelector("ol > li.kit-markdown-diff__placeholder") !== null,
        deletedAfterSecondValue: deletedOrderedAfter
          .querySelector("ol > li:last-child")
          ?.getAttribute("value"),
        deletedAfterHasPlaceholder:
          deletedOrderedAfter.querySelector("ol > li.kit-markdown-diff__placeholder") !== null,
      };
    });

    expect(result.wsBeforeText).toBe(" a\nb");
    expect(result.wsAfterText).toBe("  a\n\nb");

    expect(result.authoredBeforeHasDel).toBe("struck");
    expect(result.authoredBeforeHasIns).toBe("authored");
    expect(result.authoredAfterHasDel).toBe("struck");
    expect(result.authoredAfterHasIns).toBe("authored");
    expect(result.authoredBeforeText).toBe("Keep struck and authored old");
    expect(result.authoredAfterText).toBe("Keep struck and authored new");

    expect(result.addedBodyHasTableCellIns).toBe("Alice");
    expect(result.addedBodyHasOrphanIns).toBe(false);
    expect(result.removedBodyHasTableCellDel).toBe("Alice");
    expect(result.addedBodySplitPlaceholder).toBe("Alice");

    expect(result.insertedBeforeHasPlaceholder).toBe(true);
    expect(result.insertedBeforeSecondValue).toBe("2");
    expect(result.deletedAfterHasPlaceholder).toBe(true);
    expect(result.deletedAfterSecondValue).toBe("2");
  });

  test("does not emit stray whitespace-only ins/del siblings after block-level changes", async ({
    page,
  }) => {
    const result = await page.evaluate(async () => {
      const { buildMarkdownRichPreview } = await import("/src/lib/utils/markdown-rich-preview.ts");
      const { renderMarkdownDiff, renderMarkdownSplitDiff } =
        await import("/src/lib/utils/markdown-diff.ts");

      const findWhitespaceMarks = (html: string) => {
        const template = document.createElement("template");
        template.innerHTML = html;
        return Array.from(template.content.querySelectorAll("ins, del"))
          .filter((el) => el.children.length === 0 && /^\s*$/.test(el.textContent ?? ""))
          .map((el) => `${el.tagName.toLowerCase()}:${JSON.stringify(el.textContent)}`);
      };

      const preview = buildMarkdownRichPreview({
        before: "# Old heading\n\nRemoved paragraph.\n\n- Keep\n- Gone\n",
        after: "# New heading\n\n- Keep\n- Added\n\n> Added callout\n\nAdded trailing paragraph.\n",
      });

      const directAdded = renderMarkdownDiff("", "<h2>New section</h2>\n<p>Added body.</p>\n");
      const directDeleted = renderMarkdownDiff("<h2>Old section</h2>\n<p>Old body.</p>\n", "");
      const directSplit = renderMarkdownSplitDiff(
        "<ul>\n<li>Keep</li>\n<li>Gone</li>\n</ul>\n",
        "<ul>\n<li>Keep</li>\n<li>Added</li>\n</ul>\n",
      );

      const listParse = document.createElement("template");
      listParse.innerHTML = renderMarkdownDiff(
        "<ul>\n<li>Keep</li>\n<li>Gone</li>\n</ul>\n",
        "<ul>\n<li>Keep</li>\n<li>Added</li>\n</ul>\n",
      );

      // Non-breaking space and sole inline paragraph content remain diffed rather than dropped.
      const nbspDeleted = renderMarkdownDiff("<p>&nbsp;</p>", "<p></p>");
      const nbspAddedSplit = renderMarkdownSplitDiff("<p></p>", "<p>&nbsp;</p>");

      return {
        previewUnifiedSlivers: preview.blocks.flatMap((b) => findWhitespaceMarks(b.unifiedHtml)),
        previewBeforeSlivers: preview.blocks.flatMap((b) => findWhitespaceMarks(b.beforeHtml)),
        previewAfterSlivers: preview.blocks.flatMap((b) => findWhitespaceMarks(b.afterHtml)),
        directAddedSlivers: findWhitespaceMarks(directAdded),
        directDeletedSlivers: findWhitespaceMarks(directDeleted),
        directSplitBeforeSlivers: findWhitespaceMarks(directSplit.beforeHtml),
        directSplitAfterSlivers: findWhitespaceMarks(directSplit.afterHtml),
        listHasDirectDelOrIns: listParse.content.querySelector("ul > del, ul > ins") !== null,
        nbspDeleted,
        nbspAddedBefore: nbspAddedSplit.beforeHtml,
        nbspAddedAfter: nbspAddedSplit.afterHtml,
      };
    });

    expect(result.previewUnifiedSlivers).toEqual([]);
    expect(result.previewBeforeSlivers).toEqual([]);
    expect(result.previewAfterSlivers).toEqual([]);
    expect(result.directAddedSlivers).toEqual([]);
    expect(result.directDeletedSlivers).toEqual([]);
    expect(result.directSplitBeforeSlivers).toEqual([]);
    expect(result.directSplitAfterSlivers).toEqual([]);
    expect(result.listHasDirectDelOrIns).toBe(false);
    expect(result.nbspDeleted).toContain("<del>&nbsp;</del>");
    expect(result.nbspAddedBefore).not.toContain("&nbsp;");
    expect(result.nbspAddedAfter).toContain("<ins>&nbsp;</ins>");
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

      // 4. Identical large documents (>= 142 blocks) stay unchanged with zero changes
      const largeDoc = Array.from({ length: 150 }, (_, index) => `Paragraph ${index + 1}.`).join(
        "\n\n",
      );
      const identicalLarge = buildMarkdownRichPreview({ before: largeDoc, after: largeDoc });

      // 5. Structured hunks without optional old_num/new_num infer line numbers instead of dropping lines
      const unnumberedHunks = buildMarkdownRichPreview({
        path: "NOTES.md",
        hunks: [
          {
            old_start: 10,
            old_count: 2,
            new_start: 10,
            new_count: 2,
            lines: [
              { type: "context", content: "# Heading" },
              { type: "delete", content: "Old line" },
              { type: "add", content: "New line" },
            ],
          },
        ],
      });

      return {
        trailingHasChanges: trailing?.hasChanges,
        trailingUnified: trailing?.unifiedHtml,
        trailingBefore: trailing?.beforeHtml,
        trailingAfter: trailing?.afterHtml,
        patchOnlyHtml: patchOnly.blocks.map((b) => b.unifiedHtml).join(""),
        patchOnlyChangedFlags: patchOnly.blocks.map((b) => b.hasChanges),
        pairChangedFlags: pair.blocks.map((b) => b.hasChanges),
        identicalLargeCount: identicalLarge.blocks.length,
        identicalLargeChanges: identicalLarge.blocks.filter((b) => b.hasChanges).length,
        unnumberedCount: unnumberedHunks.blocks.length,
        unnumberedHtml: unnumberedHunks.blocks.map((b) => b.unifiedHtml).join(""),
        unnumberedOldLines: unnumberedHunks.blocks.flatMap((b) => b.oldLines ?? []),
        unnumberedNewLines: unnumberedHunks.blocks.flatMap((b) => b.newLines ?? []),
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

    expect(result.identicalLargeCount).toBe(150);
    expect(result.identicalLargeChanges).toBe(0);

    expect(result.unnumberedCount).toBe(2);
    expect(result.unnumberedHtml).toContain("Heading");
    expect(result.unnumberedHtml).toContain("<del>Old</del>");
    expect(result.unnumberedHtml).toContain("<ins>New</ins>");
    expect(result.unnumberedOldLines).toEqual([10, 11]);
    expect(result.unnumberedNewLines).toEqual([10, 11]);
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

    // Flat Forge-style unified layout: added/deleted blocks use a left accent bar with zero radius
    // and zero top/bottom margin on first/last children inside `.kit-markdown-diff__block`.
    const unifiedBlockStyles = await demo
      .locator(".kit-markdown-diff__surface--unified .kit-markdown-diff__block")
      .first()
      .evaluate((el) => {
        const s = getComputedStyle(el);
        const firstChild = el.firstElementChild ? getComputedStyle(el.firstElementChild) : null;
        const lastChild = el.lastElementChild ? getComputedStyle(el.lastElementChild) : null;
        return {
          borderRadius: s.borderRadius,
          borderTopWidth: s.borderTopWidth,
          borderLeftWidth: s.borderLeftWidth,
          firstMarginTop: firstChild?.marginTop ?? null,
          lastMarginBottom: lastChild?.marginBottom ?? null,
        };
      });
    expect(unifiedBlockStyles.borderRadius).toBe("0px");
    expect(unifiedBlockStyles.borderTopWidth).toBe("0px");
    expect(unifiedBlockStyles.borderLeftWidth).toBe("3px");
    expect(unifiedBlockStyles.firstMarginTop).toBe("0px");
    expect(unifiedBlockStyles.lastMarginBottom).toBe("0px");

    // Switching to split view shows aligned before/after panes with accessible group roles
    // and flat Forge-style table/grid geometry.
    await page.getByRole("radio", { name: "Split" }).click();
    await expect(demo.locator(".kit-markdown-diff__surface--split")).toBeVisible();
    await expect(demo.locator(".kit-markdown-diff__split-header")).toBeVisible();
    await expect(demo.locator(".kit-markdown-diff__pane-label").first()).toBeHidden();
    await expect(
      demo.getByRole("group", { name: "Before markdown preview" }).first(),
    ).toBeVisible();
    await expect(demo.getByRole("group", { name: "After markdown preview" }).first()).toBeVisible();

    const splitStyles = await demo.evaluate((root) => {
      const label = root.querySelector(".kit-markdown-diff__split-label");
      const unchangedPane = root.querySelector(
        ".kit-markdown-diff__split-row:not(.kit-markdown-diff__row--changed) .kit-markdown-diff__pane--delete",
      );
      const changedBeforePane = root.querySelector(
        ".kit-markdown-diff__row--changed .kit-markdown-diff__pane--delete",
      );
      const changedAfterPane = root.querySelector(
        ".kit-markdown-diff__row--changed .kit-markdown-diff__pane--add",
      );
      return {
        labelTransform: label ? getComputedStyle(label).textTransform : null,
        unchangedBg: unchangedPane ? getComputedStyle(unchangedPane).backgroundColor : null,
        changedBeforeBg: changedBeforePane
          ? getComputedStyle(changedBeforePane).backgroundColor
          : null,
        changedAfterBg: changedAfterPane
          ? getComputedStyle(changedAfterPane).backgroundColor
          : null,
        paneRadius: changedAfterPane ? getComputedStyle(changedAfterPane).borderRadius : null,
        centerDivider: changedAfterPane ? getComputedStyle(changedAfterPane).borderLeftWidth : null,
      };
    });
    expect(splitStyles.labelTransform).toBe("none");
    expect(splitStyles.unchangedBg).toBe("rgba(0, 0, 0, 0)");
    expect(splitStyles.changedBeforeBg).not.toBe("rgba(0, 0, 0, 0)");
    expect(splitStyles.changedAfterBg).not.toBe("rgba(0, 0, 0, 0)");
    expect(splitStyles.paneRadius).toBe("0px");
    expect(splitStyles.centerDivider).toBe("1px");

    // At narrow viewports (<= 760px), hide the shared top headers and show per-pane labels.
    await page.setViewportSize({ width: 720, height: 900 });
    await expect(demo.locator(".kit-markdown-diff__split-header")).toBeHidden();
    await expect(
      demo.locator('[data-markdown-rich-side="before"] .kit-markdown-diff__pane-label').first(),
    ).toBeVisible();
    await expect(
      demo.locator('[data-markdown-rich-side="after"] .kit-markdown-diff__pane-label').first(),
    ).toBeVisible();
    await expect(
      demo.getByRole("group", { name: "Before markdown preview" }).first(),
    ).toBeVisible();
    await expect(demo.getByRole("group", { name: "After markdown preview" }).first()).toBeVisible();

    // Dark mode toggle keeps the component rendered without errors.
    await setTheme(page, { dark: true });
    await expect(demo.locator(".kit-markdown-diff__surface--split")).toBeVisible();
  });
});

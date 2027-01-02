import { expect, test } from "@playwright/test";
import { gotoPage, setTheme } from "./helpers.js";

test.describe("markdown-diff utilities", () => {
  test.beforeEach(async ({ page }) => gotoPage(page, "markdown-diff"));

  test("a toggled task changes its whole box", async ({ page }) => {
    const boxes = await page.evaluate(async () => {
      const { renderMarkdownSync } = await import("/src/lib/utils/markdown.ts");
      const { renderMarkdownDiff } = await import("/src/lib/utils/markdown-diff.ts");
      const root = document.createElement("div");
      root.innerHTML = renderMarkdownDiff(
        renderMarkdownSync("- [ ] ship it"),
        renderMarkdownSync("- [x] ship it"),
      );
      document.body.append(root);
      return Array.from(root.querySelectorAll("del, ins"), (change) => [
        change.tagName,
        getComputedStyle(change.querySelector(".kit-checkbox__glyph")!).opacity,
      ]);
    });
    expect(boxes).toEqual([
      ["DEL", "0"],
      ["INS", "1"],
    ]);
  });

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
          'class="kit-markdown-diff__mark kit-markdown-diff__block kit-markdown-diff__placeholder" aria-hidden="true"',
        ),
        splitAfterHasBlock: splitBlock.afterHtml.includes(
          '<ins class="kit-markdown-diff__mark kit-markdown-diff__block"><p>Added note</p></ins>',
        ),
        splitListPlaceholderText: splitListBefore.querySelector(
          'ul > li.kit-markdown-diff__placeholder[data-diff-kind="insert"] > ins',
        )?.textContent,
      };
    });

    expect(result.prose).toContain('<del class="kit-markdown-diff__mark">old</del>');
    expect(result.prose).toContain('<ins class="kit-markdown-diff__mark">new</ins>');
    expect(result.block).toContain(
      '<ins class="kit-markdown-diff__mark kit-markdown-diff__block"><p>Added note</p></ins>',
    );
    expect(result.link).toContain(
      '<del class="kit-markdown-diff__mark"><a href="/old">docs</a></del>',
    );
    expect(result.link).toContain(
      '<ins class="kit-markdown-diff__mark"><a href="/new">docs</a></ins>',
    );
    expect(result.paired).toContain(
      '<strong><del class="kit-markdown-diff__mark">beta</del><ins class="kit-markdown-diff__mark">two</ins></strong>',
    );
    expect(result.paired).toContain(
      '<code><del class="kit-markdown-diff__mark">gamma</del><ins class="kit-markdown-diff__mark">three</ins></code>',
    );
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
        const t = document.createElement("template");
        t.innerHTML = html;
        return Array.from(t.content.querySelectorAll("ins, del"))
          .filter((el) => el.children.length === 0 && /^\s*$/.test(el.textContent ?? ""))
          .map((el) => `${el.tagName.toLowerCase()}:${JSON.stringify(el.textContent)}`);
      };

      const preview = buildMarkdownRichPreview({
        before: "# Old heading\n\nRemoved paragraph.\n\n- Keep\n- Gone\n",
        after: "# New heading\n\n- Keep\n- Added\n\n> Added callout\n\nAdded trailing paragraph.\n",
      });
      const listHtml = renderMarkdownDiff(
        "<ul>\n<li>Keep</li>\n<li>Gone</li>\n</ul>\n",
        "<ul>\n<li>Keep</li>\n<li>Added</li>\n</ul>\n",
      );
      const listSplit = renderMarkdownSplitDiff(
        "<ul>\n<li>Keep</li>\n<li>Gone</li>\n</ul>\n",
        "<ul>\n<li>Keep</li>\n<li>Added</li>\n</ul>\n",
      );
      const listDoc = document.createElement("template");
      listDoc.innerHTML = listHtml;
      const htmlSamples = [
        ...preview.blocks.flatMap((b) => [b.unifiedHtml, b.beforeHtml, b.afterHtml]),
        renderMarkdownDiff("", "<h2>New</h2>\n<p>Added.</p>\n"),
        renderMarkdownDiff("<h2>Old</h2>\n<p>Old.</p>\n", ""),
        renderMarkdownDiff("<p>A</p>\n<p>B</p>", "<p>A</p>\n\n<p>B</p>"),
        listSplit.beforeHtml,
        listSplit.afterHtml,
      ];
      const nbspSplit = renderMarkdownSplitDiff("<p></p>", "<p>&nbsp;</p>");
      return {
        slivers: htmlSamples.flatMap(findWhitespaceMarks),
        listHasDirectDelOrIns: listDoc.content.querySelector("ul > del, ul > ins") !== null,
        nbspDeleted: renderMarkdownDiff("<p>&nbsp;</p>", "<p></p>"),
        nbspAddedBefore: nbspSplit.beforeHtml,
        nbspAddedAfter: nbspSplit.afterHtml,
      };
    });

    expect(result.slivers).toEqual([]);
    expect(result.listHasDirectDelOrIns).toBe(false);
    expect(result.nbspDeleted).toContain('<del class="kit-markdown-diff__mark">&nbsp;</del>');
    expect(result.nbspAddedBefore).not.toContain("&nbsp;");
    expect(result.nbspAddedAfter).toContain('<ins class="kit-markdown-diff__mark">&nbsp;</ins>');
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
    expect(result.patchOnlyHtml).toContain('<del class="kit-markdown-diff__mark">Old</del>');
    expect(result.patchOnlyHtml).toContain('<ins class="kit-markdown-diff__mark">New</ins>');
    expect(result.patchOnlyHtml).not.toContain("<hr");
    expect(result.patchOnlyChangedFlags).toEqual([false, true]);
    expect(result.pairChangedFlags).toEqual([false, false, true]);

    expect(result.identicalLargeCount).toBe(150);
    expect(result.identicalLargeChanges).toBe(0);

    expect(result.unnumberedCount).toBe(2);
    expect(result.unnumberedHtml).toContain("Heading");
    expect(result.unnumberedHtml).toContain('<del class="kit-markdown-diff__mark">Old</del>');
    expect(result.unnumberedHtml).toContain('<ins class="kit-markdown-diff__mark">New</ins>');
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

    const unified = await demo
      .locator(".kit-markdown-diff__surface--unified .kit-markdown-diff__block")
      .first()
      .evaluate((el) => {
        const s = getComputedStyle(el);
        return {
          radius: s.borderRadius,
          top: s.borderTopWidth,
          left: s.borderLeftWidth,
          firstTop: el.firstElementChild ? getComputedStyle(el.firstElementChild).marginTop : null,
          lastBottom: el.lastElementChild
            ? getComputedStyle(el.lastElementChild).marginBottom
            : null,
        };
      });
    expect(unified).toEqual({
      radius: "0px",
      top: "0px",
      left: "3px",
      firstTop: "0px",
      lastBottom: "0px",
    });

    // Switching to split view shows aligned before/after panes with accessible group roles.
    await page.getByRole("radio", { name: "Split" }).click();
    await expect(demo.locator(".kit-markdown-diff__surface--split")).toBeVisible();
    await expect(demo.locator(".kit-markdown-diff__split-header")).toBeVisible();
    await expect(demo.locator(".kit-markdown-diff__pane-label").first()).toBeHidden();
    await expect(
      demo.getByRole("group", { name: "Before markdown preview" }).first(),
    ).toBeVisible();
    await expect(demo.getByRole("group", { name: "After markdown preview" }).first()).toBeVisible();

    const split = await demo.evaluate((root) => {
      const style = (sel: string) => {
        const el = root.querySelector(sel);
        return el ? getComputedStyle(el) : null;
      };
      const changedAfter = style(".kit-markdown-diff__row--changed .kit-markdown-diff__pane--add");
      return {
        labelTransform: style(".kit-markdown-diff__split-label")?.textTransform,
        unchangedBg: style(
          ".kit-markdown-diff__split-row:not(.kit-markdown-diff__row--changed) .kit-markdown-diff__pane--delete",
        )?.backgroundColor,
        changedBeforeBg: style(".kit-markdown-diff__row--changed .kit-markdown-diff__pane--delete")
          ?.backgroundColor,
        changedAfterBg: changedAfter?.backgroundColor,
        paneRadius: changedAfter?.borderRadius,
        centerDivider: changedAfter?.borderLeftWidth,
      };
    });
    expect(split).toMatchObject({
      labelTransform: "none",
      unchangedBg: "rgba(0, 0, 0, 0)",
      paneRadius: "0px",
      centerDivider: "1px",
    });
    expect(split.changedBeforeBg).not.toBe("rgba(0, 0, 0, 0)");
    expect(split.changedAfterBg).not.toBe("rgba(0, 0, 0, 0)");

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

test.describe("markdown-diff section links", () => {
  test.beforeEach(async ({ page }) => gotoPage(page, "markdown-diff"));

  test("go to the heading in the link's own version", async ({ page }) => {
    const targets = await page.evaluate(async () => {
      const { mount, tick, unmount } = await import("/node_modules/.vite/deps/svelte.js");
      const { default: MarkdownDiff } = await import("/src/lib/components/MarkdownDiff.svelte");
      const filler = "Text.\n\n".repeat(3);
      const source = {
        before: `[Go](#setup-old)\n\n${filler}## Setup old\n`,
        after: `[Go](#setup-new)\n\n${filler}## Setup new\n`,
      };
      const seen: string[] = [];
      Element.prototype.scrollIntoView = function (this: Element) {
        const side = this.closest("[data-markdown-rich-side]");
        seen.push(`${side?.getAttribute("data-markdown-rich-side") ?? "unified"}: ${this.tagName}`);
      };
      for (const viewMode of ["unified", "split"] as const) {
        const target = document.body.appendChild(document.createElement("div"));
        const diff = mount(MarkdownDiff, { target, props: { source, viewMode } });
        await tick();
        for (const link of target.querySelectorAll<HTMLAnchorElement>(
          "a[href]:not(.kit-markdown-diff__placeholder *)",
        )) {
          link.click();
        }
        await unmount(diff);
        target.remove();
      }
      return { seen, hash: location.hash };
    });
    expect(targets).toEqual({
      seen: ["unified: H2", "unified: H2", "before: H2", "after: H2"],
      hash: "#markdown-diff",
    });
  });

  test("skip a list item or table row only the other version has", async ({ page }) => {
    const targets = await page.evaluate(async () => {
      const { mount, tick, unmount } = await import("/node_modules/.vite/deps/svelte.js");
      const { default: MarkdownDiff } = await import("/src/lib/components/MarkdownDiff.svelte");
      const list = (items: string[]) => `<ul>\n${items.join("\n")}\n</ul>`;
      const table = (rows: string[]) => `<table>\n<tbody>\n${rows.join("\n")}\n</tbody>\n</table>`;
      const item = (text: string) => `<li id="item">${text}</li>`;
      const row = (text: string) => `<tr id="row"><td>${text}</td></tr>`;
      const links = "[Item](#item) [Row](#row)";
      const source = {
        before: [
          links,
          list([item("Old item"), "<li>Kept</li>"]),
          table([row("Old row"), "<tr><td>Kept</td></tr>"]),
        ].join("\n\n"),
        after: [
          links,
          list(["<li>Kept</li>", item("New item")]),
          table(["<tr><td>Kept</td></tr>", row("New row")]),
        ].join("\n\n"),
      };
      const seen: string[] = [];
      Element.prototype.scrollIntoView = function (this: Element) {
        seen.push(this.textContent!.trim());
      };
      const host = document.body.appendChild(document.createElement("div"));
      const diff = mount(MarkdownDiff, { target: host, props: { source } });
      await tick();
      for (const link of host.querySelectorAll<HTMLAnchorElement>("a[href]")) link.click();
      await unmount(diff);
      host.remove();
      return seen;
    });
    expect(targets).toEqual(["New item", "New row"]);
  });

  test("treat the author's strikethrough as text, not as a removal", async ({ page }) => {
    const followed = await page.evaluate(async () => {
      const { mount, tick, unmount } = await import("/node_modules/.vite/deps/svelte.js");
      const { default: MarkdownDiff } = await import("/src/lib/components/MarkdownDiff.svelte");
      const link = "~~[Struck](#old-new-guide)~~";
      const source = {
        before: `${link}\n\n## ~~Old~~ New\n`,
        after: `${link}\n\n## ~~Old~~ New guide\n`,
      };
      let target = "";
      Element.prototype.scrollIntoView = function (this: Element) {
        target = this.tagName;
      };
      const host = document.body.appendChild(document.createElement("div"));
      const diff = mount(MarkdownDiff, { target: host, props: { source } });
      await tick();
      host.querySelector<HTMLAnchorElement>('a[href="#old-new-guide"]')!.click();
      await unmount(diff);
      host.remove();
      return target;
    });
    expect(followed).toBe("H2");
  });

  test("ignore a split side the document writes itself", async ({ page }) => {
    const followed = await page.evaluate(async () => {
      const { mount, tick, unmount } = await import("/node_modules/.vite/deps/svelte.js");
      const { default: MarkdownDiff } = await import("/src/lib/components/MarkdownDiff.svelte");
      const written = ["other", "before", "&quot;"]
        .map((side) => `<div data-markdown-rich-side="${side}"><a href="#setup">Go</a></div>`)
        .join("\n\n");
      const source = { before: `${written}\n\n## Setup\n`, after: `${written}\n\n## Setup\n` };
      const seen: string[] = [];
      Element.prototype.scrollIntoView = function (this: Element) {
        seen.push(this.tagName);
      };
      for (const viewMode of ["unified", "split"] as const) {
        const target = document.body.appendChild(document.createElement("div"));
        const diff = mount(MarkdownDiff, { target, props: { source, viewMode } });
        await tick();
        for (const link of target.querySelectorAll<HTMLAnchorElement>('a[href="#setup"]')) {
          link.click();
        }
        await unmount(diff);
        target.remove();
      }
      return seen;
    });
    // Three links in the unified view, then three on each split side.
    expect(followed).toEqual(Array(9).fill("H2"));
  });
});

test.describe("markdown-diff edge cases", () => {
  test.beforeEach(async ({ page }) => gotoPage(page, "markdown-diff"));

  test("renders and aligns patch hunks independently so moved blocks and unclosed fences stay accurate", async ({
    page,
  }) => {
    const result = await page.evaluate(async () => {
      const { buildMarkdownRichPreview } = await import("/src/lib/utils/markdown-rich-preview.ts");

      // 1. Warning deleted in hunk 1 and added in hunk 2 with blank context lines
      const movedPatch = [
        "diff --git a/README.md b/README.md",
        "--- a/README.md",
        "+++ b/README.md",
        "@@ -4,3 +4,2 @@",
        " ",
        "-Warning: back up your data before upgrading.",
        " ",
        "@@ -48,2 +47,3 @@",
        " ",
        "+Warning: back up your data before upgrading.",
        " ",
        "",
      ].join("\n");
      const moved = buildMarkdownRichPreview({ path: "README.md", patch: movedPatch });

      // 2. Unclosed code fence in hunk 1 must not swallow hunk 2's heading
      const unclosedFencePatch = [
        "diff --git a/README.md b/README.md",
        "--- a/README.md",
        "+++ b/README.md",
        "@@ -1,3 +1,3 @@",
        " ```ts",
        "-const oldVal = 1;",
        "+const newVal = 2;",
        " const keep = true;",
        "@@ -22,3 +22,3 @@",
        " ## Deployment",
        "-Run old deploy.",
        "+Run new deploy.",
        "",
      ].join("\n");
      const unclosed = buildMarkdownRichPreview({ path: "README.md", patch: unclosedFencePatch });

      // 3. Unclosed code fence in hunk 1 must not hide a reference definition in hunk 3
      const refAcrossHunksPatch = [
        "diff --git a/README.md b/README.md",
        "--- a/README.md",
        "+++ b/README.md",
        "@@ -1,2 +1,2 @@",
        " ```ts",
        "-const a = 1;",
        "+const a = 2;",
        "@@ -20,2 +20,2 @@",
        "-See [old guide][doc-link].",
        "+See [new guide][doc-link].",
        "@@ -60,1 +60,1 @@",
        " [doc-link]: https://example.com/guide",
        "",
      ].join("\n");
      const refAcrossHunks = buildMarkdownRichPreview({
        path: "README.md",
        patch: refAcrossHunksPatch,
      });

      return {
        movedChanges: moved.blocks.filter((b) => b.hasChanges).length,
        movedHtml: moved.blocks.map((b) => b.unifiedHtml),
        unclosedHtml: unclosed.blocks.map((b) => b.unifiedHtml).join(""),
        refAcrossHunksHtml: refAcrossHunks.blocks.map((b) => b.unifiedHtml).join(""),
      };
    });

    expect(result.movedChanges).toBe(2);
    expect(result.movedHtml[0]).toContain("<del");
    expect(result.movedHtml[0]).toContain("Warning: back up your data before upgrading.");
    expect(result.movedHtml[1]).toContain("<ins");
    expect(result.movedHtml[1]).toContain("Warning: back up your data before upgrading.");
    expect(result.unclosedHtml).toContain("<h2>Deployment</h2>");
    expect(result.unclosedHtml).toContain('<del class="kit-markdown-diff__mark">old</del>');
    expect(result.unclosedHtml).toContain('<ins class="kit-markdown-diff__mark">new</ins>');
    expect(result.refAcrossHunksHtml).toContain('href="https://example.com/guide"');
  });

  test("replaces changed Mermaid blocks whole so diagrams render cleanly in unified and split views", async ({
    page,
  }) => {
    const result = await page.evaluate(async () => {
      const { createMarkdownRenderer } = await import("/src/lib/utils/markdown.ts");
      const { mermaidCodeFence, initMarkdownMermaidRendering } =
        await import("/src/lib/utils/markdown-mermaid.ts");
      const { buildMarkdownRichPreview } = await import("/src/lib/utils/markdown-rich-preview.ts");

      const renderer = createMarkdownRenderer({ codeFence: mermaidCodeFence });
      const preview = buildMarkdownRichPreview(
        {
          before: "```mermaid\ngraph TD\n  A[Old] --> B[End]\n```\n",
          after: "```mermaid\ngraph TD\n  A[New] --> B[End]\n```\n",
        },
        { renderer },
      );

      const block = preview.blocks[0]!;
      const parse = (html: string) => {
        const template = document.createElement("template");
        template.innerHTML = html;
        return template.content;
      };
      const unified = parse(block.unifiedHtml);
      const before = parse(block.beforeHtml);
      const after = parse(block.afterHtml);

      // Added-only diagram must strip `.mermaid` from the hidden split placeholder.
      const addedOnly = buildMarkdownRichPreview(
        {
          before: "Intro.\n",
          after: "Intro.\n\n```mermaid\ngraph TD\n  X --> Y\n```\n",
        },
        { renderer },
      );
      const addedPlaceholderMermaid = parse(addedOnly.blocks[1]!.beforeHtml).querySelectorAll(
        "pre.mermaid",
      ).length;

      // Verify Mermaid actually renders SVGs into split panes without parse errors.
      const host = document.body.appendChild(document.createElement("div"));
      host.innerHTML = `<div class="before">${block.beforeHtml}</div><div class="after">${block.afterHtml}</div>`;
      const rendered = new Promise<void>((resolve) => {
        const check = () => {
          if (host.querySelectorAll('[data-mermaid-rendered="true"]').length >= 2) {
            observer.disconnect();
            resolve();
          }
        };
        const observer = new MutationObserver(check);
        observer.observe(host, { subtree: true, attributes: true, childList: true });
        check();
      });
      const controller = initMarkdownMermaidRendering(host);
      await rendered;
      const beforeSvg = host.querySelector(".before svg") !== null;
      const afterSvg = host.querySelector(".after svg") !== null;
      controller.disconnect();
      host.remove();

      return {
        unifiedMermaidCount: unified.querySelectorAll("pre.mermaid").length,
        unifiedMarksInsideMermaid: unified.querySelectorAll("pre.mermaid del, pre.mermaid ins")
          .length,
        beforeMermaidCount: before.querySelectorAll("pre.mermaid").length,
        beforePlaceholders: before.querySelectorAll(".kit-markdown-diff__placeholder").length,
        afterMermaidCount: after.querySelectorAll("pre.mermaid").length,
        afterPlaceholders: after.querySelectorAll(".kit-markdown-diff__placeholder").length,
        addedPlaceholderMermaid,
        beforeSvg,
        afterSvg,
      };
    });

    expect(result.unifiedMermaidCount).toBe(2);
    expect(result.unifiedMarksInsideMermaid).toBe(0);
    expect(result.beforeMermaidCount).toBe(1);
    expect(result.beforePlaceholders).toBe(0);
    expect(result.afterMermaidCount).toBe(1);
    expect(result.afterPlaceholders).toBe(0);
    expect(result.addedPlaceholderMermaid).toBe(0);
    expect(result.beforeSvg).toBe(true);
    expect(result.afterSvg).toBe(true);
  });

  test("opens closed details blocks that hold body changes or are wholly added or removed", async ({
    page,
  }) => {
    const result = await page.evaluate(async () => {
      const { buildMarkdownRichPreview } = await import("/src/lib/utils/markdown-rich-preview.ts");
      const preview = buildMarkdownRichPreview({
        before: [
          "<details><summary>Logs</summary>\n\nOld line inside logs.\n\n</details>",
          "<details><summary>Unchanged</summary>\n\nSame body.\n\n</details>",
          "<details><summary>Old title</summary>\n\nSame body.\n\n</details>",
          "<details><summary>Removed block</summary>\n\nRemoved body.\n\n</details>",
        ].join("\n\n"),
        after: [
          "<details><summary>Logs</summary>\n\nNew line inside logs.\n\n</details>",
          "<details><summary>Unchanged</summary>\n\nSame body.\n\n</details>",
          "<details><summary>New title</summary>\n\nSame body.\n\n</details>",
          "<details><summary>Added block</summary>\n\nAdded body.\n\n</details>",
        ].join("\n\n"),
      });

      const whollyAdded = buildMarkdownRichPreview({
        before: "Intro.\n",
        after:
          "Intro.\n\n<details><summary>New notes</summary>\n\nHidden added text.\n\n</details>\n",
      });
      const whollyRemoved = buildMarkdownRichPreview({
        before:
          "Intro.\n\n<details><summary>Old notes</summary>\n\nHidden removed text.\n\n</details>\n",
        after: "Intro.\n",
      });

      const isOpen = (html: string) => {
        const t = document.createElement("template");
        t.innerHTML = html;
        return t.content.querySelector("details")?.hasAttribute("open") ?? false;
      };

      return {
        bodyChangedUnifiedOpen: isOpen(preview.blocks[0]!.unifiedHtml),
        bodyChangedBeforeOpen: isOpen(preview.blocks[0]!.beforeHtml),
        bodyChangedAfterOpen: isOpen(preview.blocks[0]!.afterHtml),
        unchangedOpen: isOpen(preview.blocks[1]!.unifiedHtml),
        summaryOnlyChangedOpen: isOpen(preview.blocks[2]!.unifiedHtml),
        whollyAddedUnifiedOpen: isOpen(whollyAdded.blocks[1]!.unifiedHtml),
        whollyAddedAfterOpen: isOpen(whollyAdded.blocks[1]!.afterHtml),
        whollyRemovedUnifiedOpen: isOpen(whollyRemoved.blocks[1]!.unifiedHtml),
        whollyRemovedBeforeOpen: isOpen(whollyRemoved.blocks[1]!.beforeHtml),
      };
    });

    expect(result).toEqual({
      bodyChangedUnifiedOpen: true,
      bodyChangedBeforeOpen: true,
      bodyChangedAfterOpen: true,
      unchangedOpen: false,
      summaryOnlyChangedOpen: false,
      whollyAddedUnifiedOpen: true,
      whollyAddedAfterOpen: true,
      whollyRemovedUnifiedOpen: true,
      whollyRemovedBeforeOpen: true,
    });
  });

  test("renders a patch hunk starting deep inside a Markdown table as a table", async ({
    page,
  }) => {
    const result = await page.evaluate(async () => {
      const { buildMarkdownRichPreview } = await import("/src/lib/utils/markdown-rich-preview.ts");
      const deepTablePatch = [
        "diff --git a/DATA.md b/DATA.md",
        "--- a/DATA.md",
        "+++ b/DATA.md",
        "@@ -12,5 +12,5 @@",
        " | Row 10 | Alpha |",
        " | Row 11 | Beta |",
        "-| Row 12 | Old |",
        "+| Row 12 | New |",
        " | Row 13 | Gamma |",
        " | Row 14 | Delta |",
        "",
      ].join("\n");
      const preview = buildMarkdownRichPreview({ path: "DATA.md", patch: deepTablePatch });
      const html = preview.blocks.map((b) => b.unifiedHtml).join("");
      const t = document.createElement("template");
      t.innerHTML = html;

      const delimiterStartPatch = [
        "diff --git a/DATA.md b/DATA.md",
        "--- a/DATA.md",
        "+++ b/DATA.md",
        "@@ -2,3 +2,3 @@",
        " | --- | ---: |",
        "-| Item | 10 |",
        "+| Item | 20 |",
        "",
      ].join("\n");
      const delimiterPreview = buildMarkdownRichPreview({
        path: "DATA.md",
        patch: delimiterStartPatch,
      });
      const dt = document.createElement("template");
      dt.innerHTML = delimiterPreview.blocks.map((b) => b.unifiedHtml).join("");

      const delimiterColChangePatch = [
        "diff --git a/DATA.md b/DATA.md",
        "--- a/DATA.md",
        "+++ b/DATA.md",
        "@@ -2,2 +2,2 @@",
        "-| --- | --- |",
        "-| Item | 10 |",
        "+| --- | --- | ---: |",
        "+| Item | 10 | USD |",
        "",
      ].join("\n");
      const delimiterColChange = buildMarkdownRichPreview({
        path: "DATA.md",
        patch: delimiterColChangePatch,
      });
      const colBefore = document.createElement("template");
      colBefore.innerHTML = delimiterColChange.blocks.map((b) => b.beforeHtml).join("");
      const colAfter = document.createElement("template");
      colAfter.innerHTML = delimiterColChange.blocks.map((b) => b.afterHtml).join("");

      return {
        hasTable: t.content.querySelector("table") !== null,
        hasThead: t.content.querySelector("thead") !== null,
        rowCount: t.content.querySelectorAll("tbody tr").length,
        deletedText: t.content.querySelector("tbody td del")?.textContent,
        insertedText: t.content.querySelector("tbody td ins")?.textContent,
        oldLines: preview.blocks.flatMap((b) => b.oldLines ?? []),
        delimiterHasThead: dt.content.querySelector("thead") !== null,
        delimiterAlign: dt.content.querySelector("tbody td:nth-child(2)")?.getAttribute("align"),
        colBeforeIsTable: colBefore.content.querySelector("table") !== null,
        colBeforeCells: colBefore.content.querySelectorAll(
          "tbody tr:first-child td:not(.kit-markdown-diff__placeholder)",
        ).length,
        colBeforeHasPipeText: (colBefore.content.textContent ?? "").includes("| --- |"),
        colAfterIsTable: colAfter.content.querySelector("table") !== null,
        colAfterCells: colAfter.content.querySelectorAll(
          "tbody tr:first-child td:not(.kit-markdown-diff__placeholder)",
        ).length,
      };
    });

    expect(result.hasTable).toBe(true);
    expect(result.hasThead).toBe(false);
    expect(result.rowCount).toBe(5);
    expect(result.deletedText).toBe("Old");
    expect(result.insertedText).toBe("New");
    expect(result.oldLines).toEqual([12, 13, 14, 15, 16]);
    expect(result.delimiterHasThead).toBe(false);
    expect(result.delimiterAlign).toBe("right");
    expect(result.colBeforeIsTable).toBe(true);
    expect(result.colBeforeCells).toBe(2);
    expect(result.colBeforeHasPipeText).toBe(false);
    expect(result.colAfterIsTable).toBe(true);
    expect(result.colAfterCells).toBe(3);
  });

  test("honors explicit table cell alignment visually in MarkdownDiff split and unified views", async ({
    page,
  }) => {
    const result = await page.evaluate(async () => {
      const { mount, tick, unmount } = await import("/node_modules/.vite/deps/svelte.js");
      const { default: MarkdownDiff } = await import("/src/lib/components/MarkdownDiff.svelte");
      const source = {
        before: "| Item | Price | Note |\n| --- | --- | --- |\n| Pen | $2 | ok |\n",
        after: "| Item | Price | Note |\n| --- | ---: | :---: |\n| Pen | $2 | ok |\n",
      };
      const host = document.body.appendChild(document.createElement("div"));
      const split = mount(MarkdownDiff, { target: host, props: { source, viewMode: "split" } });
      await tick();
      const alignOf = (selector: string) => {
        const el = host.querySelector(selector);
        return el ? getComputedStyle(el).textAlign : null;
      };
      const splitAlign = {
        beforePriceTh: alignOf('[data-markdown-rich-side="before"] thead th:nth-child(2)'),
        beforePriceTd: alignOf('[data-markdown-rich-side="before"] tbody td:nth-child(2)'),
        afterPriceTh: alignOf('[data-markdown-rich-side="after"] thead th:nth-child(2)'),
        afterPriceTd: alignOf('[data-markdown-rich-side="after"] tbody td:nth-child(2)'),
        afterNoteTh: alignOf('[data-markdown-rich-side="after"] thead th:nth-child(3)'),
        afterNoteTd: alignOf('[data-markdown-rich-side="after"] tbody td:nth-child(3)'),
      };
      await unmount(split);

      const unified = mount(MarkdownDiff, {
        target: host,
        props: { source, viewMode: "unified" },
      });
      await tick();
      const unifiedAlign = {
        thCount: host.querySelectorAll("thead th").length,
        tdCount: host.querySelectorAll("tbody td").length,
        priceTd: alignOf("tbody td:nth-child(2)"),
        noteTd: alignOf("tbody td:nth-child(3)"),
      };
      await unmount(unified);
      host.remove();
      return { splitAlign, unifiedAlign };
    });

    expect(result.splitAlign).toEqual({
      beforePriceTh: "left",
      beforePriceTd: "left",
      afterPriceTh: "right",
      afterPriceTd: "right",
      afterNoteTh: "center",
      afterNoteTd: "center",
    });
    expect(result.unifiedAlign).toEqual({
      thCount: 3,
      tdCount: 3,
      priceTd: "right",
      noteTd: "center",
    });
  });

  test("keeps two columns when only a table column's alignment changes", async ({ page }) => {
    const result = await page.evaluate(async () => {
      const { buildMarkdownRichPreview } = await import("/src/lib/utils/markdown-rich-preview.ts");
      const preview = buildMarkdownRichPreview({
        before: "| Item | Price |\n| --- | --- |\n| Pen | $2 |\n",
        after: "| Item | Price |\n| --- | ---: |\n| Pen | $2 |\n",
      });
      const block = preview.blocks[0]!;
      const inspect = (html: string) => {
        const t = document.createElement("template");
        t.innerHTML = html;
        return {
          thCount: t.content.querySelectorAll("thead th").length,
          tdCount: t.content.querySelectorAll("tbody td").length,
          thAlign: t.content.querySelector("thead th:nth-child(2)")?.getAttribute("align"),
          tdAlign: t.content.querySelector("tbody td:nth-child(2)")?.getAttribute("align"),
        };
      };
      return {
        unified: inspect(block.unifiedHtml),
        before: inspect(block.beforeHtml),
        after: inspect(block.afterHtml),
      };
    });

    expect(result.unified).toEqual({
      thCount: 2,
      tdCount: 2,
      thAlign: "right",
      tdAlign: "right",
    });
    expect(result.before).toEqual({
      thCount: 2,
      tdCount: 2,
      thAlign: null,
      tdAlign: null,
    });
    expect(result.after).toEqual({
      thCount: 2,
      tdCount: 2,
      thAlign: "right",
      tdAlign: "right",
    });
  });

  test("rewrites srcset on picture sources and images via rewriteImageSrc", async ({ page }) => {
    const result = await page.evaluate(async () => {
      const { renderMarkdownDiff, renderMarkdownSplitDiff } =
        await import("/src/lib/utils/markdown-diff.ts");

      const picture =
        '<picture><source media="(prefers-color-scheme: dark)" srcset="./logo-dark.png 1x, ./logo-dark@2x.png 2x"><img src="./logo-light.png" srcset="./logo-light.png 1x, ./logo-light@2x.png 2x" alt="Logo"></picture>';

      const split = renderMarkdownSplitDiff(picture, picture, {
        rewriteImageSrc: (src, side) => `/assets/${side}/${src.replace(/^\.\//, "")}`,
      });
      const hostile = renderMarkdownDiff(picture, `${picture}<p>Added</p>`, {
        rewriteImageSrc: () => "javascript:alert(1)",
      });

      const dropSome = renderMarkdownDiff(picture, picture, {
        rewriteImageSrc: (src) => (src.includes("@2x") ? "" : undefined),
      });
      const dropAll = renderMarkdownDiff(picture, picture, {
        rewriteImageSrc: () => "",
      });

      const extract = (html: string) => {
        const t = document.createElement("template");
        t.innerHTML = html;
        return {
          sourceSrcset: t.content.querySelector("source")?.getAttribute("srcset"),
          imgSrc: t.content.querySelector("img")?.getAttribute("src"),
          imgSrcset: t.content.querySelector("img")?.getAttribute("srcset"),
        };
      };

      return {
        before: extract(split.beforeHtml),
        after: extract(split.afterHtml),
        dropSome: extract(dropSome),
        dropAll: extract(dropAll),
        hostile,
      };
    });

    expect(result.before).toEqual({
      sourceSrcset: "/assets/before/logo-dark.png 1x, /assets/before/logo-dark@2x.png 2x",
      imgSrc: "/assets/before/logo-light.png",
      imgSrcset: "/assets/before/logo-light.png 1x, /assets/before/logo-light@2x.png 2x",
    });
    expect(result.after).toEqual({
      sourceSrcset: "/assets/after/logo-dark.png 1x, /assets/after/logo-dark@2x.png 2x",
      imgSrc: "/assets/after/logo-light.png",
      imgSrcset: "/assets/after/logo-light.png 1x, /assets/after/logo-light@2x.png 2x",
    });
    expect(result.dropSome).toEqual({
      sourceSrcset: "./logo-dark.png 1x",
      imgSrc: "./logo-light.png",
      imgSrcset: "./logo-light.png 1x",
    });
    expect(result.dropAll).toEqual({
      sourceSrcset: null,
      imgSrc: "",
      imgSrcset: null,
    });
    expect(result.hostile).not.toContain("javascript:");
  });

  test("replaces div-rooted custom codeFence viewers and inline SVG elements atomically", async ({
    page,
  }) => {
    const result = await page.evaluate(async () => {
      const { createMarkdownRenderer, escapeHtml } = await import("/src/lib/utils/markdown.ts");
      const { buildMarkdownRichPreview } = await import("/src/lib/utils/markdown-rich-preview.ts");
      const { renderMarkdownDiff } = await import("/src/lib/utils/markdown-diff.ts");

      const renderer = createMarkdownRenderer({
        codeFence: (code, lang) =>
          lang === "chart"
            ? `<div class="chart-viewer"><p>${escapeHtml(code)}</p></div>`
            : undefined,
      });

      const preview = buildMarkdownRichPreview(
        {
          before: "```chart\nseries: 1, 2\n```\n\n```ts\nconst oldVal = 1;\n```\n",
          after: "```chart\nseries: 1, 3\n```\n\n```ts\nconst newVal = 2;\n```\n",
        },
        { renderer },
      );

      const parse = (html: string) => {
        const t = document.createElement("template");
        t.innerHTML = html;
        return t.content;
      };

      const chartUnified = parse(preview.blocks[0]!.unifiedHtml);
      const chartBefore = parse(preview.blocks[0]!.beforeHtml);
      const chartAfter = parse(preview.blocks[0]!.afterHtml);
      const codeUnified = parse(preview.blocks[1]!.unifiedHtml);

      const svgDiff = parse(
        renderMarkdownDiff(
          '<svg viewBox="0 0 100 20"><text x="0" y="15">Old label</text></svg>',
          '<svg viewBox="0 0 100 20"><text x="0" y="15">New label</text></svg>',
        ),
      );

      return {
        chartUnifiedCount: chartUnified.querySelectorAll(".chart-viewer").length,
        chartUnifiedMarksInside: chartUnified.querySelectorAll(
          ".chart-viewer del, .chart-viewer ins",
        ).length,
        chartHasInternalAttr: chartUnified.querySelector("[data-kit-code-fence]") !== null,
        chartBeforeCount: chartBefore.querySelectorAll(".chart-viewer").length,
        chartBeforePlaceholders: chartBefore.querySelectorAll(".kit-markdown-diff__placeholder")
          .length,
        chartAfterCount: chartAfter.querySelectorAll(".chart-viewer").length,
        codeWordDiffDel: codeUnified.querySelector("pre code del")?.textContent,
        codeWordDiffIns: codeUnified.querySelector("pre code ins")?.textContent,
        svgCount: svgDiff.querySelectorAll("svg").length,
        svgMarksInside: svgDiff.querySelectorAll("svg del, svg ins").length,
      };
    });

    expect(result).toEqual({
      chartUnifiedCount: 2,
      chartUnifiedMarksInside: 0,
      chartHasInternalAttr: false,
      chartBeforeCount: 1,
      chartBeforePlaceholders: 0,
      chartAfterCount: 1,
      codeWordDiffDel: "oldVal",
      codeWordDiffIns: "newVal",
      svgCount: 2,
      svgMarksInside: 0,
    });
  });

  test("adding or removing an HTML comment does not count as a change", async ({ page }) => {
    const result = await page.evaluate(async () => {
      const { buildMarkdownRichPreview } = await import("/src/lib/utils/markdown-rich-preview.ts");
      const added = buildMarkdownRichPreview({
        before: "# Intro\n\nBody text.\n",
        after: "# Intro\n\n<!-- Review next week -->\n\nBody text.\n",
      });
      const removed = buildMarkdownRichPreview({
        before: "# Intro\n\n<!-- Old note -->\n\nBody text.\n",
        after: "# Intro\n\nBody text.\n",
      });
      return {
        addedChanges: added.blocks.filter((b) => b.hasChanges).length,
        addedBlocks: added.blocks.length,
        removedChanges: removed.blocks.filter((b) => b.hasChanges).length,
        removedBlocks: removed.blocks.length,
      };
    });

    expect(result).toEqual({
      addedChanges: 0,
      addedBlocks: 2,
      removedChanges: 0,
      removedBlocks: 2,
    });
  });

  test("marks unified whole-block deletions and insertions with minus and plus edge signs", async ({
    page,
  }) => {
    const signs = await page.evaluate(async () => {
      const { mount, tick, unmount } = await import("/node_modules/.vite/deps/svelte.js");
      const { default: MarkdownDiff } = await import("/src/lib/components/MarkdownDiff.svelte");
      const host = document.body.appendChild(document.createElement("div"));
      const diff = mount(MarkdownDiff, {
        target: host,
        props: {
          source: {
            before: "- Item one\n- Item two\n",
            after: "> Replaced with a quote.\n",
          },
        },
      });
      await tick();
      const delBlock = host.querySelector("del.kit-markdown-diff__block")!;
      const insBlock = host.querySelector("ins.kit-markdown-diff__block")!;
      const out = {
        delContent: getComputedStyle(delBlock, "::before").content,
        insContent: getComputedStyle(insBlock, "::before").content,
      };
      await unmount(diff);
      host.remove();
      return out;
    });

    expect(signs.delContent).toContain("\u2212");
    expect(signs.insContent).toContain("+");
  });
});

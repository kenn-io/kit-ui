import { expect, test } from "@playwright/test";
import { clipboardReader, contrastOf, gotoPage, setTheme } from "./helpers.js";

// Markdown pipeline security + rendering acceptance
// (docs/components/code-block.md). The sanitizer runs against real
// DOMPurify in the page; the pipeline is imported through the Vite dev
// server.

async function render(page: import("@playwright/test").Page, source: string): Promise<string> {
  return page.evaluate(async (raw) => {
    const mod = await import("/src/lib/utils/markdown.ts");
    return mod.renderMarkdown(raw) as Promise<string>;
  }, source);
}

test.describe("render cache", () => {
  test.beforeEach(async ({ page }) => gotoPage(page, "markdown"));

  test("bounded LRU by source characters", async ({ page }) => {
    const manySources = await page.evaluate(async () => {
      const { createMarkdownRenderer } = await import("/src/lib/utils/markdown.ts");
      let parses = 0;
      const renderer = createMarkdownRenderer({
        tokenizer: {
          paragraph() {
            parses++;
            return false;
          },
        },
      });
      const sources = Array.from({ length: 1000 }, (_, i) => `Message ${i} `.padEnd(5 * 1024, "x"));
      for (const source of sources) await renderer.render(source);
      const before = parses;
      for (const source of sources) await renderer.render(source);
      return { before, after: parses };
    });
    expect(manySources).toEqual({
      before: 1000,
      after: 1000,
    });

    const atCharacterLimit = await page.evaluate(async () => {
      const { createMarkdownRenderer } = await import("/src/lib/utils/markdown.ts");
      let parses = 0;
      const renderer = createMarkdownRenderer({
        tokenizer: {
          html() {
            parses++;
            return false;
          },
        },
      });
      // Four sources of 2 * 1024 * 1024 characters fill the budget exactly.
      const source = (id: string) => `<!--${id}${"文".repeat(2 * 1024 * 1024 - 8)}-->`;
      const [a, b, c, d] = [source("a"), source("b"), source("c"), source("d")];
      for (const text of [a, b, c, d]) await renderer.render(text);
      await renderer.render(a);
      const atLimit = parses;
      await renderer.render("<!--new-->");
      for (const text of [a, c, d]) await renderer.render(text);
      const retained = parses;
      await renderer.render(b);
      return { atLimit, retained, afterEvicted: parses };
    });
    expect(atCharacterLimit).toEqual({ atLimit: 4, retained: 5, afterEvicted: 6 });

    const oversizedSource = await page.evaluate(async () => {
      const { createMarkdownRenderer } = await import("/src/lib/utils/markdown.ts");
      let parses = 0;
      const renderer = createMarkdownRenderer({
        tokenizer: {
          html() {
            parses++;
            return false;
          },
        },
      });
      await renderer.render("<!--keep-->");
      const oversized = `<!--${"x".repeat(8 * 1024 * 1024)}-->`;
      const html = await renderer.render(oversized);
      await renderer.render(oversized);
      await renderer.render("<!--keep-->");
      return { html, parses };
    });
    expect(oversizedSource).toEqual({ html: "", parses: 3 });
  });

  test("failed renders leave the cache", async ({ page }) => {
    const retry = await page.evaluate(async () => {
      const { createMarkdownRenderer } = await import("/src/lib/utils/markdown.ts");
      const source = `<!--${"x".repeat(4 * 1024 * 1024 - 7)}-->`;
      const resident = `<!--${"y".repeat(2 * 1024 * 1024 - 7)}-->`;
      let fail = true;
      let parses = 0;
      const renderer = createMarkdownRenderer({
        tokenizer: {
          html(src) {
            parses++;
            if (src === source && fail) throw new Error("try again");
            return false;
          },
        },
      });
      await renderer.render(resident);
      const error = await renderer.render(source).catch((error: Error) => error.message);
      fail = false;
      const html = await renderer.render(source);
      await renderer.render(source);
      const afterRetry = parses;
      await renderer.render(resident);
      return { error, html, afterRetry, afterResident: parses };
    });
    expect(retry).toEqual({ error: "try again", html: "", afterRetry: 3, afterResident: 3 });

    const evictionRace = await page.evaluate(async () => {
      const { createMarkdownRenderer } = await import("/src/lib/utils/markdown.ts");
      let parses = 0;
      const renderer = createMarkdownRenderer({
        tokenizer: {
          html() {
            if (++parses === 1) throw new Error("first attempt failed");
            return false;
          },
        },
      });
      // Queue eviction and replacement before the rejection cleanup runs.
      const first = renderer.render("<!--retry-->").catch((error: Error) => error.message);
      const a = renderer.render(`<!--a${"x".repeat(4 * 1024 * 1024 - 8)}-->`);
      const b = renderer.render(`<!--b${"x".repeat(4 * 1024 * 1024 - 8)}-->`);
      const replacement = renderer.render("<!--retry-->");
      const results = await Promise.all([first, a, b, replacement]);
      await renderer.render("<!--retry-->");
      return { results, parses };
    });
    expect(evictionRace).toEqual({ results: ["first attempt failed", "", "", ""], parses: 4 });
  });
});

for (const method of ["render", "renderSync"] as const) {
  test(`${method} combines extensions and tokenizer overrides around a sanitized wrapped diff`, async ({
    page,
  }) => {
    await gotoPage(page, "markdown");
    const html = await page.evaluate(async (method) => {
      const { createMarkdownRenderer, escapeHtml } = await import("/src/lib/utils/markdown.ts");
      const renderer = createMarkdownRenderer({
        extensions: [
          {
            name: "itemRef",
            level: "inline",
            start(src) {
              return src.indexOf("@item");
            },
            tokenizer(src) {
              if (!src.startsWith("@item")) return;
              return { type: "itemRef", raw: "@item", text: "Item" };
            },
            renderer() {
              return '<a href="https://example.com/items/1">Item</a>';
            },
          },
        ],
        tokenizer: {
          paragraph(src) {
            const boundary = src.indexOf("\n<current_file_diff>");
            // Yield only when the diff ends the current paragraph.
            if (boundary < 0 || src.slice(0, boundary).includes("\n\n")) return false;
            const text = src.slice(0, boundary);
            return {
              type: "paragraph",
              raw: `${text}\n`,
              text,
              tokens: this.lexer.inline(text),
            };
          },
          html(src) {
            const match = /^<current_file_diff>[\s\S]*?<\/current_file_diff>/.exec(src);
            if (!match) return false;
            return {
              type: "html",
              raw: match[0],
              pre: false,
              block: true,
              text: `<pre onclick="alert(1)">${escapeHtml(match[0])}</pre>\n`,
            };
          },
        },
      });
      return renderer[method](
        "Intro.\n\nBefore **default** @item.\n<current_file_diff>\ndiff --git a/example.py b/example.py\n-    # FIXME: replace this\n+    new_value\n</current_file_diff>\nAfter **default** @item.",
      );
    }, method);
    expect(html).toBe(
      '<p>Intro.</p>\n<p>Before <strong>default</strong> <a href="https://example.com/items/1">Item</a>.</p>\n<pre>&lt;current_file_diff&gt;\ndiff --git a/example.py b/example.py\n-    # FIXME: replace this\n+    new_value\n&lt;/current_file_diff&gt;</pre>\n<p>After <strong>default</strong> <a href="https://example.com/items/1">Item</a>.</p>\n',
    );
  });

  test(`${method} propagates tokenizer callback errors`, async ({ page }) => {
    await gotoPage(page, "markdown");
    const message = await page.evaluate(async (method) => {
      const { createMarkdownRenderer } = await import("/src/lib/utils/markdown.ts");
      const renderer = createMarkdownRenderer({
        tokenizer: {
          paragraph() {
            throw new Error("tokenizer failed");
          },
        },
      });
      try {
        const result = renderer[method]("Paragraph.");
        if (method === "renderSync") return "renderSync returned";
        await result;
        return "render resolved";
      } catch (error) {
        return (error as Error).message;
      }
    }, method);
    expect(message).toBe("tokenizer failed");
  });

  test(`${method} preserves source line breaks by default`, async ({ page }) => {
    await gotoPage(page, "markdown");
    const html = await page.evaluate(async (method) => {
      const { createMarkdownRenderer } = await import("/src/lib/utils/markdown.ts");
      return createMarkdownRenderer()[method]("First line\nsecond line.");
    }, method);
    expect(html).toBe("<p>First line<br>second line.</p>\n");
  });

  test(`${method} allows soft breaks while keeping explicit breaks and code lines`, async ({
    page,
  }) => {
    await gotoPage(page, "markdown");
    const result = await page.evaluate(async (method) => {
      const { createMarkdownRenderer } = await import("/src/lib/utils/markdown.ts");
      const renderer = createMarkdownRenderer({ breaks: false });
      const html = await renderer[method](
        "First line\nsecond line.\n\nTwo spaces  \nnext line.\n\nBackslash\\\nnext line.\n\n```text\none\ntwo\n```",
      );
      const doc = new DOMParser().parseFromString(html, "text/html");
      return {
        paragraphs: [...doc.querySelectorAll("p")].map((p) => p.innerHTML),
        code: doc.querySelector("pre code")?.textContent,
      };
    }, method);
    expect(result).toEqual({
      paragraphs: [
        "First line\nsecond line.",
        "Two spaces<br>next line.",
        "Backslash<br>next line.",
      ],
      code: "one\ntwo",
    });
  });
}

test.describe("sanitization", () => {
  test.beforeEach(async ({ page }) => gotoPage(page, "markdown"));

  test("shows placeholders, generic types, and unmatched tags as written", async ({ page }) => {
    for (const source of [
      "cp <source> <dest> and read <input>",
      "<div>\n<!--unfinished",
      "The handler returns Promise<User> but the caller expects Array<User>, and <div> is never closed.",
    ]) {
      const html = await render(page, source);
      const text = await page.evaluate(
        (value) => new DOMParser().parseFromString(value, "text/html").body.textContent.trim(),
        html,
      );
      expect(text).toBe(source);
    }
  });

  test("preserves supported markup, comments, and code spans", async ({ page }) => {
    for (const [source, expected] of [
      [
        "<details>\n<summary>More</summary>\n\nbody\n\n</details>",
        "<details>\n<summary>More</summary>",
      ],
      ["Use <b>Promise<B></b>", "Use <b>Promise&lt;B&gt;</b>"],
      ["Run <SPAN>here</span> now", "Run <span>here</span> now"],
      ["one</br>two", "one<br>two"],
      ['<div align="center"class="x">hi</div>', '<div align="center" class="x">hi</div>'],
      ["a <b><i>word</b></i>", "<b><i>word</i></b>"],
      ["a <!-- hidden --> word", "a  word"],
      ['a <svg><path d="M0 0" /></svg>', '<svg><path d="M0 0"></path></svg>'],
      ["a `<ref>`", "<code>&lt;ref&gt;</code>"],
    ] as const) {
      expect(await render(page, source)).toContain(expected);
    }
  });

  test("ignores closing tags and comment openers inside closed scripts", async ({ page }) => {
    for (const source of ["const s = '</div>';", 'var s = "<!--";']) {
      const html = await render(page, `<div>before<script>${source}</script>after</div>`);
      expect.soft(html.trim()).toBe("<div>beforeafter</div>");
    }
  });

  test("removes mixed-case script pairs and their contents", async ({ page }) => {
    const html = await render(page, 'x <SCRIPT> <img src="x.gif"> </script> y');
    expect(html.trim()).toBe("<p>x  y</p>");
  });

  test("removes closed scripts without rendering markup inside them", async ({ page }) => {
    const html = await render(
      page,
      `before <script> var a = '<img src="x.gif">'; var s = '<script>'; </script> after`,
    );
    expect(html.trim()).toBe("<p>before  after</p>");
  });

  test("an unclosed script keeps the rest of its block literal", async ({ page }) => {
    const html = await render(page, "<script><script><b>text</b>");
    expect(html.trim()).toBe("&lt;script&gt;&lt;script&gt;&lt;b&gt;text&lt;/b&gt;");
  });

  test("a script can close in a later HTML block", async ({ page }) => {
    const html = await render(page, "<div>before<script>hidden\n\n</script>after</div>");
    expect(html).toContain("<div>beforeafter</div>");
  });

  test("an unmatched script leaves later text and links visible", async ({ page }) => {
    const html = await render(page, "run <script> <args...> x\n\nkenn://example/item");
    expect(html).toContain("run &lt;script&gt; &lt;args...&gt; x");
    expect(html).toContain('<a href="kenn://example/item">kenn://example/item</a>');
    expect(html).not.toContain("<script");
  });

  test("pairs tags across separately rendered blocks", async ({ page }) => {
    const html = await page.evaluate(async () => {
      const { renderMarkdownBlocks } = await import("/src/lib/utils/markdown.ts");
      return renderMarkdownBlocks("<div>\n\n<ref>\n\n</div>")
        .map((block) => block.html)
        .join("");
    });
    expect(html).toContain("<div>");
    expect(html).toContain("&lt;ref&gt;");
    expect(html).not.toContain("&lt;div");
  });

  test("trims long trailing punctuation suffixes from bare addresses", async ({ page }) => {
    const results = await page.evaluate(async () => {
      const { createMarkdownRenderer } = await import("/src/lib/utils/markdown.ts");
      const renderer = createMarkdownRenderer();
      return [")".repeat(10_000), ".)".repeat(5_000)].map((suffix) => {
        const input = `kenn://a/b${suffix}`;
        const root = document.createElement("div");
        root.innerHTML = renderer.renderSync(input);
        const link = root.querySelector("a");
        return {
          links: root.querySelectorAll("a").length,
          href: link?.getAttribute("href"),
          linkText: link?.textContent,
          textMatches: root.querySelector("p")?.textContent === input,
        };
      });
    });
    for (const result of results) {
      expect(result).toEqual({
        links: 1,
        href: "kenn://a/b",
        linkText: "kenn://a/b",
        textMatches: true,
      });
    }
  });

  test("preserves bare destinations and respects their boundaries", async ({ page }) => {
    const html = await render(
      page,
      "kenn://example/item?x=1&amp; kenn://example/item#title&amp;copy; kenn://notes/aaaaaaaa/aaaaaaaaaaaaaaaaaaaaaaaaaa?project=example&amp;record=example kenn://example/item#title&amp;copy;=2 kenn://example/item_ [kenn://example/item] kenn://example/item. kenn://example/item). kenn://example/item(a) kenn://a/(b)) kenn://a/b.) kenn://a/c\\. xkenn://example/item .kenn://example/item +kenn://example/item -kenn://example/item kenn://? [kenn://a](kenn://a) kenn://example/item`code` kenn://example/item[details](https://example.org) <code>kenn://example/item</code>",
    );
    const links = await page.evaluate((markup) => {
      const root = document.createElement("div");
      root.innerHTML = markup;
      return [...root.querySelectorAll("a")].map((link) => ({
        href: link.getAttribute("href"),
        text: link.textContent,
      }));
    }, html);
    expect(links).toEqual([
      { href: "kenn://example/item?x=1&", text: "kenn://example/item?x=1&" },
      { href: "kenn://example/item#title&copy;", text: "kenn://example/item#title&copy;" },
      {
        href: "kenn://notes/aaaaaaaa/aaaaaaaaaaaaaaaaaaaaaaaaaa?project=example&record=example",
        text: "kenn://notes/aaaaaaaa/aaaaaaaaaaaaaaaaaaaaaaaaaa?project=example&record=example",
      },
      {
        href: "kenn://example/item#title&copy;=2",
        text: "kenn://example/item#title&copy;=2",
      },
      { href: "kenn://example/item_", text: "kenn://example/item_" },
      { href: "kenn://example/item", text: "kenn://example/item" },
      { href: "kenn://example/item", text: "kenn://example/item" },
      { href: "kenn://example/item", text: "kenn://example/item" },
      { href: "kenn://example/item(a)", text: "kenn://example/item(a)" },
      { href: "kenn://a/(b)", text: "kenn://a/(b)" },
      { href: "kenn://a/b", text: "kenn://a/b" },
      { href: "kenn://a/c", text: "kenn://a/c" },
      { href: "kenn://a", text: "kenn://a" },
      { href: "kenn://example/item", text: "kenn://example/item" },
      { href: "kenn://example/item", text: "kenn://example/item" },
      { href: "https://example.org", text: "details" },
    ]);
    expect(html).toContain(
      '<a href="kenn://example/item">kenn://example/item</a><code>code</code>',
    );
    expect(html).toContain("<code>kenn://example/item</code>");
  });

  test("allows app addresses only in link destinations", async ({ page }) => {
    const html = await render(
      page,
      '[x](foo://bar) [note](kenn://example/note) <kenn://example/note> <img src="kenn://example/item"><form action="kenn://example/item"><button>go</button></form> [bad](kenn:example) [empty](kenn://?)',
    );
    expect(html).toContain("<a>x</a>");
    expect(html).toContain('<a href="kenn://example/note">note</a>');
    expect(html).toContain('<a href="kenn://example/note">kenn://example/note</a>');
    expect(html).toContain("<img>");
    expect(html).toContain("<form>");
    expect(html).toContain("<a>bad</a>");
    expect(html).toContain("<a>empty</a>");
  });

  test("strips script vectors, style tags, and non-shiki inline styles", async ({ page }) => {
    const html = await render(
      page,
      [
        '<img src=x onerror="alert(1)">',
        "<style>body{display:none}</style>",
        '<div style="position:fixed">styled</div>',
        "<script>alert(2)</script>",
      ].join("\n\n"),
    );
    expect(html).not.toContain("onerror");
    expect(html).not.toContain("<style");
    expect(html).not.toContain("<script");
    expect(html).not.toContain("position:fixed");
  });

  test("keeps shiki dual-theme styles but strips the trust marker", async ({ page }) => {
    const html = await render(page, "```js\nconst a = 1;\n```");
    expect(html).toContain("shiki");
    expect(html).toContain("--shiki-light:");
    expect(html).toContain("--shiki-dark:");
    expect(html).not.toContain("data-kit-shiki");
  });

  test("faked shiki markup cannot smuggle styles (no nonce)", async ({ page }) => {
    const html = await render(
      page,
      '<pre class="shiki"><span style="--shiki-light:#123456">x</span></pre>',
    );
    expect(html).not.toContain("--shiki-light");
  });

  test("target-bearing links get rel noopener", async ({ page }) => {
    const html = await render(page, 'x: <a href="https://x.com" target="_blank">x</a>');
    expect(html).toContain('rel="noopener noreferrer"');
  });
});

test("a document cannot place or forge a highlighted fence's marker", async ({ page }) => {
  await gotoPage(page, "markdown");
  const forged = await render(
    page,
    '<pre data-kit-shiki="a:0"></pre>\n\n```js\nlet x = \'<pre data-kit-shiki="b:0"></pre>\';\n```',
  );
  const blocks = await page.evaluate((html) => {
    const template = document.createElement("template");
    template.innerHTML = html;
    return Array.from(template.content.querySelectorAll("pre"), (pre) => ({
      marker: pre.getAttribute("data-kit-shiki"),
      text: pre.textContent,
    }));
  }, forged);
  expect(blocks).toEqual([
    { marker: null, text: "" },
    { marker: null, text: "let x = '<pre data-kit-shiki=\"b:0\"></pre>';" },
  ]);
});

test("a growing document keeps the blocks that did not change", async ({ page }) => {
  await gotoPage(page, "markdown");
  const steps = await page.evaluate(async () => {
    const { htmlPatcher } = await import("/src/lib/utils/html-patcher.ts");
    const root = document.createElement("div");
    const patch = htmlPatcher(root);
    const first = "<p>one</p>\n<p>two</p>\n";

    patch(`${first}<p>thr</p>`);
    const [one, two, three] = root.children;
    // An app wraps a finished block and adds to it, as the image buttons do.
    const wrapper = document.createElement("span");
    two!.before(wrapper);
    wrapper.append(two!, "added");
    patch(`${first}<p>three</p>\n<p>four</p>`);
    const grown = root.innerHTML;
    const kept = [root.children[0] === one, wrapper.contains(two!), root.contains(three!)];

    patch("<p>one</p>\n<p>2</p>");
    const changed = root.innerHTML;

    // Text with escapes has no known end in the source, so it is replaced.
    patch("a &amp; b<p>one</p>");
    patch("a &amp; b<p>one</p><p>two</p>");
    const escaped = root.innerHTML;
    // Markup the parser corrects must not be split.
    patch("<p>x<p>y");
    patch("<p>x<p>y<p>z");
    const corrected = root.innerHTML;
    patch("");
    return { grown, kept, changed, escaped, corrected, empty: root.innerHTML };
  });
  expect(steps).toEqual({
    grown: "<p>one</p>\n<span><p>two</p>added</span>\n<p>three</p>\n<p>four</p>",
    kept: [true, true, false],
    changed: "<p>one</p>\n<p>2</p>",
    escaped: "a &amp; b<p>one</p><p>two</p>",
    corrected: "<p>x</p><p>y</p><p>z</p>",
    empty: "",
  });
});

test("GitHub alerts render as titled notes without the marker", async ({ page }) => {
  await gotoPage(page, "markdown");
  const html = await render(page, "> [!WARNING]\n> Rotate **keys** first.\n\n> plain quote");
  const doc = await page.evaluate((markup) => {
    const root = document.createElement("div");
    root.innerHTML = markup;
    const alert = root.querySelector(".kit-markdown-alert");
    return {
      className: alert?.className,
      role: alert?.getAttribute("role"),
      title: alert?.querySelector(".kit-markdown-alert__title")?.textContent,
      strong: alert?.querySelector("strong")?.textContent,
      text: alert?.textContent,
      quotes: root.querySelectorAll("blockquote").length,
    };
  }, html);
  expect(doc.className).toBe("kit-markdown-alert kit-markdown-alert--warning");
  expect(doc.role).toBe("note");
  expect(doc.title).toBe("Warning");
  expect(doc.strong).toBe("keys");
  expect(doc.text).not.toContain("[!WARNING]");
  expect(doc.quotes).toBe(1);
});

test("alert options localize titles or turn alerts off", async ({ page }) => {
  await gotoPage(page, "markdown");
  const result = await page.evaluate(async () => {
    const { createMarkdownRenderer } = await import("/src/lib/utils/markdown.ts");
    const source = "> [!TIP]\n> body";
    return {
      localized: await createMarkdownRenderer({ alertLabels: { tip: "Astuce" } }).render(source),
      fallback: await createMarkdownRenderer({
        alertLabels: { tip: undefined, warning: " " },
      }).render(`${source}\n\n> [!WARNING]\n> body`),
      off: await createMarkdownRenderer({ alerts: false }).render(source),
    };
  });
  expect(result.localized).toContain("</svg>Astuce</p>");
  // Undefined or blank overrides keep the default titles instead of failing.
  expect(result.fallback).toContain("</svg>Tip</p>");
  expect(result.fallback).toContain("</svg>Warning</p>");
  expect(result.off).toContain("<blockquote>");
  expect(result.off).toContain("[!TIP]");
});

test("every kind keeps GitHub's color in every theme", async ({ page }) => {
  await gotoPage(page, "markdown");
  const alerts = page.getByTestId("markdown-alerts");
  const themes = await page.evaluate(async () => {
    const { KIT_THEMES } = await import("/src/lib/stores/theme.svelte.ts");
    return ["", ...KIT_THEMES.map((theme) => theme.name)];
  });
  // Blue, green, purple, amber, and red; red wraps past 360 degrees.
  const ranges = [
    [190, 235],
    [80, 175],
    [240, 315],
    [20, 60],
    [340, 375],
  ] as const;
  for (const theme of themes) {
    for (const dark of [false, true]) {
      for (const highContrast of [false, true]) {
        await setTheme(page, { dark, highContrast });
        const colors = await alerts.evaluate((root, name) => {
          if (name) document.documentElement.dataset["kitTheme"] = name;
          else delete document.documentElement.dataset["kitTheme"];
          const probe = document.createElement("span");
          probe.style.color = "var(--accent-blue)";
          root.append(probe);
          const blue = getComputedStyle(probe).color;
          probe.remove();
          return {
            blue,
            icons: [...root.querySelectorAll("svg")].map((svg) => getComputedStyle(svg).color),
          };
        }, theme);
        const label = `${theme || "default"} ${dark ? "dark" : "light"}${highContrast ? " high contrast" : ""}`;
        expect(colors.icons).toHaveLength(ranges.length);
        for (const [index, [from, to]] of ranges.entries()) {
          const [r = 0, g = 0, b = 0] = colors.icons[index]!.match(/\d+/g)!.map(Number);
          const max = Math.max(r, g, b);
          const span = max - Math.min(r, g, b);
          let hue =
            max === r
              ? (60 * (g - b)) / span
              : max === g
                ? 120 + (60 * (b - r)) / span
                : 240 + (60 * (r - g)) / span;
          // Count from just below the range so that red's hues compare.
          if (hue < from - 20) hue += 360;
          expect(hue, `${label} kind ${index}`).toBeGreaterThanOrEqual(from);
          expect(hue, `${label} kind ${index}`).toBeLessThanOrEqual(to);
        }
        // High contrast swaps in its own blue, and Note follows it.
        if (highContrast) expect(colors.icons[0], label).toBe(colors.blue);
      }
    }
  }
});

test("a note's text stays under its title among an app's paragraph styles", async ({ page }) => {
  await gotoPage(page, "markdown");
  await page.addStyleTag({
    content: "[data-app] .kit-markdown :is(p, pre, ul, li, blockquote) { margin: 2em 0; }",
  });
  const result = await page.evaluate(async () => {
    const { createMarkdownRenderer } = await import("/src/lib/utils/markdown.ts");
    const renderer = createMarkdownRenderer();
    // Each case is a note's first block and the element that holds its first words.
    const cases = [
      ["paragraph", "> a", "p:not(.kit-markdown-alert__title)"],
      ["tight list", "> - a\n> - b", "li"],
      ["spaced list", "> - a\n>\n> - b", "li p"],
      ["code block", "> ```\n> a\n> ```", "pre"],
      ["nested quote", "> > a", "blockquote p"],
    ] as const;
    const app = document.createElement("div");
    app.dataset["app"] = "";
    document.body.append(app);
    const gaps: Record<string, number> = {};
    let laterMargin = "";
    for (const [name, block, selector] of cases) {
      app.innerHTML = `<div class="kit-markdown">${await renderer.render(`> [!NOTE]\n${block}`)}</div>`;
      const title = app.querySelector(".kit-markdown-alert__title")!;
      const first = app.querySelector(`.kit-markdown-alert ${selector}`)!;
      gaps[name] = first.getBoundingClientRect().top - title.getBoundingClientRect().bottom;
      if (name === "spaced list") {
        laterMargin = getComputedStyle(app.querySelector("li + li p")!).marginTop;
      }
    }
    app.remove();
    return { gaps, laterMargin };
  });
  for (const [name, gap] of Object.entries(result.gaps)) {
    expect(gap, name).toBeLessThanOrEqual(8);
  }
  // Later items keep the app's spacing.
  expect(result.laterMargin).not.toBe("0px");
});

test("a block after a list item's text keeps the app's space above it", async ({ page }) => {
  await gotoPage(page, "markdown");
  await page.addStyleTag({
    content: "[data-app] .kit-markdown :is(p, pre, ul, li, blockquote) { margin: 2em 0; }",
  });
  const margins = await page.evaluate(async () => {
    const { createMarkdownRenderer } = await import("/src/lib/utils/markdown.ts");
    const renderer = createMarkdownRenderer();
    const cases = [
      ["code block", "> - First line\n>   ```\n>   code\n>   ```", "pre"],
      ["nested list", "> - First line\n>   - nested", "ul"],
      ["nested quote", "> - First line\n>   > quoted", "blockquote"],
    ] as const;
    const app = document.createElement("div");
    app.dataset["app"] = "";
    document.body.append(app);
    const found: Record<string, string> = {};
    for (const [name, block, selector] of cases) {
      app.innerHTML = `<div class="kit-markdown">${await renderer.render(`> [!NOTE]\n${block}`)}</div>`;
      found[name] = getComputedStyle(app.querySelector(`li > ${selector}`)!).marginTop;
    }
    app.remove();
    return found;
  });
  for (const [name, margin] of Object.entries(margins)) {
    expect(margin, name).not.toBe("0px");
  }
});

test("a note's title reset holds against an app's deeper paragraph rule", async ({ page }) => {
  await gotoPage(page, "markdown");
  await page.addStyleTag({ content: ".app .kit-markdown .prose p { margin: 1.5em 0; }" });
  const gap = await page.evaluate(async () => {
    const { createMarkdownRenderer } = await import("/src/lib/utils/markdown.ts");
    const html = await createMarkdownRenderer().render("> [!NOTE]\n> a");
    const app = document.createElement("div");
    app.className = "app";
    app.innerHTML = `<div class="kit-markdown"><div class="prose">${html}</div></div>`;
    document.body.append(app);
    const title = app.querySelector(".kit-markdown-alert__title")!;
    const top = title.nextElementSibling!.getBoundingClientRect().top;
    const found = top - title.getBoundingClientRect().bottom;
    app.remove();
    return found;
  });
  expect(gap).toBeLessThanOrEqual(8);
});

test("high contrast without a named theme overrides an app's note color", async ({ page }) => {
  await gotoPage(page, "markdown");
  await page.addStyleTag({
    content: ":root, :root.dark { --accent-blue: #7a3cc8; --accent-note: #c2185b; }",
  });
  const alerts = page.getByTestId("markdown-alerts");
  for (const dark of [false, true]) {
    await setTheme(page, { dark, highContrast: true });
    const colors = await alerts.evaluate((root) => {
      delete document.documentElement.dataset["kitTheme"];
      const probe = document.createElement("span");
      probe.style.color = "var(--accent-blue)";
      root.append(probe);
      const blue = getComputedStyle(probe).color;
      probe.remove();
      return { blue, note: getComputedStyle(root.querySelector("svg")!).color };
    });
    expect(colors.note, dark ? "dark" : "light").toBe(colors.blue);
  }
});

test("gallery alerts keep readable text in both themes", async ({ page }) => {
  await gotoPage(page, "markdown");
  const alerts = page.getByTestId("markdown-alerts").locator(".kit-markdown-alert");
  await expect(alerts).toHaveCount(5);
  for (const dark of [false, true]) {
    await setTheme(page, { dark });
    for (const alert of await alerts.all()) {
      expect(await contrastOf(alert.locator(".kit-markdown-alert__title"))).toBeGreaterThanOrEqual(
        4.5,
      );
      expect(await contrastOf(alert.locator("p").nth(1))).toBeGreaterThanOrEqual(4.5);
    }
  }
});

test("gallery markdown switches code colors with the theme", async ({ page }) => {
  await gotoPage(page, "markdown");
  const span = page.locator(".kit-markdown pre.shiki span[style]").first();
  await span.waitFor();

  await setTheme(page, { dark: false });
  const light = await span.evaluate((el) => getComputedStyle(el).color);
  await setTheme(page, { dark: true });
  const dark = await span.evaluate((el) => getComputedStyle(el).color);
  expect(light).not.toBe(dark);
});

test.describe("CodeBlock", () => {
  test.beforeEach(async ({ page }) => gotoPage(page, "code-block"));

  test("highlights async and numbers lines", async ({ page }) => {
    const numbered = page.locator(".kit-code-block--line-numbers").first();
    await expect(numbered.locator("pre.shiki")).toBeVisible();
    const lines = numbered.locator(".line");
    expect(await lines.count()).toBeGreaterThan(1);
  });

  test("wrap toggle is an aria-pressed toggle that soft-wraps", async ({ page }) => {
    const block = page.locator(".kit-code-block").first();
    const toggle = block.getByRole("button", { name: "Toggle line wrap" });
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(block.locator("pre").first()).toHaveCSS("white-space", "pre-wrap");
  });

  test("copy button announces the copied state", async ({ page, context }) => {
    const readClipboard = await clipboardReader(page, context);
    const block = page.locator(".kit-code-block").first();
    const copy = block.getByRole("button", { name: "Copy code" });
    await copy.click();
    await expect(block.getByRole("button", { name: "Copied" })).toBeVisible();
    expect(await readClipboard()).toContain("interface Session");
  });
});

test.describe("app hooks", () => {
  test.beforeEach(async ({ page }) => gotoPage(page, "markdown"));

  test("forms whose inputs shadow element methods still render", async ({ page }) => {
    const output = await page.evaluate(async () => {
      const { createMarkdownRenderer } = await import("/src/lib/utils/markdown.ts");
      const renderer = createMarkdownRenderer();
      const source = '<form data-task-index="0"><input name="getAttribute"></form>';
      return [
        await renderer.render(source),
        renderer.renderSync(source),
        ...renderer.renderBlocks(source).map((block) => block.html),
      ].join("");
    });
    expect(output).toContain("<form>");
    expect(output).not.toContain("data-task-index");
  });

  test("task overrides number in document order and leave quoted tasks disabled", async ({
    page,
  }) => {
    const boxes = await page.evaluate(async () => {
      const mod = await import("/src/lib/utils/markdown.ts");
      const renderer = mod.createMarkdownRenderer({
        perRender: () => {
          let tasks = 0;
          let depth = 0;
          return {
            renderer: {
              checkbox({ checked }) {
                const index = tasks++;
                return mod.markdownCheckboxHtml(checked, depth ? undefined : index);
              },
              listitem(item) {
                return `<li draggable="true">${this.parser.parse(item.tokens)}</li>`;
              },
              blockquote(token) {
                depth++;
                try {
                  return (
                    mod.markdownAlertRenderer().blockquote!.call(this, token) ||
                    `<blockquote>${this.parser.parse(token.tokens)}</blockquote>`
                  );
                } finally {
                  depth--;
                }
              },
            },
          };
        },
      });
      const root = document.createElement("div");
      root.innerHTML = await renderer.render(
        "- [ ] a\n  - [x] b\n\n> - [ ] quoted\n\n> [!NOTE]\n> - [x] noted\n\n- [ ] c",
      );
      return {
        inputs: Array.from(root.querySelectorAll("input"), (input) => ({
          index: input.dataset["taskIndex"] ?? null,
          checked: input.checked,
          disabled: input.disabled,
        })),
        draggable: root.querySelectorAll('li[draggable="true"]').length,
        notes: root.querySelectorAll(".kit-markdown-alert").length,
      };
    });
    expect(boxes).toEqual({
      inputs: [
        { index: "0", checked: false, disabled: false },
        { index: "1", checked: true, disabled: false },
        { index: null, checked: false, disabled: true },
        { index: null, checked: true, disabled: true },
        { index: "4", checked: false, disabled: false },
      ],
      draggable: 5,
      notes: 1,
    });
  });

  test("task boxes are named for screen readers", async ({ page }) => {
    await page.evaluate(async () => {
      const mod = await import("/src/lib/utils/markdown.ts");
      const root = document.createElement("div");
      root.id = "named";
      root.innerHTML =
        (await mod.renderMarkdown("- [x] read-only")) + mod.markdownCheckboxHtml(false, 0);
      document.body.append(root);
    });
    const boxes = page.locator("#named").getByRole("checkbox");
    await expect(boxes).toHaveCount(2);
    for (const box of await boxes.all()) await expect(box).toHaveAccessibleName("Task");
  });

  test("source HTML cannot fake a task number", async ({ page }) => {
    const boxes = await page.evaluate(async () => {
      const mod = await import("/src/lib/utils/markdown.ts");
      const renderer = mod.createMarkdownRenderer({
        perRender: () => ({
          renderer: {
            checkbox: ({ checked }) => mod.markdownCheckboxHtml(checked, 0),
            heading: () => `<h2 ${mod.markdownTaskIndexAttribute(1)}>drag</h2>`,
          },
        }),
      });
      const root = document.createElement("div");
      root.innerHTML = await renderer.render(
        '# x\n\n- [ ] real\n\n<input type="checkbox" data-task-index="0">\n\n' +
          '<p data-task-index="forged:0">fake</p>',
      );
      return Array.from(root.querySelectorAll("[data-task-index]"), (element) => [
        element.tagName,
        element.getAttribute("data-task-index"),
      ]);
    });
    expect(boxes).toEqual([
      ["H2", "1"],
      ["INPUT", "0"],
    ]);
  });

  test("each render starts its own state", async ({ page }) => {
    const indexes = await page.evaluate(async () => {
      const mod = await import("/src/lib/utils/markdown.ts");
      const renderer = mod.createMarkdownRenderer({
        perRender: () => {
          let tasks = 0;
          return {
            renderer: {
              checkbox: ({ checked }) => mod.markdownCheckboxHtml(checked, tasks++),
            },
          };
        },
      });
      const read = (html: string) =>
        Array.from(html.matchAll(/data-task-index="(\d+)"/g), (match) => match[1]);
      // The fence makes each render wait on a grammar before it draws.
      const source = (name: string) => `- [ ] ${name}\n\n\`\`\`ts\n1\n\`\`\`\n\n- [ ] two`;
      const [first, second] = await Promise.all([
        renderer.render(source("first")),
        renderer.render(source("second")),
      ]);
      const blocks = renderer.renderBlocks("- [ ] a\n\ntext\n\n- [ ] b");
      return [read(first), read(second), read(blocks.map((block) => block.html).join(""))];
    });
    expect(indexes).toEqual([
      ["0", "1"],
      ["0", "1"],
      ["0", "1"],
    ]);
  });

  test("apps change the sanitized document", async ({ page }) => {
    const result = await page.evaluate(async () => {
      const { createMarkdownRenderer } = await import("/src/lib/utils/markdown.ts");
      const data = "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'/>";
      const renderer = createMarkdownRenderer({
        perRender: () => {
          const token = crypto.randomUUID();
          return {
            renderer: {
              image: ({ text }) =>
                text === "made" ? `<img alt="made" data-app="${token}" src="${data}">` : false,
            },
            afterSanitize(root) {
              for (const image of root.querySelectorAll('img[src^="data:"]')) {
                if (image.getAttribute("data-app") !== token) image.remove();
              }
            },
          };
        },
      });
      const failing = createMarkdownRenderer({
        perRender: () => ({
          afterSanitize: () => {
            throw new Error("hook failed");
          },
        }),
      });
      const root = document.createElement("div");
      root.innerHTML = await renderer.render(
        `![made](x)\n\n<img alt="raw" src="${data.replaceAll("<", "%3C")}">`,
      );
      return {
        images: Array.from(root.querySelectorAll("img"), (image) => image.alt),
        error: await failing.render("text").catch((error: Error) => error.message),
      };
    });
    expect(result).toEqual({ images: ["made"], error: "hook failed" });
  });

  test("apps see and change highlighted code after sanitizing", async ({ page }) => {
    const result = await page.evaluate(async () => {
      const { createMarkdownRenderer } = await import("/src/lib/utils/markdown.ts");
      const renderer = createMarkdownRenderer({
        perRender: () => ({
          afterSanitize(root) {
            for (const block of root.querySelectorAll("pre.shiki")) {
              block.setAttribute("data-code", block.textContent ?? "");
            }
          },
        }),
      });
      const root = document.createElement("div");
      root.innerHTML = await renderer.render("```js\nlet a = 1;\n```\n\n```js\nlet b = 2;\n```");
      return {
        code: Array.from(root.querySelectorAll("pre"), (pre) => [
          pre.getAttribute("data-code"),
          pre.textContent,
        ]),
        colored: root.querySelectorAll('pre.shiki span[style*="--shiki-light"]').length > 0,
        marked: root.innerHTML.includes("data-kit-shiki"),
      };
    });
    expect(result).toEqual({
      code: [
        ["let a = 1;", "let a = 1;"],
        ["let b = 2;", "let b = 2;"],
      ],
      colored: true,
      marked: false,
    });
  });

  test("lexMarkdown lists nested task items in document order", async ({ page }) => {
    const lines = await page.evaluate(async () => {
      const { lexMarkdown } = await import("/src/lib/utils/markdown.ts");
      return lexMarkdown("- [ ] a\n  - [x] b\n\n> - [ ] quoted\n\n- [ ] c")
        .filter((token) => token.type === "list_item" && token["task"])
        .map((token) => token.raw.split("\n", 1)[0]);
    });
    expect(lines).toEqual(["- [ ] a", "- [x] b", "- [ ] quoted", "- [ ] c"]);
  });

  test("diagrams, reference extensions, and link overrides work together", async ({ page }) => {
    const html = await page.evaluate(async () => {
      const { createMarkdownRenderer } = await import("/src/lib/utils/markdown.ts");
      const { mermaidCodeFence } = await import("/src/lib/utils/markdown-mermaid.ts");
      const renderer = createMarkdownRenderer({
        codeFence: mermaidCodeFence,
        perRender: () => ({
          extensions: [
            {
              name: "reference",
              level: "inline",
              start: (src) => src.indexOf("#"),
              tokenizer(src) {
                const match = /^#(\d+)/.exec(src);
                return match ? { type: "reference", raw: match[0], id: match[1] } : undefined;
              },
              renderer: (token) => `<a data-reference="${token["id"]}">${token.raw}</a>`,
            },
          ],
          renderer: {
            link({ href, tokens }) {
              return `<a href="/go?to=${href}">${this.parser.parseInline(tokens)}</a>`;
            },
          },
        }),
      });
      return renderer.render("```mermaid\ngraph TD; a-->b\n```\n\nSee #12 and [docs](/docs).");
    });
    expect(html).toContain('<pre class="mermaid">');
    expect(html).toContain('<a data-reference="12">#12</a>');
    expect(html).toContain('<a href="/go?to=/docs">docs</a>');
  });

  test("notes and task boxes look the same outside Markdown", async ({ page }) => {
    await page.evaluate(async () => {
      const { renderMarkdown } = await import("/src/lib/utils/markdown.ts");
      const root = document.createElement("div");
      root.id = "plain";
      root.innerHTML = await renderMarkdown(
        '> [!TIP]\n> body\n\n- [x] done\n\n<input type="checkbox">typed',
      );
      document.body.append(root);
      const inside = document.createElement("div");
      inside.id = "inside";
      inside.className = "kit-markdown";
      // Carry the component's scoping class so its rules apply.
      inside.classList.add(
        ...Array.from(document.querySelector(".kit-markdown")!.classList).filter((name) =>
          name.startsWith("svelte-"),
        ),
      );
      inside.innerHTML = root.innerHTML;
      document.body.append(inside);
    });
    const styles = (id: string) =>
      page.locator(id).evaluate((root) => {
        const read = (selector: string, properties: string[]) => {
          const style = getComputedStyle(root.querySelector(selector)!);
          return properties.map((property) => style.getPropertyValue(property));
        };
        return {
          note: read(".kit-markdown-alert", [
            "margin-top",
            "padding",
            "background-color",
            "border-top-color",
          ]),
          title: read(".kit-markdown-alert__title", ["display", "margin-bottom", "font-weight"]),
          last: read(".kit-markdown-alert > :last-child", ["margin-bottom"]),
          box: read(".kit-checkbox__box", ["width", "height", "background-color"]),
          task: read(".kit-checkbox", ["margin-right", "opacity"]),
        };
      });
    const inside = await styles("#inside");
    expect(await styles("#plain")).toEqual(inside);
    expect(inside.note[0]).not.toBe("0px");
    expect(inside.last).toEqual(["0px"]);
    expect(inside.box.slice(0, 2)).toEqual(["16px", "16px"]);

    const margins = await page.locator("#inside").evaluate((root) => {
      const margin = (selector: string) =>
        getComputedStyle(root.querySelector(selector)!).marginRight;
      return {
        bare: margin("input:not([class])"),
        task: margin(".kit-checkbox__input"),
        space: getComputedStyle(root).getPropertyValue("--space-2").trim(),
      };
    });
    expect(margins.bare).toBe(margins.space);
    // The box kit-ui draws keeps its hidden input flush.
    expect(margins.task).toBe("0px");
  });

  test("apps with their own marked keep unsupported tags as written", async ({ page }) => {
    const html = await page.evaluate(async () => {
      const { applyMarkdownAlerts, keepLiteralTags, markdownAlertRenderer } =
        await import("/src/lib/utils/markdown.ts");
      const url = "/node_modules/marked/lib/marked.esm.js";
      const { Marked } = (await import(/* @vite-ignore */ url)) as typeof import("marked");
      const marked = new Marked({ renderer: markdownAlertRenderer() });
      const tokens = marked.lexer("> [!NOTE]\n> run <ref> with Vec<String> and <b>x</b>");
      applyMarkdownAlerts(tokens);
      keepLiteralTags(marked, tokens);
      return marked.parser(tokens) as string;
    });
    expect(html.replace(/<svg.*?<\/svg>/, "<svg></svg>")).toBe(
      '<div class="kit-markdown-alert kit-markdown-alert--note" role="note">' +
        '<p class="kit-markdown-alert__title"><svg></svg>Note</p>\n' +
        "<p>run &lt;ref&gt; with Vec&lt;String&gt; and <b>x</b></p>\n</div>\n",
    );
  });
});

test.describe("section links", () => {
  test.beforeEach(async ({ page }) => gotoPage(page, "markdown"));

  test("scroll their own document and keep the page address", async ({ page }) => {
    const design = page.getByRole("region", { name: "Design handbook" });
    const support = page.getByRole("region", { name: "Support handbook" });
    const address = page.url();

    await support.getByRole("link", { name: "Résumé des règles" }).press("Enter");
    const rules = support.getByRole("heading", { name: "Résumé des règles" });
    await expect(rules).toBeInViewport();
    await expect(rules).toBeFocused();
    expect(await support.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    expect(await design.evaluate((el) => el.scrollTop)).toBe(0);

    await design.getByRole("link", { name: "Questions, again" }).click();
    await expect(rules).not.toHaveAttribute("tabindex");
    await expect(design.getByRole("heading", { name: "Questions" }).last()).toBeInViewport();
    await expect(design.getByRole("heading", { name: "Questions" }).first()).not.toBeInViewport();
    expect(page.url()).toBe(address);
  });

  test("find written anchors and closed details, and leave other links alone", async ({ page }) => {
    const followed = await page.evaluate(async () => {
      const { sectionLinks } = await import("/src/lib/utils/markdown-section-links.ts");
      const { renderMarkdown } = await import("/src/lib/utils/markdown.ts");
      const root = document.body.appendChild(document.createElement("div"));
      root.innerHTML = await renderMarkdown(
        [
          "[a](#by-name) [b](#%E6%97%A5%E6%9C%AC-%E8%AA%9E) [c](#old-new) [d](#missing) [e](#)",
          '<a name="by-name"></a>',
          "<details><summary>More</summary>\n\n## 日本 `語`\n\n</details>",
          "## ~~Old~~ New",
        ].join("\n\n"),
      );
      sectionLinks((_link, node) => ({ parts: [node] }))(root);
      const prevented = Array.from(root.querySelectorAll("a[href]"), (link) => {
        const click = new MouseEvent("click", { bubbles: true, cancelable: true });
        let handled = false;
        window.addEventListener(
          "click",
          (event) => {
            handled = event.defaultPrevented;
            event.preventDefault();
          },
          { once: true },
        );
        link.dispatchEvent(click);
        return handled;
      });
      const open = root.querySelector("details")!.open;
      // Cancelled by nobody, so the browser's own Alt action stands.
      const altClick = new MouseEvent("click", { bubbles: true, cancelable: true, altKey: true });
      let altTaken = false;
      window.addEventListener(
        "click",
        (event) => {
          altTaken = event.defaultPrevented;
          event.preventDefault();
        },
        { once: true },
      );
      root.querySelector("a[href]")!.dispatchEvent(altClick);
      root.remove();
      return { prevented, open, altTaken };
    });
    expect(followed).toEqual({
      prevented: [true, true, true, false, false],
      open: true,
      altTaken: false,
    });
  });
});

test.describe("section links the browser should follow", () => {
  test.beforeEach(async ({ page }) => gotoPage(page, "markdown"));

  test("leave a target, a download, and another mouse button to the browser", async ({ page }) => {
    const prevented = await page.evaluate(async () => {
      const { sectionLinks } = await import("/src/lib/utils/markdown-section-links.ts");
      const { renderMarkdown } = await import("/src/lib/utils/markdown.ts");
      const root = document.body.appendChild(document.createElement("div"));
      root.innerHTML = await renderMarkdown(
        [
          '<a href="#setup" target="_blank">a</a> <a href="#setup" target="docs">b</a>',
          '<a href="#setup" download>c</a> [d](#setup)',
          "## Setup",
        ].join("\n\n"),
      );
      sectionLinks((_link, node) => ({ parts: [node] }))(root);
      const links = Array.from(root.querySelectorAll("a[href]"));
      const taken = links.map((link, index) => {
        let handled = false;
        window.addEventListener(
          "click",
          (event) => {
            handled = event.defaultPrevented;
            event.preventDefault();
          },
          { once: true },
        );
        const button = index === links.length - 1 ? 1 : 0;
        link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button }));
        return handled;
      });
      root.remove();
      return taken;
    });
    expect(prevented).toEqual([false, false, false, false]);
  });

  test("open a closed section under a details at the top of a shadow root", async ({ page }) => {
    const followed = await page.evaluate(async () => {
      const { mount, unmount } = await import("/node_modules/.vite/deps/svelte.js");
      const { default: Markdown } = await import("/src/lib/components/Markdown.svelte");
      const host = document.body.appendChild(document.createElement("div"));
      const shadow = host.attachShadow({ mode: "open" });
      const outer = shadow.appendChild(document.createElement("details"));
      outer.open = true;
      const source = "[Go](#setup)\n\n<details><summary>More</summary>\n\n## Setup\n\n</details>";
      const markdown = mount(Markdown, { target: outer, props: { source } });
      while (!outer.querySelector("h2")) await new Promise(requestAnimationFrame);
      outer.querySelector("a")!.click();
      const focused = shadow.activeElement?.tagName;
      await unmount(markdown);
      host.remove();
      return focused;
    });
    expect(followed).toBe("H2");
  });
});

test.describe("highlighting lifecycle and budgets", () => {
  test.beforeEach(async ({ page }) => gotoPage(page, "markdown"));

  test("Markdown shows renderSync immediately and switches items without waiting on async render", async ({
    page,
  }) => {
    const observed = await page.evaluate(async () => {
      const { tick, unmount } = await import("/node_modules/.vite/deps/svelte.js");
      const { mountReactive } = await import("/tests/browser/fixtures/mount-reactive.svelte.ts");
      const { default: Markdown } = await import("/src/lib/components/Markdown.svelte");
      const { renderMarkdownSync } = await import("/src/lib/utils/markdown.ts");

      const pending: Array<{ source: string; resolve: (html: string) => void }> = [];
      const renderer = {
        renderSync: (raw: string) => renderMarkdownSync(raw),
        render: (raw: string) =>
          new Promise<string>((resolve) => {
            pending.push({ source: raw, resolve });
          }),
      };

      const target = document.body.appendChild(document.createElement("div"));
      const mounted = mountReactive(Markdown, target, {
        source: "# First\n\n```py\nx = 1\n```",
        renderer,
      });
      await tick();

      const initialText = target.textContent?.trim();
      const initialPending = pending.length;

      // Resolve first async render with highlighted marker.
      pending[0]!.resolve('<h1>First</h1><pre class="shiki"><code>x = 1</code></pre>');
      await new Promise((r) => setTimeout(r, 0));
      await tick();
      const afterFirstAsync = Boolean(target.querySelector("pre.shiki"));

      // Switch source on the same mounted component while the second async render stays pending.
      mounted.update({ source: "# Second\n\nBody text." });
      await tick();
      const secondImmediateText = target.textContent?.trim();

      await unmount(mounted.component);
      target.remove();
      return { initialText, initialPending, afterFirstAsync, secondImmediateText };
    });

    expect(observed.initialText).toContain("First");
    expect(observed.initialText).toContain("x = 1");
    expect(observed.initialPending).toBe(1);
    expect(observed.afterFirstAsync).toBe(true);
    expect(observed.secondImmediateText).toContain("Second");
    expect(observed.secondImmediateText).toContain("Body text.");
    expect(observed.secondImmediateText).not.toContain("First");
  });

  test("20 plaintext code blocks do not deprive a later language block of colors", async ({
    page,
  }) => {
    const highlighted = await page.evaluate(async () => {
      const { createMarkdownRenderer, SHIKI_MAX_HIGHLIGHTED_FENCES } =
        await import("/src/lib/utils/markdown.ts");
      const renderer = createMarkdownRenderer();
      const plain = Array.from(
        { length: SHIKI_MAX_HIGHLIGHTED_FENCES },
        (_, i) => `\`\`\`\noutput ${i}\n\`\`\``,
      );
      const html = await renderer.render(
        [...plain, "```ts\nconst answer: number = 42;\n```"].join("\n\n"),
      );
      const root = document.createElement("div");
      root.innerHTML = html;
      return {
        plainBlocks: root.querySelectorAll("pre:not(.shiki)").length,
        highlightedBlocks: root.querySelectorAll("pre.shiki").length,
        highlightedSpans: root.querySelectorAll("pre.shiki span[style]").length,
      };
    });

    expect(highlighted.plainBlocks).toBe(20);
    expect(highlighted.highlightedBlocks).toBe(1);
    expect(highlighted.highlightedSpans).toBeGreaterThan(0);
  });

  test("a failed grammar download is not cached plain and highlights on retry", async ({
    page,
  }) => {
    let blocked = true;
    let blockedRequests = 0;
    await page.route("**/*ruby*", (route) => {
      if (blocked) {
        blockedRequests++;
        return route.abort("failed");
      }
      return route.continue();
    });

    const first = await page.evaluate(async () => {
      const { createMarkdownRenderer } = await import("/src/lib/utils/markdown.ts");
      const win = window as unknown as {
        __retryRenderer?: ReturnType<typeof createMarkdownRenderer>;
      };
      const renderer = createMarkdownRenderer();
      win.__retryRenderer = renderer;
      return renderer.render("```ruby\ndef greet(name)\n  puts name\nend\n```");
    });

    expect(blockedRequests).toBeGreaterThan(0);
    expect(first).not.toContain('pre class="shiki"');
    expect(first).toContain("def greet(name)");

    blocked = false;
    const second = await page.evaluate(async () => {
      const win = window as unknown as {
        __retryRenderer: { render: (raw: string) => Promise<string> };
      };
      return win.__retryRenderer.render("```ruby\ndef greet(name)\n  puts name\nend\n```");
    });

    expect(second).toContain("shiki");
    expect(second).toContain("--shiki-light:");
    await page.unroute("**/*ruby*");
  });
});

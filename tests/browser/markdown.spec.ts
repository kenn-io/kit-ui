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
      "cp <source> <dest> and read <input> or Vec<Input>",
      "bare <img> <area> <track> <col>",
      ...["<!--", "<?", "<!X ", "<![CDATA["].map((start) => `<div>\n${start.repeat(4)}unfinished`),
      "Fix: run kata show <ref> and then kata claim <ref>.",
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
      ["one</br>two", "one<br>two"],
      ['<div align="center"class="x">hi</div>', '<div align="center" class="x">hi</div>'],
      ["one<br>two", "one<br>two"],
      ["a <b>word</b>", "<b>word</b>"],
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
    const lines = ["<script>", `var a = '<img src="x.gif">';`, "var s = '<script>';", "</script>"];
    for (const separator of ["\n", " "]) {
      const html = await render(page, ["before", ...lines, "after"].join(separator));
      const text = await page.evaluate(
        (value) => new DOMParser().parseFromString(value, "text/html").body.textContent,
        html,
      );
      expect(text.trim()).toMatch(/^before\s+after$/);
      expect(html).not.toMatch(/<(img|script)\b/i);
    }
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
      return renderMarkdownBlocks("<div>\n\nbody\n\n</div>")
        .map((block) => block.html)
        .join("");
    });
    expect(html).toContain("<div>");
    expect(html).toContain("body");
    expect(html).not.toContain("&lt;");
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
  expect(result.localized).toContain('<p class="kit-markdown-alert__title">Astuce</p>');
  // Undefined or blank overrides keep the default titles instead of failing.
  expect(result.fallback).toContain('<p class="kit-markdown-alert__title">Tip</p>');
  expect(result.fallback).toContain('<p class="kit-markdown-alert__title">Warning</p>');
  expect(result.off).toContain("<blockquote>");
  expect(result.off).toContain("[!TIP]");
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

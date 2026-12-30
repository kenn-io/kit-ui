# CodeBlock + Markdown pipeline

Three pieces that compose: a **markdown pipeline**
(`utils/markdown` — marked → shiki → DOMPurify), a **CodeBlock**
component for standalone code, and a **Markdown** component that renders
a whole document. Consolidated from Forge's
`frontend/src/lib/api/docs/markdown.ts` and agentsview's renderer; the app-specific parts those carried
(issue/PR reference linking, bash-wrapper tags, task list actions)
stay app-side, injected through options.

Peer dependencies: `marked@^18`, `shiki@^4`, `dompurify@^3` (the versions
both apps already ship). **Browser-only**: DOMPurify needs a DOM, and
unsanitized output must never escape, so rendering **throws** with a
clear message when `window` is undefined (SSR, node tests) — render on
the client. The pure planner/validator exports are environment-agnostic.

## CodeBlock

```svelte
<script lang="ts">
  import { CodeBlock } from "@kenn-io/kit-ui";
</script>

<CodeBlock code={source} language="ts" title="session.ts" lineNumbers />
```

| Prop                                      | Type                 | Default          | Notes                                                                    |
| ----------------------------------------- | -------------------- | ---------------- | ------------------------------------------------------------------------ |
| `code`                                    | `string`             | required         |                                                                          |
| `language`                                | `string`             | —                | Fence language; omitted/unknown renders escaped plain text               |
| `title`                                   | `string`             | —                | Header label (filename); defaults to the language                        |
| `lineNumbers`                             | `boolean`            | `false`          | CSS-counter gutter (plain and highlighted output)                        |
| `wrap`                                    | `boolean` (bindable) | `false`          | Soft-wrap long lines                                                     |
| `wrapToggle`                              | `boolean`            | `true`           | Show the header wrap button                                              |
| `copyable`                                | `boolean`            | `true`           | Show the CopyButton                                                      |
| `maxHeight`                               | `string`             | —                | Cap the body height (scrolls beyond)                                     |
| `copyLabel` / `copiedLabel` / `wrapLabel` | `string`             | English defaults | i18n; `copiedLabel` is the copy button's label and tooltip after copying |
| `class`                                   | `string`             | `""`             |                                                                          |

Highlighting is async — grammar chunks load on demand and the escaped
plain rendering shows until then (and stays for unknown languages or
over-budget content, >100 KB). The surface uses kit-ui tokens
(`--bg-inset`, `--border-muted`, `--font-mono`); shiki contributes token
colors only.

With `maxHeight`, the bottom edge fades while more lies below, and the top
edge once scrolled.

### Dual-theme highlighting

Shiki emits `--shiki-light`/`--shiki-dark` custom properties per token
(`defaultColor: false` — no baked colors); component CSS switches on
`html.dark`, so code follows the theme with **no re-render**. Themes:
`github-light-default` / `github-dark-default`.

## Markdown

```svelte
<script lang="ts">
  import { Markdown } from "@kenn-io/kit-ui";
</script>

<Markdown source={text} />
```

GFM (tables, task lists, strikethrough, `breaks: true` by default), fences
highlighted within budgets, everything sanitized. The previous document
stays visible during a re-render, and a stale async render never
overwrites a newer one. When a document grows at its end, as a streamed
reply does, the top-level blocks before the change stay in the DOM, so a
text selection or a rendered diagram in them stays too. Pass `renderer` (below) for app syntax. Prose
styles are namespaced under `.kit-markdown` and use theme tokens.

Unsupported HTML tags such as `<ref>`, and opening or closing tags with
no match, show as typed. Closed `<script>`, `<style>`, `<iframe>`,
`<noscript>`, `<noembed>`, `<noframes>`, and `<xmp>` blocks are removed
along with everything inside them. Of the tags that never take a closing
tag, `<br>`, `<hr>`, and `<wbr>` always render; others render only when
an attribute has a value, so `<img src="a.png">` renders but a bare
`<source>` or `<input>` shows as typed. Other supported tags render only
when closed, so an unclosed `<div>` shows as typed even with attributes.
Tags pair in any case; a closing tag takes an opening tag with the same
capitalization first, so `<B>` in `<b>Promise<B></b>` shows as typed.

## Section links

A `#` link to a heading, such as `[Setup](#setup)`, scrolls to it within its
own document and leaves the page address alone, so a table of contents works
in an app that routes on the hash. Headings match by the anchor GitHub would
give them, in any language, with `-1`, `-2` for repeats. An `id` or
`<a name>` written in the source matches first. No IDs are added, so several
documents on one page don't collide. A link with no match in its document
behaves as usual. `MarkdownDiff` does the same within the unified view, or
within one side of the split view. A `MarkdownDiff` built from a patch or
hunks numbers repeated headings only among those it shows.

## Alerts

GitHub alert blockquotes render as tinted boxes like a
[Notice](auth-surfaces.md#notice) card:

```markdown
> [!TIP]
> Run `bun run check` before pushing.
```

The kinds are `NOTE`, `TIP`, `IMPORTANT`, `WARNING`, and `CAUTION`, in any
case. As on GitHub, the marker must be alone on the quote's first line,
and only top-level quotes become alerts. A quote inside a list stays a
quote. The output is a `div.kit-markdown-alert.kit-markdown-alert--<kind>`
with `role="note"` and a visible title.

Each kind shows GitHub's icon, colored by a theme accent:

| Kind      | Accent                                           |
| --------- | ------------------------------------------------ |
| Note      | `--accent-note`, or `--accent-blue` when not set |
| Tip       | `--accent-green`                                 |
| Important | `--accent-purple`                                |
| Warning   | `--accent-amber`                                 |
| Caution   | `--accent-red`                                   |

`createMarkdownRenderer({ alerts: false })` keeps alerts as plain quotes.
`alertLabels` localizes the titles; missing kinds keep the English
defaults from `DEFAULT_MARKDOWN_ALERT_LABELS`:

```ts
createMarkdownRenderer({ alertLabels: { tip: "Astuce", warning: "Attention" } });
```

A missing, undefined, or blank title falls back to the default.

## Task lists

Task list items show a disabled box that looks like
[Checkbox](checkbox.md). `theme.css` styles task boxes and alerts, so both
look the same in any container. Screen readers hear each box as "Task" with
its state. An app can set its own name on the checkbox, such as the item's
text or a translation, in `afterSanitize`. To make tasks clickable, override
`checkbox` to return `markdownCheckboxHtml(checked, index)` (see
[App hooks](#app-hooks)). Passing an index enables the box and sets its
`data-task-index`; the app handles its events. Sanitization drops any
other `data-task-index`, so source HTML can't pose as a task. To put the
number on your own element, such as a drag handle, write it with
`markdownTaskIndexAttribute(index)`:

```ts
`<span ${markdownTaskIndexAttribute(index)} draggable="true">⠿</span>`;
```

## Pipeline (`utils/markdown`)

```ts
import {
  renderMarkdown, // async: Promise<string>, highlighted fences
  renderMarkdownSync, // sync: highlights only already-loaded grammars
  createMarkdownRenderer,
  highlightCode, // one block → shiki HTML | null (CodeBlock uses this)
  applyShikiStyles, // after inserting highlighted HTML yourself (see below)
} from "@kenn-io/kit-ui"; // or "@kenn-io/kit-ui/utils/markdown"
```

`createMarkdownRenderer(options)` is the app extension point — create one
per app and reuse it (each instance owns a Marked instance and a render
cache capped at 8,388,608 source characters):

```ts
const renderer = createMarkdownRenderer({
  // marked tokenizer/renderer extensions (issue refs, wrapper tags)
  extensions: [myItemRefExtension],
  // override a built-in tokenizer, with Marked's native `this` context
  tokenizer: {
    paragraph(src) {
      const match = /^(Note: [^\n]+)(?:\n|$)/.exec(src);
      if (!match) return false;
      return {
        type: "paragraph",
        raw: match[0],
        text: match[1],
        tokens: this.lexer.inline(match[1]),
      };
    },
  },
  // intercept fences (custom viewers); undefined falls through. For
  // mermaid, pass the ready-made `mermaidCodeFence` (see mermaid.md)
  codeFence: (code, lang) =>
    lang === "graphviz" ? `<pre class="graphviz">${escapeHtml(code)}</pre>` : undefined,
  // extra attributes sanitization keeps (for extension-emitted markup)
  allowedAttributes: ["data-item-ref"],
});
```

Use `tokenizer` when custom syntax needs to change how a built-in rule
such as `paragraph` or `html` consumes input. Block `extensions` add
rules; built-in overrides let an app coordinate paragraph and HTML
parsing, for example, around a wrapped diff. The option uses Marked's
`TokenizerObject` type. Use method syntax to keep its native `this`
context, and return `false` to use the built-in rule. Unlike
`extensions`, returning `undefined` skips the built-in rule, which can
silently drop paragraph wrappers. Both `render` and
`renderSync` apply the overrides and sanitize their output. Callback
errors reject `render` or throw from `renderSync`.

Mermaid diagram rendering (fence interceptor + pan/zoom viewer) ships as
an opt-in module on top of this hook — see
[mermaid.md](mermaid.md).

For documents with source lines wrapped within paragraphs, use
`createMarkdownRenderer({ breaks: false })`. Source newlines become soft
breaks; two trailing spaces or a backslash still create a hard break.
Code blocks keep their line breaks. The default remains `breaks: true`
for chat-style text.

`codeFence` contract: the returned string is **markup**, so the
interceptor must escape the user-authored fence text itself
(`escapeHtml` is exported for exactly this; it escapes quotes too, so
it's safe in attribute values as well as text content) — sanitization
strips dangerous nodes but can't know that `<img>` inside a fence was
meant as source text. It must also be pure and deterministic: it runs
once during highlight planning and once during rendering.
`allowedAttributes` accepts **only `data-*` names** — anything else is
ignored with a `console.warn`, since URL-bearing or style attributes
would reopen the holes sanitization closes (event handlers are stripped
by DOMPurify regardless).

### App hooks

`perRender` changes how elements are drawn and what stays in the sanitized
document. It runs once for each document rendered, so variables inside it start fresh
each time. `render` doesn't run it again for a cached source.

```ts
const renderer = createMarkdownRenderer({
  perRender: () => {
    let tasks = 0;
    let quoted = 0;
    return {
      renderer: {
        // Tasks in quotes and alerts stay disabled but still count.
        checkbox({ checked }) {
          const index = tasks++;
          return markdownCheckboxHtml(checked, quoted ? undefined : index);
        },
        blockquote(token) {
          quoted++;
          try {
            return (
              markdownAlertRenderer().blockquote!.call(this, token) ||
              `<blockquote>${this.parser.parse(token.tokens)}</blockquote>`
            );
          } finally {
            quoted--;
          }
        },
      },
      afterSanitize(root) {
        for (const image of root.querySelectorAll("img")) image.loading = "lazy";
      },
    };
  },
});
```

- `renderer` overrides Marked's `link`, `image`, `heading`, `code`,
  `checkbox`, `listitem`, `blockquote`, and the rest. Return `false` to keep
  kit-ui's drawing. A `blockquote` override that tracks depth must draw the
  quote or alert itself, as above, because after `false` the contents are
  drawn once the override has finished. If you localize alert titles, pass
  the same labels to `markdownAlertRenderer`.
- `extensions` adds Marked extensions for this document.
- `afterSanitize(root)` edits the sanitized document in place, to remove
  elements, change attributes, or wrap an element. It runs once per block in
  `renderBlocks`. What it writes isn't sanitized again, so the app owns any
  URL or markup it sets.

`draggable`, `role`, `tabindex`, and `data-*` attributes survive without a
hook. `lexMarkdown(raw)` returns every token in the document, nested ones
included, in document order. To find the source text for a task index, keep
the `list_item` tokens with `task` set and take the one at that position.

Two rules:

- Use one renderer per distinct context (such as one per repository). The
  cache is keyed by source, so what `perRender` draws must depend only on the
  source and on what is fixed for that renderer.
- Claim custom code blocks through `codeFence`, not a `code` override. A
  claimed fence spends none of the highlighting budget.

### An app's own Marked

An app that runs `marked` itself can show `<ref>` or `Vec<String>` as typed
and draw alerts, which `theme.css` styles:

```ts
const marked = new Marked({ renderer: markdownAlertRenderer() });
const tokens = marked.lexer(source);
applyMarkdownAlerts(tokens);
keepLiteralTags(marked, tokens);
// Without these, a document's styles could restyle or hide the whole app.
const html = DOMPurify.sanitize(marked.parser(tokens), {
  FORBID_TAGS: ["style"],
  FORBID_ATTR: ["style"],
});
```

### Security model

- Output is always DOMPurify-sanitized — script/event-handler/URL attacks
  in the source markdown (or produced by an extension) are stripped.
  `codeFence` HTML goes through the same pass.
- Bare `kenn://` addresses and Markdown links to them render as links. `kenn://`
  image sources and form actions remain stripped, as do other schemes DOMPurify
  rejects.
- `<style>` elements are forbidden (`FORBID_TAGS`) — DOMPurify's defaults
  would let untrusted markdown inject document-wide CSS.
- Inline `style` attributes are stripped from the document. Highlighted
  fences are sanitized on their own and keep only their
  `--shiki-*: #hex` declarations. Shiki's font hints, such as
  `--shiki-light-font-weight: bold`, are dropped and the colors stay. The
  document is sanitized with an empty `<pre>` in each fence's place, marked
  with a per-render nonce, and the fences go in afterwards. A crafted
  document that fakes `<pre class="shiki">` markup can't smuggle CSS.
- Any `<a>` that keeps a `target` attribute gets
  `rel="noopener noreferrer"` forced after sanitization.
- `highlightCode` output is sanitized the same way.

### Strict Content Security Policy

Highlighting works in a page whose policy lacks `'unsafe-inline'` in
`style-src` and `'wasm-unsafe-eval'` in `script-src`:

- Shiki runs its JavaScript regex engine, so no WebAssembly compiles. Its
  forgiving mode skips the rare grammar pattern the engine cannot
  translate rather than failing the language.
- Such a policy ignores the token colors' `style` attributes in inserted
  markup. `Markdown` and `CodeBlock` re-apply them through CSSOM, which
  the policy allows. If you insert `renderMarkdown` or `highlightCode`
  output yourself, call `applyShikiStyles(container)` afterwards. It
  applies only the `--shiki-*: #hex` declarations sanitization accepts.

`tests/browser/strict-csp.spec.ts` serves a page under such a policy.
Mermaid diagrams under such a policy, including how their styling is
trusted, are covered in [mermaid.md](mermaid.md#strict-content-security-policy).

### Failure behavior

Highlighting failures never reject: a failed shiki/theme chunk load
(offline, CDN error) degrades that render to escaped plain fences — the
failed init isn't cached, so a later render retries. `highlightCode`
resolves `null` on any failure. The `Markdown` component keeps the
previous document and logs a `console.error` if rendering itself throws.
The per-renderer cache holds raw→HTML promises within a budget of
`8 * 1024 * 1024` source characters, measured by `raw.length` in UTF-16 code
units. Hits refresh recency; new entries evict the least recently used
sources individually. Sources larger than the budget render without
caching. Failed renders leave the cache so later calls can retry. This
budget measures source length only; rendered HTML and cache overhead use
additional memory. A source that continues the one rendered before it takes
that one's place, so a streamed reply holds one entry. Highlighted fences
have a cache of their own, shared by every renderer and `highlightCode`,
with a budget of `1024 * 1024` source characters. A working set larger than the budget that is
re-rendered in order, such as remounting an unvirtualized transcript,
misses on every source; 8 Mi characters holds about 5,000 messages of
1,600 source characters each.

### Highlighting budgets

Per document: 20 fences, 8 distinct languages, 100 KB of code — beyond
these, remaining fences render as escaped plain text (main-thread and
grammar-fetch protection). Constants are exported
(`SHIKI_MAX_HIGHLIGHTED_FENCES`, …); the planner is pure and unit-tested
(`tests/unit/markdown.test.ts`).

## Migrating the apps

- **Forge** `renderMarkdown(raw, repo, opts)` → a
  `createMarkdownRenderer({ extensions: [providerItemRefExtension(repo)] })`
  per repo context; task indexes and drag handles go through `perRender`,
  and their events stay in Forge. The block
  slicer (`renderMarkdownBlocks`) is Forge-specific and stays there.
- **agentsview** currently uses its own renderer fork with bash-wrapper
  extensions and built-in paragraph/HTML overrides. A migration would
  pass those through `extensions` and `tokenizer`, respectively. Its custom XML
  literal escaping and `asset://` URL resolution remain app-side until
  separately ported; per-message `CodeBlock` swaps to
  kit-ui's (search-mark integration hooks pending the browser test infra
  work).

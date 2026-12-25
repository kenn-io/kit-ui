<script lang="ts">
  // kit-ui-check-ignore -- shows the helpers for apps that run marked themselves
  import DOMPurify from "dompurify";
  // kit-ui-check-ignore -- as above
  import { Marked } from "marked";
  import {
    applyMarkdownAlerts,
    createMarkdownRenderer,
    escapeHtml,
    keepLiteralTags,
    lexMarkdown,
    Markdown,
    markdownAlertRenderer,
    markdownCheckboxHtml,
  } from "../../lib/index.js";
  import DemoSection from "../DemoSection.svelte";

  const sample = `# Release notes

The **markdown pipeline** renders GFM through \`marked\`, highlights fences
with shiki, and sanitizes everything with DOMPurify.

## What's included

- Tables, task lists, ~~strikethrough~~ and [links](https://example.com)
- Dual-theme code highlighting — try the theme toggle:

\`\`\`ts
export function greet(name: string): string {
  return \`Hello, \${name}!\`;
}
\`\`\`

| Feature | Status |
| --- | --- |
| Sanitization | always on |
| Grammar loading | on demand |

- [x] port the pipeline
- [ ] adopt it in the apps

> Raw HTML is sanitized: <img src=x onerror="alert(1)"> becomes an inert image.
`;

  // App-specific syntax goes in through a custom renderer — here a fence
  // interceptor that turns ```callout fences into a styled block. The
  // interceptor owns escaping: fence text is user-authored source, not
  // markup.
  const renderer = createMarkdownRenderer({
    codeFence: (code, lang) =>
      lang === "callout"
        ? `<blockquote class="demo-callout">${escapeHtml(code)}</blockquote>`
        : undefined,
  });

  const alertSample = `> [!NOTE]
> Drafts are only visible to their authors.

> [!TIP]
> Run \`bun run check\` before pushing.

> [!IMPORTANT]
> Breaking changes ship without a deprecation window.

> [!WARNING]
> Rotating the key signs out every session.

> [!CAUTION]
> Deleting a workspace also deletes its history.
`;

  const calloutSample = `Fences an app claims never reach the highlighter:

\`\`\`callout
Deploys freeze Friday 5pm — see the runbook.
\`\`\`
`;

  // perRender numbers each document's tasks from zero. Passing the number to
  // markdownCheckboxHtml makes the box clickable.
  const taskRenderer = createMarkdownRenderer({
    perRender: () => {
      let tasks = 0;
      return {
        renderer: { checkbox: ({ checked }) => markdownCheckboxHtml(checked, tasks++) },
      };
    },
  });

  const taskSample = `- [x] write the release notes
- [ ] tag the release
`;

  const taskLines = lexMarkdown(taskSample)
    .filter((token) => token.type === "list_item" && token["task"])
    .map((token) => token.raw.trim());

  let clickedTask = $state("");

  function reportTask(event: Event): void {
    const index = (event.target as HTMLInputElement).dataset["taskIndex"];
    if (index !== undefined) clickedTask = taskLines[Number(index)] ?? "";
  }

  // For an app that runs marked itself.
  const ownMarked = new Marked({ renderer: markdownAlertRenderer() });
  const ownTokens = ownMarked.lexer(`> [!NOTE]
> Run kata show <ref> to read an issue.
`);
  applyMarkdownAlerts(ownTokens);
  keepLiteralTags(ownMarked, ownTokens);
  const ownHtml = DOMPurify.sanitize(ownMarked.parser(ownTokens) as string, {
    FORBID_TAGS: ["style"],
    FORBID_ATTR: ["style"],
  });
</script>

<DemoSection
  title="Markdown"
  description="GFM rendering with sanitization and on-demand shiki highlighting. The previous document stays visible during re-renders; a stale async render never overwrites a newer one."
  code={`import { Markdown } from "@kenn-io/kit-ui";

<Markdown source={text} />`}
>
  <Markdown source={sample} />
</DemoSection>

<DemoSection
  title="Alerts"
  description="GitHub alert blockquotes render as toned callouts that match Notice. Pass alerts: false to createMarkdownRenderer to keep them as quotes, or alertLabels to localize the titles."
  code={`> [!TIP]
> Run \`bun run check\` before pushing.`}
>
  <div data-testid="markdown-alerts">
    <Markdown source={alertSample} />
  </div>
</DemoSection>

<DemoSection
  title="Custom renderer (app extensions)"
  description="createMarkdownRenderer() is the injection point for app-specific syntax: marked extensions (issue refs, wrapper tags) and codeFence interceptors (mermaid, custom viewers). The intercepted HTML still goes through sanitization."
  code={`const renderer = createMarkdownRenderer({
  // the interceptor owns escaping — fence text is source, not markup
  codeFence: (code, lang) =>
    lang === "callout" ? \`<blockquote class="demo-callout">\${escapeHtml(code)}</blockquote>\` : undefined,
});

<Markdown source={text} {renderer} />`}
>
  <Markdown source={calloutSample} {renderer} />
</DemoSection>

<DemoSection
  title="Clickable tasks"
  description="perRender starts a new task count for each document. Passing an index to markdownCheckboxHtml enables the box, and lexMarkdown gives the source text shown when you click one."
  code={`const renderer = createMarkdownRenderer({
  perRender: () => {
    let tasks = 0;
    return {
      renderer: { checkbox: ({ checked }) => markdownCheckboxHtml(checked, tasks++) },
    };
  },
});`}
>
  <div data-testid="markdown-tasks" onchange={reportTask}>
    <Markdown source={taskSample} renderer={taskRenderer} />
    <p class="demo-clicked">Clicked: <code>{clickedTask}</code></p>
  </div>
</DemoSection>

<DemoSection
  title="Your own marked"
  description="An app that runs marked itself can still draw alerts and show tags such as <ref> as typed."
  code={`const marked = new Marked({ renderer: markdownAlertRenderer() });
const tokens = marked.lexer(source);
applyMarkdownAlerts(tokens);
keepLiteralTags(marked, tokens);
const html = DOMPurify.sanitize(marked.parser(tokens), {
  FORBID_TAGS: ["style"],
  FORBID_ATTR: ["style"],
});`}
>
  <div data-testid="markdown-own">{@html ownHtml}</div>
</DemoSection>

<style>
  .demo-clicked {
    margin-top: var(--space-4);
  }

  :global(.demo-callout) {
    padding: var(--space-4) var(--space-5) !important;
    border-left-color: var(--accent-amber) !important;
    background: color-mix(in srgb, var(--accent-amber) 8%, transparent);
    border-radius: var(--radius-sm);
  }
</style>

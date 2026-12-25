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
    Markdown,
    markdownAlertRenderer,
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

  // Long enough to scroll, with a non-Latin and a repeated heading.
  const handbook = (team: string) => `# ${team} handbook

- [Getting started](#getting-started)
- [Résumé des règles](#résumé-des-règles)
- [Questions, again](#questions-1)

## Getting started

Ask ${team} for access, then clone the repository.

Run the setup script once on each computer.

## Questions

Post them in the ${team} channel.

## Résumé des règles

Keep changes small and say why they help.

A second person reads each change before it merges.

## Questions

${team} reviews this page every quarter.
`;

  const calloutSample = `Fences an app claims never reach the highlighter:

\`\`\`callout
Deploys freeze Friday 5pm — see the runbook.
\`\`\`
`;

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
  title="Section links"
  description="A link to a heading scrolls to it within its own document and leaves the page address alone."
  code={`[Getting started](#getting-started)

## Getting started`}
>
  <div class="demo-handbooks">
    {#each ["Design", "Support"] as team (team)}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div class="demo-handbook" tabindex="0" role="region" aria-label="{team} handbook">
        <Markdown source={handbook(team)} />
      </div>
    {/each}
  </div>
</DemoSection>

<DemoSection
  title="Alerts"
  description="GitHub alert blockquotes render as toned callouts with GitHub's icon and color for each kind. Pass alerts: false to createMarkdownRenderer to keep them as quotes, or alertLabels to localize the titles."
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
  .demo-handbooks {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
    gap: var(--space-5);
    width: 100%;
  }

  .demo-handbook {
    height: 233px;
    overflow-y: auto;
    padding: var(--space-5);
    border: var(--border-width) solid var(--border-muted);
    border-radius: var(--radius-md);
  }

  :global(.demo-callout) {
    padding: var(--space-4) var(--space-5) !important;
    border-left-color: var(--accent-amber) !important;
    background: color-mix(in srgb, var(--accent-amber) 8%, transparent);
    border-radius: var(--radius-sm);
  }
</style>

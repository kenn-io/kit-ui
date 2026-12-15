<script lang="ts">
  import { MediaQuery } from "svelte/reactivity";
  import { BREAKPOINTS, MEDIA, Table, TableHeaderCell } from "../../lib/index.js";
  import CheckIcon from "@lucide/svelte/icons/check";
  import EllipsisIcon from "@lucide/svelte/icons/ellipsis";
  import InboxIcon from "@lucide/svelte/icons/inbox";
  import CircleIcon from "@lucide/svelte/icons/circle";
  import SettingsIcon from "@lucide/svelte/icons/settings";
  import DemoSection from "../DemoSection.svelte";

  // Sizes by where each is used, a size between the usual steps, and an
  // icon whose rendered size comes from CSS instead of its size prop.
  const iconSizes: { size: number; rendered?: number; use: string }[] = [
    { size: 12, use: "chips, pills, dense rows" },
    { size: 14, use: "toolbars, menus, icon buttons" },
    { size: 15, use: "any size between the steps" },
    { size: 16, use: "top bar" },
    { size: 24, use: "empty states" },
    { size: 24, rendered: 18, use: "resized in CSS" },
  ];

  const compact = new MediaQuery(MEDIA.compact);
  const medium = new MediaQuery(MEDIA.medium);
  const wide = new MediaQuery(MEDIA.wide);
  const touch = new MediaQuery(MEDIA.touch);

  const typeScale = [
    { token: "--font-size-2xs", desktop: "10px", compact: "12px" },
    { token: "--font-size-xs", desktop: "11px", compact: "14px" },
    { token: "--font-size-sm", desktop: "12px", compact: "15px" },
    { token: "--font-size-md", desktop: "13px", compact: "16px" },
    { token: "--font-size-lg", desktop: "14px", compact: "17px" },
    { token: "--font-size-xl", desktop: "18px", compact: "20px" },
    { token: "--font-size-2xl", desktop: "24px", compact: "28px" },
  ];

  const colorTokens = [
    "--bg-primary",
    "--bg-surface",
    "--bg-surface-hover",
    "--bg-inset",
    "--border-default",
    "--border-muted",
    "--text-primary",
    "--text-secondary",
    "--text-muted",
    "--accent-blue",
    "--accent-amber",
    "--accent-purple",
    "--accent-green",
    "--accent-red",
    "--accent-teal",
    "--status-waiting",
  ];
</script>

<DemoSection
  title="Design tokens"
  description="Every component reads only these CSS variables (plus radii, shadows, and font sizes). Import theme.css once, let the theme store manage the dark class on <html>, and retheme by overriding any variable."
  code={`import "@kenn-io/kit-ui/theme.css";
import { initTheme, setThemeMode } from "@kenn-io/kit-ui";

initTheme(); // restores the saved mode, follows the system preference
setThemeMode("dark"); // or wire up <ThemeToggle />`}
>
  <div class="swatches">
    {#each colorTokens as token (token)}
      <div class="swatch">
        <span class="swatch__chip" style:background="var({token})"></span>
        <code>{token}</code>
      </div>
    {/each}
  </div>
</DemoSection>

<DemoSection
  title="Breakpoints"
  description="Shared responsive breakpoints (formalized from Forge's mobile work). Use the pixel values in CSS @media rules and the MEDIA strings with svelte/reactivity's MediaQuery in code — kit-ui-check flags any other width. Resize this window to see the matches flip."
  code={`import { MediaQuery } from "svelte/reactivity";
import { BREAKPOINTS, MEDIA } from "@kenn-io/kit-ui";

const compact = new MediaQuery(MEDIA.compact); // compact.current is reactive

/* in CSS */
@media (max-width: 640px) { … }`}
>
  <div class="bp-table">
    <Table aria-label="Breakpoints" unsorted zebra={false}>
      {#snippet header()}
        <TableHeaderCell label="name" />
        <TableHeaderCell label="query" />
        <TableHeaderCell label="matches now" />
      {/snippet}
      <tr>
        <td><code>compact</code></td>
        <td><code>≤ {BREAKPOINTS.compact}px</code></td>
        <td>{compact.current ? "✓" : "—"}</td>
      </tr>
      <tr>
        <td><code>medium</code></td>
        <td><code>≤ {BREAKPOINTS.medium}px</code></td>
        <td>{medium.current ? "✓" : "—"}</td>
      </tr>
      <tr>
        <td><code>wide</code></td>
        <td><code>≤ {BREAKPOINTS.wide}px</code></td>
        <td>{wide.current ? "✓" : "—"}</td>
      </tr>
      <tr>
        <td><code>touch</code></td>
        <td><code>{MEDIA.touch}</code></td>
        <td>{touch.current ? "✓" : "—"}</td>
      </tr>
    </Table>
  </div>
</DemoSection>

<DemoSection
  title="Typography"
  description="One rem-based scale (so text follows the user's browser font-size preference, not just zoom). The same tokens are redefined on handheld touch devices — keyed to pointer type, not viewport width, so narrowing a desktop window never resizes text. Components never write their own type media queries. See the Mobile preview page for it in action. Never pin html font-size; kit-ui-check flags it."
  code={`.title { font-size: var(--font-size-xl); }  /* 18px desktop, 20px on touch devices — automatically */`}
>
  <div class="type-scale">
    {#each typeScale as row (row.token)}
      <div class="type-row">
        <span class="type-sample" style:font-size="var({row.token})">Forge</span>
        <code>{row.token}</code>
        <span class="type-values">{row.desktop} · {row.compact} touch</span>
      </div>
    {/each}
  </div>
</DemoSection>

<DemoSection
  title="Icon line weight"
  description="Every icon draws a 1.2px line at any size, including a size set in CSS. strokeWidth has no effect in the default theme. Identity themes set --icon-stroke, which scales with the icon."
  code={`<SettingsIcon size="14" aria-hidden="true" />
<SettingsIcon size="24" aria-hidden="true" />  /* same 1.2px line */
<StarIcon size="14" strokeWidth={0} fill="currentColor" />  /* filled mark, no stroke */`}
>
  <div class="icon-weights" data-testid="icon-weights">
    {#each iconSizes as row (`${row.size}-${row.rendered ?? row.size}`)}
      {@const style = row.rendered
        ? `width: ${row.rendered}px; height: ${row.rendered}px`
        : undefined}
      <div class="icon-weight-row" data-icon-size={row.rendered ?? row.size}>
        <span class="icon-weight-glyphs" style:color="var(--text-primary)">
          <SettingsIcon size={row.size} strokeWidth={2} {style} aria-hidden="true" />
          <CheckIcon size={row.size} strokeWidth={2} {style} aria-hidden="true" />
          <InboxIcon size={row.size} strokeWidth={2} {style} aria-hidden="true" />
          <CircleIcon size={row.size} strokeWidth={2} {style} aria-hidden="true" />
          <EllipsisIcon size={row.size} strokeWidth={2} {style} aria-hidden="true" />
        </span>
        <code>{row.rendered ? `${row.size}px → ${row.rendered}px` : `${row.size}px`}</code>
        <span class="type-values">{row.use}</span>
      </div>
    {/each}
  </div>
</DemoSection>

<style>
  .bp-table {
    display: flex;
  }

  .type-scale {
    display: flex;
    flex-direction: column;
    gap: 6px;
    width: 100%;
  }

  .type-row {
    display: flex;
    align-items: baseline;
    gap: 16px;
  }

  .icon-weights {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    width: 100%;
  }

  .icon-weight-row {
    display: flex;
    align-items: center;
    gap: var(--space-6);
  }

  .icon-weight-glyphs {
    display: inline-flex;
    align-items: center;
    gap: var(--space-5);
    min-width: 200px;
  }

  .icon-weight-row code {
    min-width: 96px;
    font-size: var(--font-size-sm);
    color: var(--text-muted);
  }

  .type-sample {
    min-width: 160px;
    color: var(--text-primary);
  }

  .type-row code {
    font-size: var(--font-size-sm);
    color: var(--text-muted);
    min-width: 140px;
  }

  .type-values {
    font-size: var(--font-size-sm);
    color: var(--text-muted);
  }

  .swatches {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    gap: 8px;
    width: 100%;
  }

  .swatch {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: var(--font-size-sm);
    color: var(--text-secondary);
  }

  .swatch__chip {
    width: 22px;
    height: 22px;
    border-radius: var(--radius-sm);
    border: var(--border-width) solid var(--border-default);
    flex-shrink: 0;
  }
</style>

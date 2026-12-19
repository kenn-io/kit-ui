import { describe, expect, test } from "bun:test";
import { checkSource, UNSUPPRESSIBLE_RULES } from "./rules.mjs";

function svelte(markup: string, style = "", script = ""): string {
  return `<script lang="ts">${script}</script>\n${markup}\n${style ? `<style>\n${style}\n</style>\n` : ""}`;
}

describe("upstreamed shadow linter rules", () => {
  test("native-select flags raw <select> elements", () => {
    const src = svelte(`<select><option>A</option></select>`);
    expect(checkSource(src, "A.svelte", ["native-select"])).toHaveLength(1);
    const ok = svelte(`<SelectDropdown options={[]} value="" onchange={() => {}} />`);
    expect(checkSource(ok, "A.svelte", ["native-select"])).toHaveLength(0);
  });

  test("raw-button flags bare <button> but allows kit-control-states and {@attach}", () => {
    expect(checkSource(svelte(`<button>Click</button>`), "A.svelte", ["raw-button"])).toHaveLength(
      1,
    );
    expect(
      checkSource(svelte(`<button class="kit-control-states">Row</button>`), "A.svelte", [
        "raw-button",
      ]),
    ).toHaveLength(0);
    expect(
      checkSource(svelte(`<button {@attach trigger}>Open</button>`), "A.svelte", ["raw-button"]),
    ).toHaveLength(0);
  });

  test("heading-look flags raw h1-h3, PageHeader size prop, and heading restyling", () => {
    expect(checkSource(svelte(`<h2>Section</h2>`), "A.svelte", ["heading-look"])).toHaveLength(1);
    expect(
      checkSource(svelte(`<PageHeader title="Home" size="lg" />`), "A.svelte", ["heading-look"]),
    ).toHaveLength(1);
    expect(
      checkSource(svelte(``, `.kit-page-header { padding: 4px; }`), "A.svelte", ["heading-look"]),
    ).toHaveLength(1);
    // app.css baseline alignment override stays allowed
    expect(
      checkSource(`.kit-page-header { align-items: baseline; }`, "src/app.css", ["heading-look"], {
        isThemeFile: true,
      }),
    ).toHaveLength(0);
  });

  test("table-look flags zebra, boxed/clipped Table, and wrapper/cell chrome overrides", () => {
    expect(checkSource(svelte(`<Table zebra></Table>`), "A.svelte", ["table-look"])).toHaveLength(
      1,
    );
    expect(
      checkSource(svelte(`<div class="panel"><Table></Table></div>`), "A.svelte", ["table-look"]),
    ).toHaveLength(1);
    expect(
      checkSource(
        svelte(`<div class="scroller"><Table></Table></div>`, `.scroller { overflow: auto; }`),
        "A.svelte",
        ["table-look"],
      ),
    ).toHaveLength(1);
    expect(
      checkSource(
        svelte(``, `.kit-table-wrapper { border: none; } td { padding: 4px; }`),
        "A.svelte",
        ["table-look"],
      ),
    ).toHaveLength(2);
    // Clearing cell padding to 0 is allowed
    expect(
      checkSource(svelte(``, `td.details { padding: 0; }`), "A.svelte", ["table-look"]),
    ).toHaveLength(0);
  });

  test("side-stripe is unsuppressible and exempts blockquote", () => {
    expect(UNSUPPRESSIBLE_RULES.has("side-stripe")).toBe(true);
    const bad = svelte(
      ``,
      `/* kit-ui-check-ignore */\n.card { border-left: 3px solid var(--accent-blue); }`,
    );
    expect(checkSource(bad, "A.svelte", ["side-stripe"])).toHaveLength(1);
    const quote = svelte(``, `blockquote { border-left: 3px solid var(--border-default); }`);
    expect(checkSource(quote, "A.svelte", ["side-stripe"])).toHaveLength(0);
  });

  test("undefined-css-token resolves kit-ui tokens, fallbacks, and defined project tokens", () => {
    const ok = svelte(``, `.a { color: var(--text-primary); background: var(--unknown, #000); }`);
    expect(checkSource(ok, "A.svelte", ["undefined-css-token"])).toHaveLength(0);

    const bad = svelte(``, `.a { color: var(--does-not-exist-ever); }`);
    expect(checkSource(bad, "A.svelte", ["undefined-css-token"])).toHaveLength(1);

    expect(
      checkSource(bad, "A.svelte", ["undefined-css-token"], {
        definedTokens: new Set(["--does-not-exist-ever"]),
      }),
    ).toHaveLength(0);
  });
});

describe("layout and token lockdown rules (D3)", () => {
  test("no-layout-css flags flex and grid declarations outside theme files", () => {
    const src = svelte(``, `.row { display: flex; justify-content: space-between; }`);
    expect(checkSource(src, "A.svelte", ["no-layout-css"])).toHaveLength(2);
  });

  test("no-component-margin allows zero resets on reset elements and flags spacing margins", () => {
    const ok = svelte(``, `p, ul { margin: 0; }`);
    expect(checkSource(ok, "A.svelte", ["no-component-margin"])).toHaveLength(0);
    const bad = svelte(``, `.box { margin-top: var(--space-4); }`);
    expect(checkSource(bad, "A.svelte", ["no-component-margin"])).toHaveLength(1);
  });

  test("no-raw-px flags px on spacing/font-size/radius while allowing var fallbacks and 0", () => {
    const ok = svelte(
      ``,
      `.a { padding: var(--space-4, 16px); margin: 0; border-radius: 9999px; }`,
    );
    expect(checkSource(ok, "A.svelte", ["no-raw-px"])).toHaveLength(0);
    const bad = svelte(``, `.a { padding: 12px; font-size: 13px; border-radius: 6px; }`);
    expect(checkSource(bad, "A.svelte", ["no-raw-px"])).toHaveLength(3);
  });

  test("no-inline-layout-style flags static layout styles and allows CSS custom-property directives", () => {
    expect(
      checkSource(svelte(`<section style="display: flex; gap: 8px"></section>`), "A.svelte", [
        "no-inline-layout-style",
      ]),
    ).toHaveLength(1);
    expect(
      checkSource(svelte(`<section style:--rail-width="240px"></section>`), "A.svelte", [
        "no-inline-layout-style",
      ]),
    ).toHaveLength(0);
  });

  test("no-layout-div flags styled divs but allows bind:this and canvas/landmark roles", () => {
    expect(
      checkSource(svelte(`<div class="row">Hi</div>`), "A.svelte", ["no-layout-div"]),
    ).toHaveLength(1);
    expect(
      checkSource(svelte(`<div class="chart" bind:this={el}></div>`), "A.svelte", [
        "no-layout-div",
      ]),
    ).toHaveLength(0);
    expect(
      checkSource(svelte(`<div class="region" role="region"></div>`), "A.svelte", [
        "no-layout-div",
      ]),
    ).toHaveLength(0);
  });

  test("no-global-kit-override, no-custom-scrollbar, and no-font-display-swap", () => {
    expect(
      checkSource(svelte(``, `.wrap :global(.kit-button) { padding: 0; }`), "A.svelte", [
        "no-global-kit-override",
      ]),
    ).toHaveLength(1);
    expect(
      checkSource(svelte(``, `.pane::-webkit-scrollbar { width: 6px; }`), "A.svelte", [
        "no-custom-scrollbar",
      ]),
    ).toHaveLength(1);
    expect(
      checkSource(`@font-face { font-family: X; font-display: swap; }`, "fonts.css", [
        "no-font-display-swap",
      ]),
    ).toHaveLength(1);
  });
});

describe("locked container and control invariants", () => {
  test("no-nested-card flags Card inside Card unless level=inset", () => {
    expect(
      checkSource(svelte(`<Card><Card>Inner</Card></Card>`), "A.svelte", ["no-nested-card"]),
    ).toHaveLength(1);
    expect(
      checkSource(svelte(`<Card><Card level="inset">Inner</Card></Card>`), "A.svelte", [
        "no-nested-card",
      ]),
    ).toHaveLength(0);
  });

  test("locked-slot-children enforces allowed children in ActionBar and StructuredList", () => {
    const ok = svelte(
      `<ActionBar>{#snippet primary()}{#if ready}<Action presentation="text" label="Save" />{/if}{/snippet}</ActionBar>
<StructuredList>{#each rows as r}<StructuredListRow>{r}</StructuredListRow>{/each}</StructuredList>`,
    );
    expect(checkSource(ok, "A.svelte", ["locked-slot-children"])).toHaveLength(0);

    const bad = svelte(
      `<ActionBar>{#snippet primary()}<span>Nope</span>{/snippet}</ActionBar>
<StructuredList><div>Nope</div></StructuredList>`,
    );
    expect(checkSource(bad, "A.svelte", ["locked-slot-children"])).toHaveLength(2);
  });

  test("no-ascii-bracket-controls, icon-button-requires-label, no-single-option-dropdown, no-uppercase-literal", () => {
    expect(
      checkSource(svelte(`<Button label="[-]" />`), "A.svelte", ["no-ascii-bracket-controls"]),
    ).toHaveLength(1);
    expect(
      checkSource(svelte(`<IconButton><Plus /></IconButton>`), "A.svelte", [
        "icon-button-requires-label",
      ]),
    ).toHaveLength(1);
    expect(
      checkSource(
        svelte(
          `<SelectDropdown options={[{ value: "a", label: "A" }]} value="a" onchange={() => {}} />`,
        ),
        "A.svelte",
        ["no-single-option-dropdown"],
      ),
    ).toHaveLength(1);
    expect(
      checkSource(svelte(``, `.badge { text-transform: uppercase; }`), "A.svelte", [
        "no-uppercase-literal",
      ]),
    ).toHaveLength(1);
  });
});

describe("copy and anti-narration lockdown rules (D4)", () => {
  test("button-label-max-words caps visible static labels at 3 words", () => {
    expect(
      checkSource(svelte(`<Button label="Save changes now" />`), "A.svelte", [
        "button-label-max-words",
      ]),
    ).toHaveLength(0);
    expect(
      checkSource(
        svelte(`<Action presentation="text" label="Click to remove this item" />`),
        "A.svelte",
        ["button-label-max-words"],
      ),
    ).toHaveLength(1);
  });

  test("no-unexempted-subtitle flags description/subtitle on SettingsSection, PageHeader, EmptyState", () => {
    expect(
      checkSource(
        svelte(
          `<SettingsSection title="General" description="Configure general options">x</SettingsSection>`,
        ),
        "A.svelte",
        ["no-unexempted-subtitle"],
      ),
    ).toHaveLength(1);
    expect(
      checkSource(svelte(`<PageHeader title="Work" subtitle="Recent activity" />`), "A.svelte", [
        "no-unexempted-subtitle",
      ]),
    ).toHaveLength(1);
  });

  test("redundant-button-title flags exact-duplicate title matching visible label", () => {
    expect(
      checkSource(svelte(`<Button label="Save" title="Save" />`), "A.svelte", [
        "redundant-button-title",
      ]),
    ).toHaveLength(1);
    expect(
      checkSource(svelte(`<Button label="Save" title="Save changes (Cmd+S)" />`), "A.svelte", [
        "redundant-button-title",
      ]),
    ).toHaveLength(0);
  });

  test("banned-narration-boilerplate catches unambiguous agent filler copy", () => {
    expect(
      checkSource(
        svelte(`<p>Click here to configure your workspace to get started.</p>`),
        "A.svelte",
        ["banned-narration-boilerplate"],
      ),
    ).toHaveLength(1);
    expect(
      checkSource(
        svelte(`<EmptyState title="No rules" description="Manage your rules here" />`),
        "A.svelte",
        ["banned-narration-boilerplate"],
      ),
    ).toHaveLength(1);
  });
});

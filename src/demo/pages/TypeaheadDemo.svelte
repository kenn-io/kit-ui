<script lang="ts">
  import GlobeIcon from "@lucide/svelte/icons/globe";
  import {
    HarnessIcon,
    IconButton,
    Tooltip,
    Typeahead,
    type TypeaheadOption,
  } from "../../lib/index.js";
  import DemoSection from "../DemoSection.svelte";

  let agent = $state("claude");
  const agents = [
    { name: "claude", label: "Claude" },
    { name: "codex", label: "Codex" },
    { name: "custom", label: "Custom" },
  ];

  let repo = $state("");
  const repos = [
    { name: "kenn-io/forge", label: "kenn-io/forge", displayLabel: "Forge" },
    { name: "kenn-io/agentsview", label: "kenn-io/agentsview", displayLabel: "agentsview" },
    { name: "kenn-io/kit-ui", label: "kenn-io/kit-ui", displayLabel: "kit-ui" },
    { name: "kenn-io/infra", label: "kenn-io/infra", displayLabel: "infra" },
  ];

  let remoteValue = $state("server-result");
  let remoteQuery = $state("initial");
  let remoteOptionsQuery = $state("initial");
  let remoteOpenResetCountdown = 0;
  const remoteOptions = $derived<TypeaheadOption[]>(
    remoteOptionsQuery === ""
      ? []
      : remoteOptionsQuery === "group"
        ? [
            {
              name: "server-group",
              label: "Server group",
              expanded: false,
              children: [{ name: "server-child", label: "Server child" }],
            },
          ]
        : remoteOptionsQuery === "updated"
          ? [{ name: "server-result", label: "Updated server result" }]
          : remoteOptionsQuery === "other"
            ? [{ name: "other-result", label: "Other result" }]
            : remoteOptionsQuery === "slow"
              ? [{ name: "slow-result", label: "Slow result" }]
              : remoteOptionsQuery === "old"
                ? [{ name: "shared-result", label: "Old result" }]
                : remoteOptionsQuery === "new"
                  ? [{ name: "shared-result", label: "New result" }]
                  : [{ name: "server-result", label: "Server result" }],
  );
  function updateRemoteQuery(query: string): void {
    remoteQuery = query;
    if (query === "async-open") {
      remoteOptionsQuery = "";
      remoteOpenResetCountdown = 2;
      return;
    }
    if (query === "" && remoteOpenResetCountdown > 0) {
      remoteOptionsQuery = "";
      remoteOpenResetCountdown -= 1;
      if (remoteOpenResetCountdown === 0) {
        setTimeout(() => {
          if (remoteQuery === "") remoteOptionsQuery = "new";
        }, 100);
      }
      return;
    }
    if (query !== "async") {
      remoteOptionsQuery = query;
      return;
    }
    remoteOptionsQuery = "";
    setTimeout(() => {
      if (remoteQuery === "async") remoteOptionsQuery = "new";
    }, 100);
  }
  async function selectRemote(value: string): Promise<void> {
    const selectionQuery = remoteQuery;
    if (value === "slow-result" || selectionQuery === "old") {
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    remoteValue = value;
  }

  let owner = $state("");
  let zone = $state("");
  let iconZone = $state("");
  const iconZoneLabel = $derived(`Time zone: ${iconZone || "Server time"}`);
  const zones: TypeaheadOption[] = [
    { name: "UTC", label: "UTC", meta: "GMT+0" },
    {
      name: "America/Argentina/Buenos_Aires",
      label: "America/Argentina/Buenos_Aires",
      meta: "GMT-3",
    },
    { name: "Europe/Berlin", label: "Europe/Berlin", meta: "GMT+2" },
    { name: "Asia/Tokyo", label: "Asia/Tokyo", meta: "GMT+9" },
  ];
  const owners: TypeaheadOption[] = [
    { name: "project-alpha", label: "project-alpha", meta: "example project" },
    { name: "marius", label: "marius", meta: "42 open" },
    { name: "sam", label: "sam", meta: "7 open" },
    { name: "dana", label: "dana", meta: "on leave" },
  ];

  let branch = $state("main");
  let branchError = $state("");
  const branches: TypeaheadOption[] = [
    { name: "main", label: "main" },
    { name: "release", label: "release" },
    { name: "locked/prod", label: "locked/prod" },
  ];
  function selectBranch(value: string): boolean {
    if (value.startsWith("locked/")) {
      branchError = "That branch is locked";
      return false;
    }
    branchError = "";
    branch = value;
    return true;
  }

  let labels = $state<string[]>(["bug"]);
  const labelOptions: TypeaheadOption[] = [
    { name: "bug", label: "bug", meta: "12" },
    { name: "docs", label: "docs", meta: "4" },
    { name: "feature", label: "feature", meta: "9" },
    { name: "help-wanted", label: "help-wanted", meta: "2" },
    { name: "performance", label: "performance", meta: "3" },
  ];
  function toggleLabel(name: string): void {
    if (name === "") labels = [];
    else if (labels.includes(name)) labels = labels.filter((label) => label !== name);
    else labels = [...labels, name];
  }

  let grouped = $state("");
  const groupedOptions: TypeaheadOption[] = [
    {
      name: "github.com",
      label: "github.com",
      children: [
        { name: "github.com/kenn-io/forge", label: "kenn-io/forge" },
        { name: "github.com/kenn-io/agentsview", label: "kenn-io/agentsview" },
      ],
    },
    {
      name: "gitlab.com",
      label: "gitlab.com",
      expanded: false,
      children: [{ name: "gitlab.com/kenn-io/mirror", label: "kenn-io/mirror" }],
    },
  ];

  let ref = $state("");
  let refKind = $state<"branches" | "tags">("branches");
  let refsLoading = $state(false);
  const refOptions = $derived(
    refKind === "branches"
      ? [
          { name: "main", label: "main" },
          { name: "release", label: "release" },
        ]
      : [
          { name: "v1.0.0", label: "v1.0.0" },
          { name: "v1.1.0", label: "v1.1.0" },
        ],
  );
  function switchRefKind(kind: "branches" | "tags") {
    if (kind === refKind) return;
    refKind = kind;
    refsLoading = true;
    setTimeout(() => (refsLoading = false), 600);
  }
</script>

<DemoSection
  title="Filterable select"
  description="Click the trigger to get a search input; matches are highlighted, arrow keys navigate, Enter selects."
  code={`<Typeahead
  options={repos}
  value={repo}
  fallbackLabel="All repositories"
  placeholder="Filter repositories…"
  inputAttributes={{ spellcheck: false }}
  onselect={(v) => {
    repo = v;
  }}
/>`}
>
  <Typeahead
    options={repos}
    value={repo}
    fallbackLabel="All repositories"
    placeholder="Filter repositories…"
    inputAttributes={{ spellcheck: false }}
    onselect={(v) => {
      repo = v;
    }}
  />
  <span>value: <code data-demo="repo-value">{repo || "(none)"}</code></span>
</DemoSection>

<DemoSection
  title="Compact trigger, wide list"
  description="--typeahead-panel-min-width lets a narrow trigger open a list wide enough for long labels. The list is positioned with its real width, so it stays inside the viewport."
  code={`<div style="width: 9rem; --typeahead-min-width: 0; --typeahead-panel-min-width: 18rem">
  <Typeahead
    options={zones}
    value={zone}
    fallbackLabel="Server time"
    placeholder="Time zone"
    onselect={(v) => {
      zone = v;
    }}
  />
</div>`}
>
  <div style="width: 9rem; --typeahead-min-width: 0; --typeahead-panel-min-width: 18rem">
    <Typeahead
      options={zones}
      value={zone}
      fallbackLabel="Server time"
      placeholder="Time zone"
      onselect={(v) => {
        zone = v;
      }}
    />
  </div>
  <span>value: <code data-demo="zone-value">{zone || "(server time)"}</code></span>
</DemoSection>

<DemoSection
  title="Open from a button the app renders"
  description="The trigger snippet hands an attachment to a button you render, such as an IconButton. The button stays put while the list is open, the search field moves into the popover, and Escape or a choice returns focus to the button. The list is exactly the button's width, so an icon button sets --typeahead-panel-min-width."
  code={`<div style="display: contents; --typeahead-panel-min-width: 15rem">
<Typeahead
  options={zones}
  value={zone}
  fallbackLabel="Server time"
  placeholder="Time zone"
  allowClear
  clearLabel="Server time"
  onselect={(v) => {
    zone = v;
  }}
>
  {#snippet trigger({ attachment })}
    <Tooltip text={label}>
      <IconButton ariaLabel={label} title="" {@attach attachment}>
        <GlobeIcon size={14} aria-hidden="true" />
      </IconButton>
    </Tooltip>
  {/snippet}
</Typeahead>
</div>`}
>
  <div style="display: contents; --typeahead-panel-min-width: 15rem">
    <Typeahead
      options={zones}
      value={iconZone}
      fallbackLabel="Server time"
      placeholder="Time zone"
      allowClear
      clearLabel="Server time"
      onselect={(v) => {
        iconZone = v;
      }}
    >
      {#snippet trigger({ attachment })}
        <Tooltip text={iconZoneLabel}>
          <IconButton ariaLabel={iconZoneLabel} title="" {@attach attachment}>
            <GlobeIcon size={14} aria-hidden="true" />
          </IconButton>
        </Tooltip>
      {/snippet}
    </Typeahead>
  </div>
  <span>value: <code data-demo="icon-zone-value">{iconZone || "(server time)"}</code></span>
</DemoSection>

<DemoSection
  title="Remote option source"
  description="remote disables local filtering while onquery reports input changes so a caller can fetch and replace the option source. Opening, closing, and selection reset the reported query."
  code={`<Typeahead
  remote
  allowClear
  options={remoteOptions}
  value={remoteValue}
  fallbackLabel="Select remote result"
  placeholder="Search remote options…"
  onquery={(query) => {
    remoteQuery = query;
  }}
  onselect={(value) => {
    remoteValue = value;
  }}
/>`}
>
  <Typeahead
    remote
    allowClear
    options={remoteOptions}
    value={remoteValue}
    fallbackLabel="Select remote result"
    placeholder="Search remote options…"
    onquery={(query) => {
      updateRemoteQuery(query);
    }}
    onselect={selectRemote}
  />
  <span>query: <code data-demo="remote-query">{remoteQuery || "(empty)"}</code></span>
  <span>value: <code data-demo="remote-value">{remoteValue || "(none)"}</code></span>
</DemoSection>

<DemoSection
  title="Clear row, custom values, meta"
  description="allowClear prepends a row that selects the empty value; allowCustom lets Enter submit non-empty free text that is not an exact option name, even alongside partial matches; option meta is searched and rendered dim; triggerPrefix labels the closed trigger."
  code={`<Typeahead
  options={owners}
  value={owner}
  allowClear
  allowCustom
  triggerPrefix="owner:"
  fallbackLabel="Anyone"
  placeholder="Filter owners…"
  onselect={(v) => {
    owner = v;
  }}
/>`}
>
  <Typeahead
    options={owners}
    value={owner}
    allowClear
    allowCustom
    triggerPrefix="owner:"
    fallbackLabel="Anyone"
    placeholder="Filter owners…"
    onselect={(v) => {
      owner = v;
    }}
  />
  <span>value: <code data-demo="owner-value">{owner || "(none)"}</code></span>
</DemoSection>

<DemoSection
  title="Veto and error row"
  description="onselect may return false (or throw) to keep the list open; the error prop shows an error row above the options, which stay selectable so a retry can clear it. Selecting locked/prod here is vetoed."
  code={`<Typeahead
  options={branches}
  value={branch}
  error={branchError}
  fallbackLabel="Select branch"
  placeholder="Filter branches…"
  onselect={selectBranch}
/>`}
>
  <Typeahead
    options={branches}
    value={branch}
    error={branchError}
    fallbackLabel="Select branch"
    placeholder="Filter branches…"
    onselect={selectBranch}
  />
  <span>value: <code data-demo="branch-value">{branch}</code></span>
</DemoSection>

<DemoSection
  title="Grouped options"
  description="Options with children render as expand/collapse groups: ArrowRight expands, ArrowLeft collapses (or jumps to the parent), Enter toggles a group and selects a leaf. Filtering searches leaves and keeps their group headers."
  code={`const options: TypeaheadOption[] = [
  {
    name: "github.com",
    label: "github.com",
    children: [
      { name: "github.com/kenn-io/forge", label: "kenn-io/forge" },
    ],
  },
  { name: "gitlab.com", label: "gitlab.com", expanded: false, children: [...] },
];

<Typeahead options={options} value={grouped} … />`}
>
  <Typeahead
    options={groupedOptions}
    value={grouped}
    fallbackLabel="All repos"
    placeholder="Filter grouped repos…"
    onselect={(v) => {
      grouped = v;
    }}
  />
  <span>value: <code data-demo="grouped-value">{grouped || "(none)"}</code></span>
</DemoSection>

<DemoSection
  title="Several choices"
  description="The list stays open after each choice. Use onselect to add or remove names from values."
  code={`<Typeahead
  options={labelOptions}
  multiple
  values={labels}
  fallbackLabel="Any label"
  placeholder="Filter labels…"
  allowClear
  clearLabel="Any label"
  onselect={toggleLabel}
/>`}
>
  <Typeahead
    options={labelOptions}
    multiple
    values={labels}
    fallbackLabel="Any label"
    placeholder="Filter labels…"
    allowClear
    clearLabel="Any label"
    onselect={toggleLabel}
  />
  <span>values: <code data-demo="labels-value">{labels.join(", ") || "(none)"}</code></span>
</DemoSection>

<DemoSection
  title="Header snippet and loading row"
  description="The header snippet renders inside the popover above the options (a Branches/Tags switcher here); loading replaces the rows with a loading row while an async source resolves. placement forces the list above or below the trigger."
  code={`<Typeahead
  options={refOptions}
  value={ref}
  loading={refsLoading}
  placement="top"
  fallbackLabel="Select ref"
  placeholder="Filter refs…"
  onselect={(v) => {
    ref = v;
  }}
>
  {#snippet header()}
    <button class="kit-control-states" type="button" onclick={() => switchRefKind("branches")}>
      Branches
    </button>
    <button class="kit-control-states" type="button" onclick={() => switchRefKind("tags")}>
      Tags
    </button>
  {/snippet}
</Typeahead>`}
>
  <Typeahead
    options={refOptions}
    value={ref}
    loading={refsLoading}
    placement="top"
    fallbackLabel="Select ref"
    placeholder="Filter refs…"
    onselect={(v) => {
      ref = v;
    }}
  >
    {#snippet header()}
      <div class="ref-tabs" data-demo="ref-tabs">
        <button
          class="ref-tab kit-control-states"
          class:active={refKind === "branches"}
          type="button"
          onclick={() => switchRefKind("branches")}
        >
          Branches
        </button>
        <button
          class="ref-tab kit-control-states"
          class:active={refKind === "tags"}
          type="button"
          onclick={() => switchRefKind("tags")}
        >
          Tags
        </button>
      </div>
    {/snippet}
  </Typeahead>
  <span>value: <code data-demo="ref-value">{ref || "(none)"}</code></span>
</DemoSection>

<DemoSection
  title="Optional icons"
  description="Decorative icons accompany options and the selected value."
>
  <div data-testid="typeahead-icons">
    <Typeahead
      options={agents}
      value={agent}
      fallbackLabel="Select agent"
      placeholder="Search agents"
      onselect={(value) => {
        agent = value;
      }}
    >
      {#snippet icon(option)}
        {#if option.name !== "custom"}
          <HarnessIcon
            harness={option.name === "claude" ? "claude" : "openai"}
            size={14}
            decorative
          />
        {/if}
      {/snippet}
    </Typeahead>
  </div>
</DemoSection>

<style>
  .ref-tabs {
    display: flex;
    gap: 2px;
  }

  .ref-tab {
    flex: 1;
    padding: 3px 8px;
    background: transparent;
    border: 0;
    border-radius: var(--radius-sm);
    font-family: inherit;
    font-size: var(--font-size-xs);
    color: var(--text-secondary);
    cursor: pointer;
  }

  .ref-tab:hover {
    background: var(--bg-surface-hover);
  }

  .ref-tab.active {
    background: var(--bg-surface-hover);
    color: var(--text-primary);
    font-weight: 600;
  }
</style>

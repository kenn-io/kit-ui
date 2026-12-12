<script lang="ts">
  import SettingsLayout from "../../lib/components/SettingsLayout.svelte";
  import type { SettingsCategory } from "../../lib/components/settings-layout.js";
  import SettingsSection from "../../lib/components/SettingsSection.svelte";
  import { Button, SearchInput, SegmentedControl, showFlash, Toggle } from "../../lib/index.js";
  import DemoSection from "../DemoSection.svelte";
  import Bell from "@lucide/svelte/icons/bell";
  import Palette from "@lucide/svelte/icons/palette";
  import RefreshCw from "@lucide/svelte/icons/refresh-cw";
  import UserRound from "@lucide/svelte/icons/user-round";

  const categories: SettingsCategory[] = [
    {
      id: "general",
      label: "General",
      group: "Account",
      summary: "Profile and identity",
      icon: UserRound,
    },
    {
      id: "notifications",
      label: "Notifications",
      group: "Account",
      summary: "Desktop alert behavior",
      icon: Bell,
    },
    {
      id: "appearance",
      label: "Appearance",
      group: "Workspace",
      summary: "Theme and density",
      icon: Palette,
    },
    {
      id: "sync",
      label: "Sync",
      group: "Workspace",
      summary: "Background refresh",
      icon: RefreshCw,
    },
  ];

  let active = $state("general");
  let topActive = $state("general");
  let query = $state("");
  const visibleCategories = $derived.by(() => {
    const q = query.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter((c) => `${c.label} ${c.group} ${c.summary}`.toLowerCase().includes(q));
  });
  let displayName = $state("Ada Lovelace");
  let autoSync = $state(true);
  let hideBots = $state(false);
  let theme = $state("system");
  let compactLists = $state(false);
  let wideContent = $state(false);
  let reduceMotion = $state(false);
</script>

<DemoSection
  title="Categorized settings panel"
  description="Sidebar of categories on the left, scrollable SettingsSections on the right, optional pinned footer. Categories can carry a group (heading rendered between runs), an icon, and a summary line; the sidebarHeader snippet hosts app chrome like a settings search. bind:active tracks the selected category; the panel snippet receives its id. Below 760px the sidebar collapses to a top strip (labels only)."
  code={`const categories: SettingsCategory[] = [
  { id: "general", label: "General", group: "Account", summary: "Profile and identity", icon: UserRound },
  { id: "appearance", label: "Appearance", group: "Workspace", summary: "Theme and density" },
];

<SettingsLayout categories={visibleCategories} bind:active title="Settings">
  {#snippet sidebarHeader()}
    <SearchInput bind:value={query} size="sm" block placeholder="Search settings…" />
  {/snippet}
  {#snippet panel(id)}
    {#if id === "general"}
      <SettingsSection title="Profile" description="How you appear to others.">
        …rows…
      </SettingsSection>
    {:else if id === "appearance"}
      …
    {/if}
  {/snippet}
  {#snippet footer()}
    <Button label="Save changes" surface="solid" tone="info" onclick={save} />
  {/snippet}
</SettingsLayout>`}
>
  <div class="settings-host">
    <SettingsLayout categories={visibleCategories} bind:active>
      {#snippet sidebarHeader()}
        <SearchInput bind:value={query} size="sm" block placeholder="Search settings…" />
        {#if visibleCategories.length === 0}
          <p class="empty-nav">No matching settings</p>
        {/if}
      {/snippet}
      {#snippet panel(id)}
        {#if id === "general"}
          <SettingsSection
            title="Profile"
            description="How you appear to other people on this server."
          >
            <label class="row">
              <span class="row__text">
                <span class="row__label">Display name</span>
                <span class="row__hint">Shown next to your activity.</span>
              </span>
              <input class="row__input" type="text" bind:value={displayName} />
            </label>
          </SettingsSection>
        {:else if id === "notifications"}
          <SettingsSection title="Notifications" description="Desktop alert behavior.">
            <div class="row">
              <span class="row__text">
                <span class="row__label">Desktop notifications</span>
              </span>
              <Toggle checked ariaLabel="Desktop notifications" />
            </div>
          </SettingsSection>
        {:else if id === "sync"}
          <SettingsSection title="Sync" description="Background refresh behavior.">
            <div class="row">
              <span class="row__text">
                <span class="row__label">Auto-sync</span>
                <span class="row__hint">Poll providers every few minutes.</span>
              </span>
              <Toggle bind:checked={autoSync} ariaLabel="Auto-sync" />
            </div>
            <div class="row">
              <span class="row__text">
                <span class="row__label">Hide bot activity</span>
                <span class="row__hint">Filter [bot] authors from feeds.</span>
              </span>
              <Toggle bind:checked={hideBots} ariaLabel="Hide bot activity" />
            </div>
          </SettingsSection>
        {:else if id === "appearance"}
          <SettingsSection title="Theme" description="Colors follow the kit-ui theme tokens.">
            <div class="row">
              <span class="row__text">
                <span class="row__label">Color scheme</span>
              </span>
              <SegmentedControl
                options={[
                  { value: "system", label: "System" },
                  { value: "light", label: "Light" },
                  { value: "dark", label: "Dark" },
                ]}
                value={theme}
                onchange={(value) => (theme = value)}
                ariaLabel="Color scheme"
              />
            </div>
          </SettingsSection>
          <SettingsSection title="Density">
            <div class="row">
              <span class="row__text">
                <span class="row__label">Compact lists</span>
                <span class="row__hint">Tighter rows in tables and feeds.</span>
              </span>
              <Toggle bind:checked={compactLists} ariaLabel="Compact lists" />
            </div>
          </SettingsSection>
          <SettingsSection title="Layout" description="Where panels sit in the window.">
            <div class="row">
              <span class="row__text">
                <span class="row__label">Wide content</span>
                <span class="row__hint">Let tables use the full window width.</span>
              </span>
              <Toggle bind:checked={wideContent} ariaLabel="Wide content" />
            </div>
          </SettingsSection>
          <SettingsSection title="Motion" description="How the interface animates.">
            <div class="row">
              <span class="row__text">
                <span class="row__label">Reduce motion</span>
                <span class="row__hint">Replace slides with fades.</span>
              </span>
              <Toggle bind:checked={reduceMotion} ariaLabel="Reduce motion" />
            </div>
          </SettingsSection>
        {/if}
      {/snippet}
      {#snippet footer()}
        <Button
          label="Save changes"
          surface="solid"
          tone="info"
          onclick={() => showFlash("Settings saved (not really)")}
        />
      {/snippet}
    </SettingsLayout>
  </div>
</DemoSection>

<DemoSection
  title="Categories across the top"
  description="Setting categoriesPlacement to top shows the categories as a row of pills above the panel at every width, the selected one filled inside a darker track like the top bar tabs. For apps whose own sidebar leaves no room for a second left column. Group headings, icons and summaries are hidden, as in the narrow strip."
  code={`<SettingsLayout categories={categories} bind:active categoriesPlacement="top">
  {#snippet panel(id)}…{/snippet}
  {#snippet footer()}
    <Button label="Save changes" surface="solid" tone="info" onclick={save} />
  {/snippet}
</SettingsLayout>`}
>
  <div class="settings-host">
    <SettingsLayout {categories} bind:active={topActive} categoriesPlacement="top">
      {#snippet panel(id)}
        <SettingsSection
          title={categories.find((c) => c.id === id)?.label ?? id}
          description="The open category's panel sits below the pills."
        >
          <div class="row">
            <span class="row__text">
              <span class="row__label">Auto-sync</span>
              <span class="row__hint">Poll providers every few minutes.</span>
            </span>
            <Toggle bind:checked={autoSync} ariaLabel="Auto-sync" />
          </div>
        </SettingsSection>
      {/snippet}
      {#snippet footer()}
        <Button
          label="Save changes"
          surface="solid"
          tone="info"
          onclick={() => showFlash("Settings saved (not really)")}
        />
      {/snippet}
    </SettingsLayout>
  </div>
</DemoSection>

<DemoSection
  title="SettingsSection on its own"
  description="A bordered card: title header, optional muted description, and a column of rows. Usable outside SettingsLayout too (e.g. a one-off preferences modal)."
  code={`<SettingsSection title="Sync" description="Background refresh behavior.">
  <label>…row…</label>
</SettingsSection>`}
>
  <div class="section-host">
    <SettingsSection
      title="Notifications"
      description="Standalone section without the surrounding layout."
    >
      <div class="row">
        <span class="row__text">
          <span class="row__label">Desktop notifications</span>
        </span>
        <Toggle checked ariaLabel="Desktop notifications" />
      </div>
    </SettingsSection>
  </div>
</DemoSection>

<style>
  .settings-host {
    width: 100%;
    height: 460px;
    display: flex;
    border: var(--border-width) solid var(--border-muted);
    border-radius: var(--radius-md);
    overflow: hidden;
  }

  .empty-nav {
    margin: 0;
    padding: 0 var(--space-4);
    color: var(--text-muted);
    font-size: var(--font-size-xs);
  }

  .section-host {
    width: 100%;
    max-width: 480px;
  }

  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-6);
  }

  .row__text {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    min-width: 0;
  }

  .row__label {
    color: var(--text-primary);
    font-size: var(--font-size-sm);
    font-weight: 500;
  }

  .row__hint {
    color: var(--text-muted);
    font-size: var(--font-size-xs);
  }

  .row__input {
    width: 180px;
    padding: var(--space-2) var(--space-4);
    border: var(--border-width) solid var(--border-default);
    border-radius: var(--radius-sm);
    background: var(--bg-inset);
    color: var(--text-primary);
    font-family: inherit;
    font-size: var(--font-size-sm);
  }
</style>

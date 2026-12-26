<script lang="ts">
  import type { Component } from "svelte";
  import { MediaQuery } from "svelte/reactivity";
  import {
    Disclosure,
    FlashBanner,
    getHighContrast,
    getThemeName,
    initTheme,
    KIT_THEMES,
    MEDIA,
    overlayScrollbars,
    SearchInput,
    SelectDropdown,
    setHighContrast,
    setThemeName,
    ThemeToggle,
    Toggle,
  } from "../lib/index.js";
  import ActionDemo from "./pages/ActionDemo.svelte";
  import AdaptiveActionGridDemo from "./pages/AdaptiveActionGridDemo.svelte";
  import AppSidebarDemo from "./pages/AppSidebarDemo.svelte";
  import AvatarDemo from "./pages/AvatarDemo.svelte";
  import BottomDockDemo from "./pages/BottomDockDemo.svelte";
  import ButtonDemo from "./pages/ButtonDemo.svelte";
  import CalendarDemo from "./pages/CalendarDemo.svelte";
  import DayLaneDemo from "./pages/DayLaneDemo.svelte";
  import CardDemo from "./pages/CardDemo.svelte";
  import CheckboxDemo from "./pages/CheckboxDemo.svelte";
  import ChipDemo from "./pages/ChipDemo.svelte";
  import ChipStackDemo from "./pages/ChipStackDemo.svelte";
  import CodeBlockDemo from "./pages/CodeBlockDemo.svelte";
  import ColorInputDemo from "./pages/ColorInputDemo.svelte";
  import ColorLabelDemo from "./pages/ColorLabelDemo.svelte";
  import PaletteDemo from "./pages/PaletteDemo.svelte";
  import CommandPaletteDemo from "./pages/CommandPaletteDemo.svelte";
  import ConfirmDialogDemo from "./pages/ConfirmDialogDemo.svelte";
  import CopyCommandDemo from "./pages/CopyCommandDemo.svelte";
  import CopyValueDemo from "./pages/CopyValueDemo.svelte";
  import CopyButtonDemo from "./pages/CopyButtonDemo.svelte";
  import DetailDrawerDemo from "./pages/DetailDrawerDemo.svelte";
  import DiffViewerDemo from "./pages/DiffViewerDemo.svelte";
  import DraftsDemo from "./pages/DraftsDemo.svelte";
  import DisclosureDemo from "./pages/DisclosureDemo.svelte";
  import EmptyStateDemo from "./pages/EmptyStateDemo.svelte";
  import FilterDropdownDemo from "./pages/FilterDropdownDemo.svelte";
  import FindBarDemo from "./pages/FindBarDemo.svelte";
  import FitStagesDemo from "./pages/FitStagesDemo.svelte";
  import FlashBannerDemo from "./pages/FlashBannerDemo.svelte";
  import FormFieldDemo from "./pages/FormFieldDemo.svelte";
  import HarnessIconDemo from "./pages/HarnessIconDemo.svelte";
  import IconButtonDemo from "./pages/IconButtonDemo.svelte";
  import ImageDiffDemo from "./pages/ImageDiffDemo.svelte";
  import ImagePreviewDemo from "./pages/ImagePreviewDemo.svelte";
  import KbdBadgeDemo from "./pages/KbdBadgeDemo.svelte";
  import LayoutDemo from "./pages/LayoutDemo.svelte";
  import ListEditorDemo from "./pages/ListEditorDemo.svelte";
  import LoadErrorDemo from "./pages/LoadErrorDemo.svelte";
  import LoadOnScrollDemo from "./pages/LoadOnScrollDemo.svelte";
  import MarkdownDemo from "./pages/MarkdownDemo.svelte";
  import MarkdownDiffDemo from "./pages/MarkdownDiffDemo.svelte";
  import MediaViewerDemo from "./pages/MediaViewerDemo.svelte";
  import MenuDemo from "./pages/MenuDemo.svelte";
  import MentionTextareaDemo from "./pages/MentionTextareaDemo.svelte";
  import MermaidDemo from "./pages/MermaidDemo.svelte";
  import MobileDemo from "./pages/MobileDemo.svelte";
  import AppSidebarFrame from "./AppSidebarFrame.svelte";
  import MobileFrame from "./MobileFrame.svelte";
  import ModalDemo from "./pages/ModalDemo.svelte";
  import ShortcutSheetDemo from "./pages/ShortcutSheetDemo.svelte";
  import NoticeDemo from "./pages/NoticeDemo.svelte";
  import SearchByMeaningDemo from "./pages/SearchByMeaningDemo.svelte";
  import NumberInputDemo from "./pages/NumberInputDemo.svelte";
  import PageFrameDemo from "./pages/PageFrameDemo.svelte";
  import PageHeaderDemo from "./pages/PageHeaderDemo.svelte";
  import PanZoomDemo from "./pages/PanZoomDemo.svelte";
  import PierreFileDiffDemo from "./pages/PierreFileDiffDemo.svelte";
  import PopoverDemo from "./pages/PopoverDemo.svelte";
  import ProviderBrandDemo from "./pages/ProviderBrandDemo.svelte";
  import DatePickerDemo from "./pages/DatePickerDemo.svelte";
  import DateRangePickerDemo from "./pages/DateRangePickerDemo.svelte";
  import RadioGroupDemo from "./pages/RadioGroupDemo.svelte";
  import RefreshControlDemo from "./pages/RefreshControlDemo.svelte";
  import ResourceStateDemo from "./pages/ResourceStateDemo.svelte";
  import SavedSettingsDemo from "./pages/SavedSettingsDemo.svelte";
  import ScrollBoxDemo from "./pages/ScrollBoxDemo.svelte";
  import SectionHeadingDemo from "./pages/SectionHeadingDemo.svelte";
  import SegmentedControlDemo from "./pages/SegmentedControlDemo.svelte";
  import SelectDropdownDemo from "./pages/SelectDropdownDemo.svelte";
  import SettingsLayoutDemo from "./pages/SettingsLayoutDemo.svelte";
  import SettingsRowDemo from "./pages/SettingsRowDemo.svelte";
  import SidebarDemo from "./pages/SidebarDemo.svelte";
  import SpinnerDemo from "./pages/SpinnerDemo.svelte";
  import SplitResizeHandleDemo from "./pages/SplitResizeHandleDemo.svelte";
  import StatusBarDemo from "./pages/StatusBarDemo.svelte";
  import StatusDotDemo from "./pages/StatusDotDemo.svelte";
  import StructuredListDemo from "./pages/StructuredListDemo.svelte";
  import TableDemo from "./pages/TableDemo.svelte";
  import TabsDemo from "./pages/TabsDemo.svelte";
  import TextInputDemo from "./pages/TextInputDemo.svelte";
  import TextMatchingDemo from "./pages/TextMatchingDemo.svelte";
  import TimelineDemo from "./pages/TimelineDemo.svelte";
  import ThemeDemo from "./pages/ThemeDemo.svelte";
  import ThemeModeDemo from "./pages/ThemeModeDemo.svelte";
  import FolderBrowserDemo from "./pages/FolderBrowserDemo.svelte";
  import ThemePickerDemo from "./pages/ThemePickerDemo.svelte";
  import ThemesDemo from "./pages/ThemesDemo.svelte";
  import ThemeToggleDemo from "./pages/ThemeToggleDemo.svelte";
  import ToggleDemo from "./pages/ToggleDemo.svelte";
  import TooltipDemo from "./pages/TooltipDemo.svelte";
  import TopBarDemo from "./pages/TopBarDemo.svelte";
  import TypeaheadDemo from "./pages/TypeaheadDemo.svelte";
  import VirtualListDemo from "./pages/VirtualListDemo.svelte";
  import VirtualTableDemo from "./pages/VirtualTableDemo.svelte";

  interface Page {
    id: string;
    label: string;
    component: Component;
  }

  // ?mobile-frame renders the sample screen for the Mobile-preview iframes
  // instead of the gallery shell.
  const isMobileFrame = new URLSearchParams(location.search).has("mobile-frame");
  // ?app-sidebar-frame renders the sample app for the AppSidebar iframes.
  const isAppSidebarFrame = new URLSearchParams(location.search).has("app-sidebar-frame");

  // Gallery meta-pages stay pinned at the top; component pages below are
  // sorted alphabetically by label regardless of declaration order.
  const metaPages: Page[] = [
    { id: "theme", label: "Theme tokens", component: ThemeDemo },
    { id: "themes", label: "Themes", component: ThemesDemo },
    { id: "mobile", label: "Mobile preview", component: MobileDemo },
  ];

  const componentPages: Page[] = [
    {
      id: "action",
      label: "Action & ActionBar",
      component: ActionDemo,
    },
    {
      id: "adaptive-action-grid",
      label: "AdaptiveActionGrid",
      component: AdaptiveActionGridDemo,
    },
    { id: "app-sidebar", label: "AppSidebar", component: AppSidebarDemo },
    { id: "avatar", label: "Avatar", component: AvatarDemo },
    { id: "bottom-dock", label: "BottomDock", component: BottomDockDemo },
    { id: "button", label: "Button", component: ButtonDemo },
    { id: "calendar", label: "Calendar", component: CalendarDemo },
    { id: "card", label: "Card", component: CardDemo },
    { id: "day-lane", label: "DayLane", component: DayLaneDemo },
    { id: "checkbox", label: "Checkbox", component: CheckboxDemo },
    { id: "chip", label: "Chip", component: ChipDemo },
    { id: "chip-stack", label: "ChipStack", component: ChipStackDemo },
    { id: "code-block", label: "CodeBlock", component: CodeBlockDemo },
    { id: "color-input", label: "ColorInput", component: ColorInputDemo },
    { id: "color-label", label: "ColorLabel", component: ColorLabelDemo },
    { id: "command-palette", label: "CommandPalette", component: CommandPaletteDemo },
    { id: "confirm-dialog", label: "ConfirmDialog", component: ConfirmDialogDemo },
    { id: "copy-command", label: "CopyCommand", component: CopyCommandDemo },
    { id: "copy-value", label: "CopyValue", component: CopyValueDemo },
    { id: "copy-button", label: "CopyButton", component: CopyButtonDemo },
    { id: "detail-drawer", label: "DetailDrawer", component: DetailDrawerDemo },
    { id: "diff-viewer", label: "DiffViewer", component: DiffViewerDemo },
    { id: "disclosure", label: "Disclosure", component: DisclosureDemo },
    { id: "drafts", label: "Drafts", component: DraftsDemo },
    { id: "empty-state", label: "EmptyState", component: EmptyStateDemo },
    { id: "filter-dropdown", label: "FilterDropdown", component: FilterDropdownDemo },
    { id: "find-bar", label: "FindBar", component: FindBarDemo },
    { id: "fit-stages", label: "FitStages", component: FitStagesDemo },
    { id: "flash-banner", label: "FlashBanner", component: FlashBannerDemo },
    { id: "form-field", label: "FormField", component: FormFieldDemo },
    { id: "harness-icon", label: "HarnessIcon", component: HarnessIconDemo },
    { id: "icon-button", label: "IconButton", component: IconButtonDemo },
    { id: "image-diff", label: "ImageDiff", component: ImageDiffDemo },
    { id: "image-preview", label: "ImagePreview", component: ImagePreviewDemo },
    { id: "kbd-badge", label: "KbdBadge", component: KbdBadgeDemo },
    { id: "layout", label: "Layout", component: LayoutDemo },
    { id: "list-editor", label: "ListEditor", component: ListEditorDemo },
    { id: "load-error", label: "LoadError", component: LoadErrorDemo },
    { id: "load-on-scroll", label: "Load on scroll", component: LoadOnScrollDemo },
    { id: "markdown", label: "Markdown", component: MarkdownDemo },
    { id: "markdown-diff", label: "MarkdownDiff", component: MarkdownDiffDemo },
    { id: "media-viewer", label: "MediaViewer", component: MediaViewerDemo },
    { id: "menu", label: "Menu", component: MenuDemo },
    { id: "mention-textarea", label: "MentionTextarea", component: MentionTextareaDemo },
    { id: "mermaid", label: "Mermaid", component: MermaidDemo },
    { id: "modal", label: "Modal", component: ModalDemo },
    { id: "shortcut-sheet", label: "ShortcutSheet", component: ShortcutSheetDemo },
    { id: "notice", label: "Notice", component: NoticeDemo },
    { id: "search-by-meaning", label: "Search by meaning", component: SearchByMeaningDemo },
    { id: "number-input", label: "NumberInput", component: NumberInputDemo },
    { id: "page-frame", label: "PageFrame", component: PageFrameDemo },
    { id: "page-header", label: "PageHeader", component: PageHeaderDemo },
    { id: "palette", label: "Palette", component: PaletteDemo },
    { id: "pan-zoom", label: "Pan and zoom", component: PanZoomDemo },
    { id: "pierre-file-diff", label: "PierreFileDiff", component: PierreFileDiffDemo },
    { id: "popover", label: "Popover", component: PopoverDemo },
    { id: "provider-brand", label: "Provider brand", component: ProviderBrandDemo },
    { id: "date-picker", label: "DatePicker", component: DatePickerDemo },
    { id: "date-range-picker", label: "DateRangePicker", component: DateRangePickerDemo },
    { id: "radio-group", label: "RadioGroup", component: RadioGroupDemo },
    { id: "refresh-control", label: "RefreshControl", component: RefreshControlDemo },
    { id: "resource-state", label: "ResourceState", component: ResourceStateDemo },
    { id: "saved-settings", label: "Saved settings", component: SavedSettingsDemo },
    { id: "scroll-box", label: "ScrollBox", component: ScrollBoxDemo },
    { id: "section-heading", label: "SectionHeading", component: SectionHeadingDemo },
    { id: "segmented-control", label: "SegmentedControl", component: SegmentedControlDemo },
    { id: "select-dropdown", label: "SelectDropdown", component: SelectDropdownDemo },
    { id: "settings-layout", label: "SettingsLayout", component: SettingsLayoutDemo },
    { id: "settings-row", label: "SettingsRow", component: SettingsRowDemo },
    { id: "sidebar", label: "CollapsibleSidebar", component: SidebarDemo },
    { id: "spinner", label: "Spinner", component: SpinnerDemo },
    { id: "split-resize", label: "SplitResizeHandle", component: SplitResizeHandleDemo },
    { id: "status-bar", label: "StatusBar", component: StatusBarDemo },
    { id: "status-dot", label: "StatusDot", component: StatusDotDemo },
    { id: "structured-list", label: "StructuredList", component: StructuredListDemo },
    { id: "table", label: "Table", component: TableDemo },
    { id: "tabs", label: "Tabs", component: TabsDemo },
    { id: "text-input", label: "TextInput", component: TextInputDemo },
    { id: "text-matching", label: "Text matching", component: TextMatchingDemo },
    { id: "timeline", label: "Timeline", component: TimelineDemo },
    { id: "toggle", label: "Toggle", component: ToggleDemo },
    { id: "theme-mode", label: "Theme mode", component: ThemeModeDemo },
    { id: "folder-browser", label: "FolderBrowser", component: FolderBrowserDemo },
    { id: "theme-picker", label: "ThemePicker", component: ThemePickerDemo },
    { id: "theme-toggle", label: "ThemeToggle", component: ThemeToggleDemo },
    { id: "tooltip", label: "Tooltip", component: TooltipDemo },
    { id: "top-bar", label: "TopBar", component: TopBarDemo },
    { id: "typeahead", label: "Typeahead", component: TypeaheadDemo },
    { id: "virtual-list", label: "VirtualList", component: VirtualListDemo },
    { id: "virtual-table", label: "VirtualTable", component: VirtualTableDemo },
  ].sort((a, b) => a.label.localeCompare(b.label));

  const pages: Page[] = [...metaPages, ...componentPages];

  // In-page anchors (a Disclosure id, say) start with their page id, as in
  // `disclosure-seats`. Resolving them to the page with the longest matching
  // prefix keeps direct links, reloads, and Back on the page that owns them.
  function pageForHash(hash: string): string {
    if (!hash) return "theme";
    if (pages.some((p) => p.id === hash)) return hash;
    const owners = pages.filter((p) => hash.startsWith(`${p.id}-`));
    return owners.sort((a, b) => b.id.length - a.id.length)[0]?.id ?? hash;
  }

  let activeId = $state(pageForHash(typeof location !== "undefined" ? location.hash.slice(1) : ""));
  let filter = $state("");

  initTheme();

  function matches(page: Page): boolean {
    const q = filter.trim().toLowerCase();
    if (!q) return true;
    return page.label.toLowerCase().includes(q) || page.id.includes(q);
  }

  const visibleMeta = $derived(metaPages.filter(matches));
  const visibleComponents = $derived(componentPages.filter(matches));

  const activePage = $derived(pages.find((p) => p.id === activeId) ?? pages[0]!);
  const ActiveComponent = $derived(activePage.component);

  // On phones the component list folds into a "Components" row above the demo.
  const compact = new MediaQuery(MEDIA.compact);
  let navOpen = $state(false);
  let compactNavEl = $state<HTMLElement>();

  // Leaving compact closes the list, so a return to compact starts closed.
  $effect(() => {
    if (!compact.current) navOpen = false;
  });

  function navigate(id: string) {
    activeId = id;
    location.hash = id;
    if (compact.current) {
      navOpen = false;
      compactNavEl?.querySelector("summary")?.focus();
    }
  }
  let navFrameEl = $state<HTMLDivElement>();
  let contentEl = $state<HTMLElement>();
</script>

<svelte:window
  onhashchange={() => {
    activeId = pageForHash(location.hash.slice(1));
    navOpen = false;
  }}
/>

{#if isMobileFrame}
  <MobileFrame />
{:else if isAppSidebarFrame}
  <AppSidebarFrame />
{:else}
  {@render gallery()}
{/if}

{#snippet navLink(page: Page)}
  <button
    class="sidebar__link kit-control-states"
    class:active={page.id === activeId}
    type="button"
    onclick={() => navigate(page.id)}
  >
    {page.label}
  </button>
{/snippet}

{#snippet brand()}
  <div class="sidebar__brand">
    <span class="sidebar__title">kit-ui</span>
    <span class="sidebar__subtitle">component gallery</span>
  </div>
{/snippet}

{#snippet navList()}
  <div class="sidebar__filter">
    <SearchInput
      bind:value={filter}
      placeholder="Filter components…"
      ariaLabel="Filter components"
      size="sm"
      block
    />
  </div>
  <div class="sidebar__nav-frame" bind:this={navFrameEl}>
    <nav class="sidebar__nav" {@attach overlayScrollbars({ axis: "both", host: navFrameEl })}>
      {#each visibleMeta as page (page.id)}
        {@render navLink(page)}
      {/each}
      {#if visibleMeta.length > 0 && visibleComponents.length > 0}
        <div class="sidebar__divider" aria-hidden="true"></div>
      {/if}
      {#each visibleComponents as page (page.id)}
        {@render navLink(page)}
      {/each}
      {#if visibleMeta.length === 0 && visibleComponents.length === 0}
        <span class="sidebar__empty">No matches</span>
      {/if}
    </nav>
  </div>
{/snippet}

{#snippet gallery()}
  <FlashBanner top="16px" />

  <div class="shell" class:shell--compact={compact.current}>
    {#if compact.current}
      <header class="compact-nav" bind:this={compactNavEl}>
        {@render brand()}
        <Disclosure variant="plain" title="Components" bind:open={navOpen}>
          {@render navList()}
        </Disclosure>
      </header>
    {:else}
      <aside class="sidebar">
        {@render brand()}
        {@render navList()}
      </aside>
    {/if}

    <main class="content" bind:this={contentEl}>
      <header class="content__topbar">
        <h2 class="content__heading">{activePage.label}</h2>
        <div class="content__theme-controls">
          <SelectDropdown
            value={getThemeName() ?? ""}
            options={[
              { value: "", label: "Default theme" },
              ...KIT_THEMES.map((t) => ({ value: t.name, label: t.label })),
            ]}
            onchange={(v) => setThemeName(v || null)}
            title="Theme"
          />
          <ThemeToggle variant="segmented" />
          <Toggle checked={getHighContrast()} onchange={setHighContrast} label="High contrast" />
        </div>
      </header>
      <div class="content__body" {@attach overlayScrollbars({ axis: "both", host: contentEl })}>
        <ActiveComponent />
      </div>
    </main>
  </div>
{/snippet}

<style>
  .shell {
    display: flex;
    height: 100%;
  }

  .sidebar {
    display: flex;
    flex-direction: column;
    width: 200px;
    flex-shrink: 0;
    border-right: 1px solid var(--border-default);
    background: var(--bg-surface);
    padding: 16px 10px 0;
    overflow: hidden;
  }

  .sidebar__nav-frame {
    position: relative;
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
    overflow: hidden;
  }

  .sidebar__brand {
    display: flex;
    flex-direction: column;
    padding: 0 8px 14px;
  }

  .sidebar__title {
    font-size: var(--font-size-lg);
    font-weight: 700;
  }

  .sidebar__subtitle {
    font-size: var(--font-size-xs);
    color: var(--text-muted);
  }

  .sidebar__filter {
    padding: 0 0 10px;
  }

  .sidebar__nav {
    display: flex;
    flex-direction: column;
    gap: 1px;
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding-bottom: 16px;
  }

  .sidebar__divider {
    height: 1px;
    margin: 6px 8px;
    background: var(--border-muted);
    flex-shrink: 0;
  }

  .sidebar__empty {
    padding: 5px 8px;
    font-size: var(--font-size-sm);
    color: var(--text-muted);
  }

  .sidebar__link {
    display: block;
    width: 100%;
    padding: 5px 8px;
    border: 0;
    background: transparent;
    color: var(--text-secondary);
    font-family: inherit;
    font-size: var(--font-size-md);
    text-align: left;
    border-radius: var(--radius-sm);
    cursor: pointer;
  }

  .sidebar__link:hover {
    background: var(--bg-surface-hover);
    color: var(--text-primary);
  }

  .sidebar__link.active {
    background: color-mix(in srgb, var(--accent-blue) 12%, transparent);
    color: var(--accent-blue);
    font-weight: 600;
  }

  .content {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  /* Theme controls ride a pinned header so every page can flip theme,
   * mode, and high contrast without scrolling back to chrome. */
  .content__topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: var(--space-4) var(--space-6);
    flex-shrink: 0;
    padding: var(--space-5) 32px;
    border-bottom: 1px solid var(--border-muted);
    background: var(--bg-surface);
  }

  .content__theme-controls {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--space-6);
  }

  .content__body {
    flex: 1;
    overflow-y: auto;
    padding: 20px 32px 64px;
    /* Table headers that stick to this scroller cover its top padding. */
    --kit-table-sticky-top: -20px;
  }

  .content__heading {
    font-size: var(--font-size-xl);
    font-weight: 700;
    margin: 0;
  }

  .compact-nav {
    padding: var(--space-4) 16px;
    border-bottom: 1px solid var(--border-default);
    background: var(--bg-surface);
  }

  .compact-nav .sidebar__brand {
    flex-direction: row;
    align-items: baseline;
    gap: var(--space-4);
    padding: 0;
  }

  .compact-nav .sidebar__nav-frame {
    max-height: 50dvh;
  }

  .shell--compact {
    flex-direction: column;
  }

  .shell--compact .content {
    min-height: 0;
  }

  .shell--compact .content__topbar,
  .shell--compact .content__body {
    padding-inline: 16px;
  }
</style>

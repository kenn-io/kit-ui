// Components
export { default as FormField } from "./components/FormField.svelte";
export type { FieldState, FormFieldType } from "./components/form-field.js";
export { default as Notice } from "./components/Notice.svelte";
export type { NoticeTone, NoticeVariant } from "./components/notice.js";
export { default as PageFrame } from "./components/PageFrame.svelte";
export { default as Accordion } from "./components/Accordion.svelte";
export { default as Action } from "./components/Action.svelte";
export { default as ActionBar } from "./components/ActionBar.svelte";
export type {
  ActionBarAlign,
  ActionIcon,
  ActionPresentation,
  ActionProps,
  ActionSymbolProps,
  ActionTextProps,
} from "./components/action.js";
export { default as AdaptiveActionGrid } from "./components/AdaptiveActionGrid.svelte";
export type {
  AdaptiveActionGridFrame,
  AdaptiveActionGridItem,
  AdaptiveActionGridLayout,
  AdaptiveActionGridMode,
  AdaptiveActionGridRadius,
  AdaptiveActionGridSpace,
} from "./components/adaptive-action-grid.js";
export { default as AppSidebar } from "./components/AppSidebar.svelte";
export type {
  SidebarGroup,
  SidebarLocation,
  SidebarSection,
  SidebarView,
  SidebarViewRun,
} from "./components/app-sidebar.js";
export { default as Avatar } from "./components/Avatar.svelte";
export type { AvatarShape, AvatarTone } from "./components/avatar.js";
export { default as BottomDock } from "./components/BottomDock.svelte";
export { default as Button } from "./components/Button.svelte";
export type { ButtonSize, ButtonSurface, ButtonTone } from "./components/button.js";
export { default as Calendar } from "./components/Calendar.svelte";
export { default as Checkbox } from "./components/Checkbox.svelte";
export { default as Card } from "./components/Card.svelte";
export type { CardLayout, CardLevel, CardPadding, CardTone } from "./components/card.js";
export { default as Chip } from "./components/Chip.svelte";
export type { ChipSize, ChipTone } from "./components/chip.js";
export { default as ChipStack } from "./components/ChipStack.svelte";
export { default as CodeBlock } from "./components/CodeBlock.svelte";
export { default as CollapsibleSidebar } from "./components/CollapsibleSidebar.svelte";
export { default as ColorInput } from "./components/ColorInput.svelte";
export type { ColorInputSize, ColorInputSwatch } from "./components/color-input.js";
export { default as ColorLabel } from "./components/ColorLabel.svelte";
export type { ColorLabelSize } from "./components/color-label.js";
export { default as CommandPalette } from "./components/CommandPalette.svelte";
export { default as CommentCard } from "./components/CommentCard.svelte";
export { default as ConfirmDialog } from "./components/ConfirmDialog.svelte";
export type { PaletteCommand, PaletteLeaf } from "./components/command-palette.js";
export { default as CopyCommand } from "./components/CopyCommand.svelte";
export { default as CopyValue } from "./components/CopyValue.svelte";
export { default as CopyButton } from "./components/CopyButton.svelte";
export { default as DetailDrawer } from "./components/DetailDrawer.svelte";
export { default as Disclosure } from "./components/Disclosure.svelte";
export type { DisclosureSummaryAttributes, DisclosureVariant } from "./components/disclosure.js";
export { default as DiffStats } from "./components/DiffStats.svelte";
export { formatDiffStat } from "./components/diff-stats.js";
export { default as DiffViewer } from "./components/DiffViewer.svelte";
export {
  defaultSelectedDiffPath,
  diffFileHunkCount,
  formatDiffFileDisplayPath,
  groupDiffFiles,
  normalizeDiffFileStatus,
  type DiffFileChangeFilter,
  type DiffFileEntry,
  type DiffFileGroup,
  type DiffFileSlotContext,
  type DiffFileViewerMode,
  type DiffMainSlotContext,
  type DiffNarrowBreakpoint,
  type DiffViewerFile,
  type GroupedDiffFiles,
  type GroupDiffFilesOptions,
} from "./components/diff-viewer.js";
export { default as EmptyState } from "./components/EmptyState.svelte";
export { default as ListEditor } from "./components/ListEditor.svelte";
export { default as LoadError } from "./components/LoadError.svelte";
export { default as FilterDropdown } from "./components/FilterDropdown.svelte";
export type { FilterDropdownItem, FilterDropdownSection } from "./components/filter-dropdown.js";
export { default as FindBar } from "./components/FindBar.svelte";
export { default as FitStages } from "./components/FitStages.svelte";
export { default as FlashBanner } from "./components/FlashBanner.svelte";
export { default as HarnessIcon } from "./components/HarnessIcon.svelte";
export {
  HARNESS_ICONS,
  harnessIconInfo,
  isHarnessIconId,
  type HarnessIconId,
  type HarnessIconInfo,
} from "./components/harness-icon.js";
export { default as IconButton } from "./components/IconButton.svelte";
export type {
  IconButtonSize,
  IconButtonSurface,
  IconButtonTone,
} from "./components/icon-button.js";
export { default as ImageDiff } from "./components/ImageDiff.svelte";
export type {
  ImageDiffLabels,
  ImageDiffMode,
  ImageDiffSide,
  ImageDimensions,
} from "./components/image-diff.js";
export { default as ImagePreview } from "./components/ImagePreview.svelte";
export { default as KbdBadge } from "./components/KbdBadge.svelte";
export { default as VStack } from "./components/VStack.svelte";
export { default as HStack } from "./components/HStack.svelte";
export { default as Spread } from "./components/Spread.svelte";
export { default as AutoGrid } from "./components/AutoGrid.svelte";
export { default as SplitPane } from "./components/SplitPane.svelte";
export {
  resolveFlexAlign,
  resolveFlexJustify,
  resolveGridMinWidth,
  resolveLayoutGap,
  resolveSplitSideWidth,
  type GridMinWidth,
  type InlineAlign,
  type InlineJustify,
  type LayoutGap,
  type SemanticGap,
  type SpaceStep,
  type SplitMobileMode,
  type SplitResizeConfig,
  type SplitSidePosition,
  type SplitSideWidth,
  type StackAlign,
  type StackTag,
} from "./components/layout.js";
export { default as Markdown } from "./components/Markdown.svelte";
export { default as MarkdownDiff } from "./components/MarkdownDiff.svelte";
export type {
  MarkdownDiffBlockContext,
  MarkdownDiffHandle,
  MarkdownDiffViewMode,
} from "./components/markdown-diff.js";
export { default as MediaViewer } from "./components/MediaViewer.svelte";
export { default as Menu } from "./components/Menu.svelte";
export { default as MenuContent } from "./components/MenuContent.svelte";
export { default as MenuItem } from "./components/MenuItem.svelte";
export { default as MenuRadioGroup } from "./components/MenuRadioGroup.svelte";
export { default as MenuRadioItem } from "./components/MenuRadioItem.svelte";
export { default as MenuSeparator } from "./components/MenuSeparator.svelte";
export { default as MenuTrigger } from "./components/MenuTrigger.svelte";
export type { MenuAlign, MenuAnchorPoint } from "./components/menu.js";
export { default as MentionTextarea } from "./components/MentionTextarea.svelte";
export type { MentionOption, MentionTrigger } from "./components/mention.js";
export { default as MetricCard } from "./components/MetricCard.svelte";
export { default as Modal } from "./components/Modal.svelte";
export type { ModalTone } from "./components/modal.js";
export { default as ShortcutSheet } from "./components/ShortcutSheet.svelte";
export type { ShortcutGroup, ShortcutItem } from "./components/shortcut-sheet.js";
export { default as NumberInput } from "./components/NumberInput.svelte";
export { default as PageHeader } from "./components/PageHeader.svelte";
export { default as Popover } from "./components/Popover.svelte";
export type { PopoverAlign, PopoverPlacement, PopoverTriggerProps } from "./components/popover.js";
export { default as ProviderBrandMark } from "./components/ProviderBrandMark.svelte";
export { default as ProviderButton } from "./components/ProviderButton.svelte";
export type { ProviderBrand } from "./components/provider-brand.js";
export { default as DatePicker } from "./components/DatePicker.svelte";
export { default as DateRangePicker } from "./components/DateRangePicker.svelte";
export {
  activityStep,
  allFromDate,
  daysAgo,
  DEFAULT_RANGE_PRESETS,
  localDateStr,
  monthGridDates,
  monthLabels,
  periodBounds,
  presetRange,
  resolveRange,
  stepAnchor,
  todayStr,
  weekdayLabels,
  type CalendarNavLabels,
  type CalendarSelection,
  type CalendarUnit,
  type WeekStart,
  type CustomSelection,
  type DateRange,
  type RangeMode,
  type RangePreset,
  type RangeSelection,
  type RelativeSelection,
} from "./components/date-range.js";
export { default as DayLane } from "./components/DayLane.svelte";
export {
  buildDayLaneSegments,
  DAY_LANE_DEFAULTS,
  hourTicks,
  layoutDayLane,
  layoutDayLanes,
  minuteToY,
  placeColumns,
  placeDayLaneItems,
  placeTicks,
  type DayLaneEntry,
  type DayLaneItem,
  type DayLaneItemContext,
  type DayLaneLane,
  type DayLaneLanesLayout,
  type DayLaneLayout,
  type DayLaneLayoutOptions,
  type DayLaneOverflow,
  type DayLanePlacedItem,
  type DayLanePlacedTick,
  type DayLaneSegment,
  type DayLaneTick,
} from "./components/day-lane.js";
export { default as RadioGroup } from "./components/RadioGroup.svelte";
export type { RadioGroupOption, RadioGroupOptionIcon } from "./components/radio-group.js";
export { default as RefreshControl } from "./components/RefreshControl.svelte";
export { default as ResourceState } from "./components/ResourceState.svelte";
export {
  resolveResourcePresentation,
  type ResourcePresentation,
  type ResourcePresentationInput,
  type ResourceProblem,
} from "./components/resource-state.js";
export { default as ScrollBox } from "./components/ScrollBox.svelte";
export { default as SearchByMeaningRow } from "./components/SearchByMeaningRow.svelte";
export { default as SearchByMeaningHint } from "./components/SearchByMeaningHint.svelte";
export { formatSize } from "./components/search-by-meaning.js";
export type {
  SearchByMeaningState,
  SearchByMeaningLabels,
} from "./components/search-by-meaning.js";

export { default as SearchInput } from "./components/SearchInput.svelte";
export { default as SectionHeading } from "./components/SectionHeading.svelte";
export { default as SegmentedControl } from "./components/SegmentedControl.svelte";
export type {
  SegmentedControlOption,
  SegmentedControlTone,
} from "./components/segmented-control.js";
export { default as SelectDropdown } from "./components/SelectDropdown.svelte";
export type {
  SelectDropdownIndicator,
  SelectDropdownIndicatorTone,
  SelectDropdownOption,
} from "./components/select-dropdown.js";
export { default as SettingsLayout } from "./components/SettingsLayout.svelte";
export type { SettingsCategory } from "./components/settings-layout.js";
export { default as SettingsRow } from "./components/SettingsRow.svelte";
export { default as SettingsSection } from "./components/SettingsSection.svelte";
export { default as SidebarToggle } from "./components/SidebarToggle.svelte";
export type { SidebarToggleState } from "./components/sidebar-toggle.js";
export { default as Spinner } from "./components/Spinner.svelte";
export { default as SplitResizeHandle } from "./components/SplitResizeHandle.svelte";
export type { SplitResizeEvent, SplitResizeOrientation } from "./components/split-resize.js";
export { default as StatusBar } from "./components/StatusBar.svelte";
export { default as StatusDot } from "./components/StatusDot.svelte";
export type { StatusDotStatus } from "./components/status-dot.js";
export { default as StructuredList } from "./components/StructuredList.svelte";
export type { StructuredListLevel } from "./components/structured-list.js";
export { default as StructuredListRow } from "./components/StructuredListRow.svelte";
export { default as Table } from "./components/Table.svelte";
export { default as Tabs } from "./components/Tabs.svelte";
export type {
  TabAttributes,
  TabItem,
  TabListAttributes,
  TabsActivation,
  TabsVariant,
} from "./components/tabs.js";
export { default as TableHeaderCell } from "./components/TableHeaderCell.svelte";
export type { ColumnResize } from "./components/table-columns.js";
export { TableSort } from "./components/table-sort.svelte.js";
export {
  compareSortValues,
  nextSort,
  sortRows,
  type SortColumn,
  type SortColumns,
  type SortDirection,
  type SortState,
  type SortValue,
  type TableSortControl,
} from "./components/table-sort.js";
export { default as TextInput } from "./components/TextInput.svelte";
export type { TextInputSize } from "./components/text-input.js";
export { default as FolderBrowser } from "./components/FolderBrowser.svelte";
export type { FolderBrowserEntry } from "./components/folder-browser.js";
export { default as ThemePicker } from "./components/ThemePicker.svelte";
export type { ThemePickerDefault } from "./components/theme-picker.js";
export { default as ThemeToggle } from "./components/ThemeToggle.svelte";
export { default as Timeline } from "./components/Timeline.svelte";
export { default as TimelineItem } from "./components/TimelineItem.svelte";
export type { TimelineTone } from "./components/timeline-item.js";
export { default as Toggle } from "./components/Toggle.svelte";
export { default as Tooltip } from "./components/Tooltip.svelte";
export { default as TopBar } from "./components/TopBar.svelte";
export type {
  TopBarTab,
  TopBarTabIndicator,
  TopBarTabIndicatorTone,
} from "./components/top-bar.js";
export { default as Typeahead } from "./components/Typeahead.svelte";
export type {
  TypeaheadInputAttributes,
  TypeaheadOption,
  TypeaheadTriggerProps,
} from "./components/typeahead.js";
export { default as VideoPlayer } from "./components/VideoPlayer.svelte";
export { default as VirtualList } from "./components/VirtualList.svelte";
export { default as VirtualTable } from "./components/VirtualTable.svelte";
export {
  offsetOfIndex,
  virtualSlice,
  visibleWindow,
  type VerticalBounds,
  type VirtualSlice,
  type VirtualSliceInput,
} from "./components/virtual.js";

// Breakpoints
export { BREAKPOINTS, MEDIA, type BreakpointName } from "./breakpoints.js";

// Stores
export {
  dismissFlash,
  getFlash,
  getFlashes,
  getFlashMessage,
  runFlashAction,
  showFlash,
  type FlashAction,
  type FlashOptions,
  type FlashState,
  type FlashTone,
} from "./stores/flash.svelte.js";
export {
  cleanupTheme,
  getHighContrast,
  getHostThemeName,
  getThemeMode,
  getThemeName,
  initTheme,
  isDark,
  KIT_DEFAULT_THEME,
  KIT_THEMES,
  KIT_WORKSPACE_THEMES,
  setHighContrast,
  setThemeMode,
  setThemeName,
  type KitHostTheme,
  type KitThemeInfo,
  type KitThemeSwatch,
  type KitThemeTokens,
  type KitThemeSwatches,
  type ThemeMode,
  type ThemeOptions,
} from "./stores/theme.svelte.js";

// Utilities
export {
  startBrowserTelemetry,
  type AppOpenedEvent,
  type BrowserTelemetryEvent,
  type BrowserTelemetryOptions,
  type BrowserTelemetryQuietReason,
  type BrowserTelemetryReporter,
  type ScreenViewedEvent,
  type TelemetryReceipt,
  type VisitEvent,
  type VisitOptions,
} from "./utils/browser-telemetry.js";
export { copyToClipboard } from "./utils/clipboard.js";
export {
  contrastRatio,
  mixHexColors,
  parseHexColor,
  readableInk,
  relativeLuminance,
  WCAG_AA_NON_TEXT,
  WCAG_AA_TEXT,
} from "./utils/color-contrast.js";
export { DEFAULT_HASH_PALETTE, hashColor } from "./utils/color-hash.js";
export {
  createPalette,
  PALETTES,
  seriesDashArray,
  seriesPattern,
  seriesSwatchBackground,
  type Palette,
  type PaletteName,
  type PaletteOptions,
  type PaletteOrder,
  type SeriesDash,
  type SeriesFill,
  type SeriesMarker,
  type SeriesPattern,
  type SeriesStyle,
} from "./utils/palette.js";
export { debounce, type DebouncedFn } from "./utils/debounce.js";
export {
  parseUnifiedDiffHunks,
  type DiffFileInput,
  type DiffFileStatus,
  type DiffHunk,
  type DiffLine,
  type DiffViewMode,
  type NormalizedDiffFile,
} from "./utils/diff.js";
export { trapFocus } from "./utils/focus-trap.js";
export { foldText } from "./utils/text-match.js";
export { findMatches, highlightSegments } from "./utils/highlight.js";
export { isComposingKey } from "./utils/ime.js";
export { autoReposition, dismissable, type DismissableOptions } from "./utils/popover.js";
export {
  computeThumbMetrics,
  computeTrackBounds,
  denormalizeScrollLeft,
  normalizeScrollLeft,
  overlayScrollbars,
  scrollPosForThumbDelta,
  scrollPosForTrackClick,
  wheelDeltaToPixels,
  type OverlayScrollbarAxis,
  type OverlayScrollbarInset,
  type OverlayScrollbarsOptions,
  type OverlayScrollbarVisibility,
  type ThumbMetrics,
  type TrackBounds,
} from "./utils/overlay-scrollbars.js";
export { scrollFade } from "./utils/scroll-fade.js";
export { backdropCloses, escapeLayer } from "./utils/overlay.js";
export {
  formatCost,
  formatCount,
  formatDuration,
  formatInitials,
  formatNumber,
  formatTokenCount,
} from "./utils/format.js";
export {
  createRefreshScheduler,
  DEFAULT_REFRESH_INTERVAL_MS,
  formatRefreshAge,
  type RefreshReason,
  type RefreshScheduler,
} from "./utils/refresh.js";
export {
  appShortcuts,
  createShortcutManager,
  formatShortcutKeys,
  initShortcuts,
  isMacPlatform,
  parseShortcut,
  ROOT_SCOPE,
  shortcutMatches,
  type ParsedShortcut,
  type RegisteredShortcut,
  type ShortcutManager,
  type ShortcutOptions,
} from "./utils/shortcuts.js";
export {
  applyShikiStyles,
  codeFenceLanguage,
  createMarkdownRenderer,
  escapeHtml,
  extractMarkdownDefinitionLines,
  highlightCode,
  renderMarkdown,
  renderMarkdownBlocks,
  renderMarkdownSync,
  applyMarkdownAlerts,
  keepLiteralTags,
  lexMarkdown,
  markdownAlertRenderer,
  markdownCheckboxHtml,
  markdownTaskIndexAttribute,
  DEFAULT_MARKDOWN_ALERT_LABELS,
  type MarkdownAlertKind,
  type MarkdownPerRender,
  type MarkdownRenderer,
  type MarkdownRendererOptions,
  type RenderedMarkdownBlock,
  type RendererObject,
  type TokenizerAndRendererExtension,
  type Tokens,
} from "./utils/markdown.js";
export {
  finalizeMarkdownDiffHtml,
  renderMarkdownDiff,
  renderMarkdownSplitDiff,
  type MarkdownDiffOptions,
  type MarkdownDiffSide,
  type MarkdownSplitDiffResult,
} from "./utils/markdown-diff.js";
export {
  buildMarkdownRichPreview,
  resolveMarkdownAnchorSplitLines,
  type MarkdownAnchorTarget,
  type MarkdownBlockRenderer,
  type MarkdownRichPreview,
  type MarkdownRichPreviewBlock,
  type MarkdownRichPreviewOptions,
  type MarkdownRichPreviewSource,
} from "./utils/markdown-rich-preview.js";
export {
  initMarkdownImageViewer,
  type MarkdownImageViewerController,
  type MarkdownImageViewerOptions,
} from "./utils/markdown-images.js";
export {
  closeMediaViewerGallery,
  collectMediaViewerGallery,
  openMediaViewerGallery,
  registerMediaViewerItem,
  unregisterMediaViewerItem,
  type MediaViewerImageDiffItem,
  type MediaViewerItem,
  type MediaViewerLabels,
  type MediaViewerVideoItem,
  type MediaViewerVideoState,
  type OpenMediaViewerOptions,
} from "./utils/media-gallery.js";
export {
  actualPixelSize,
  attachPanZoom,
  type PanZoom,
  type PanZoomLimits,
  type PanZoomOptions,
  type PanZoomView,
} from "./utils/pan-zoom.js";
export { formatRelativeTime, formatTimestamp, truncate } from "./utils/time.js";
export { floatingPopoverStyle, type FloatingPopoverInput } from "./utils/floating-position.js";

export { default as ListEnd } from "./components/ListEnd.svelte";
export { showListTop } from "./components/virtual.js";
export { MoreRows, appendBatch, isEndRow, withEndRow } from "./utils/more-rows.svelte.js";
export type { ListProblem, ListEndState, EndRow } from "./utils/more-rows.svelte.js";
export {
  keepListPosition,
  savedListPosition,
  writeListPosition,
  placeList,
} from "./utils/list-position.js";
export type { ListPosition } from "./utils/list-position.js";

export { Drafts, draftKey } from "./utils/drafts.svelte";
export type { DraftCodec } from "./utils/drafts.svelte";
export { Setting, jsonCodec } from "./utils/settings.svelte";
export type { SettingCodec } from "./utils/settings.svelte";

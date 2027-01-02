<script lang="ts">
  import CalendarIcon from "@lucide/svelte/icons/calendar";
  import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";
  import { tick } from "svelte";
  import { unzoomedRect, unzoomedViewport } from "../utils/css-zoom.js";
  import { endKeyPress } from "../utils/held-key.js";
  import { autoReposition, dismissable } from "../utils/popover.js";
  import { floatingPopoverStyle } from "../utils/floating-position.js";
  import Calendar from "./Calendar.svelte";
  import DateTextField from "./DateTextField.svelte";
  import { parseDatePhrase } from "./date-phrase.js";
  import SegmentedControl from "./SegmentedControl.svelte";
  import type { SegmentedControlOption } from "./segmented-control.js";
  import {
    DEFAULT_RANGE_PRESETS,
    formatDayLabel,
    formatMonthLabel,
    formatShortDate,
    formatWeekOfLabel,
    periodBounds,
    resolveRange,
    todayStr,
    type CalendarNavLabels,
    type WeekStart,
    type CalendarUnit,
    type DateRange,
    type RangeMode,
    type RangePreset,
    type RangeSelection,
  } from "./date-range.js";

  interface Props extends CalendarNavLabels {
    /** First weekday for calendar layout and week selection. */
    weekStart?: WeekStart | undefined;
    selection: RangeSelection;
    onSelect: (selection: RangeSelection) => void;
    /** Dim the trigger while the consumer reloads data. */
    busy?: boolean;
    /** Earliest known data date (YYYY-MM-DD); anchors the "All" preset. */
    earliestDate?: string | null;
    /** Popover edge alignment. Defaults to left. */
    align?: "left" | "right";
    /** Disable picking dates after this date and clip highlights to it (YYYY-MM-DD). */
    maxDate?: string | null;
    /** Stretch the trigger to fill its container (for vertical sidebars). */
    block?: boolean;
    /** Relative presets shown as pills; override to relabel or reduce. */
    presets?: RangePreset[];
    relativeTabLabel?: string;
    calendarTabLabel?: string;
    customTabLabel?: string;
    dayLabel?: string;
    weekLabel?: string;
    monthLabel?: string;
    /** Week trigger label. A "{date}" placeholder is substituted with the
     * week-start date ("{date}所在周"); without one the label is a prefix
     * ("Week of" → "Week of Jun 29"). */
    weekOfLabel?: string;
    /** Trigger label template for non-preset relative windows. */
    lastDaysLabel?: string;
    /** Trigger label for an incomplete custom range. */
    customRangeLabel?: string;
    fromLabel?: string;
    toLabel?: string;
    dialogLabel?: string;
    relativeGroupLabel?: string;
    calendarGroupLabel?: string;
    /** BCP 47 tag for calendar-mode trigger labels and the embedded calendar.
     * Complete custom ranges deliberately stay as canonical YYYY-MM-DD so
     * cross-year bounds are unambiguous in every locale. Omitted = browser
     * locale. (`| undefined` keeps forwarding consumers with
     * exactOptionalPropertyTypes happy.) */
    locale?: string | undefined;
    /** Add a field above the tabs for typing dates ("last 30 days",
     * "Sep 10 to Oct 20", "since March"); Enter applies them. A typed
     * window that matches a preset applies that preset, anything else a
     * custom range. Off by default. */
    textEntry?: boolean;
    textEntryPlaceholder?: string;
    /** Accessible name of the text field. */
    textEntryLabel?: string;
    /** Shown when Enter is pressed on text that isn't a date or range. */
    noMatchLabel?: string;
    /** Shown after the typed range while Enter would apply it. */
    applyLabel?: string;
  }

  let {
    selection,
    onSelect,
    busy = false,
    earliestDate = null,
    align = "left",
    maxDate = null,
    block = false,
    presets = DEFAULT_RANGE_PRESETS,
    relativeTabLabel = "Relative",
    calendarTabLabel = "Calendar",
    customTabLabel = "Custom",
    dayLabel = "Day",
    weekLabel = "Week",
    monthLabel = "Month",
    weekOfLabel = "Week of",
    lastDaysLabel = "Last {days} days",
    customRangeLabel = "Custom range",
    fromLabel = "From",
    toLabel = "To",
    dialogLabel = "Select date range",
    relativeGroupLabel = "Relative window",
    calendarGroupLabel = "Calendar period",
    locale = undefined,
    weekStart = "monday",
    textEntry = false,
    textEntryPlaceholder = "Type dates",
    textEntryLabel = "Type dates",
    noMatchLabel = "No dates match that",
    applyLabel = "Press Enter to apply",
    // Calendar's nav/drill-down labels, forwarded verbatim so Calendar's
    // own English defaults stay the single source.
    ...calendarLabels
  }: Props = $props();

  let open = $state(false);
  let containerEl: HTMLDivElement | undefined = $state();
  let triggerEl: HTMLButtonElement | undefined = $state();

  // Working state for the panel, seeded from `selection` by seed() each time
  // it opens so switching tabs never loses the current range. Edits emit
  // immediately, so these stay consistent with the committed selection while
  // open. `tab` starts on a constant; seed() sets the real tab before the
  // panel ever renders.
  let tab = $state<RangeMode>("relative");
  let calUnit = $state<CalendarUnit>("week");
  let calAnchor = $state<string>(todayStr());
  let calMonth = $state<string>(todayStr());
  let customFrom = $state<string>("");
  let customTo = $state<string>("");
  // Two-click range pick on the Custom tab: true after the first click,
  // meaning the next pick completes the range.
  let customPending = $state(false);
  let customMonth = $state<string>(todayStr());
  // Value snapshot of the committed selection the pending draft was started
  // against — by value, not object identity, so a parent mutating in place
  // or recreating an equivalent object compares correctly. Only read inside
  // seed()/pick handlers, so a plain (non-reactive) variable.
  let pendingFor: string | null = null;

  // Typed entry. A valid phrase previews on the tab that would apply it: a
  // matching preset's pill, or the range on the Custom tab. Nothing is
  // applied until Enter; clearing the text returns to the tab it left.
  let textField = $state<ReturnType<typeof DateTextField>>();
  let phrase = $state("");
  let noMatch = $state(false);
  let tabBeforeTyping: RangeMode | null = null;

  const typed = $derived.by((): (DateRange & { preset?: RangePreset }) | null => {
    const result = parseDatePhrase(phrase, { locale, weekStart, maxDate });
    if (result.kind === "none") return null;
    if (result.kind === "date") return { from: result.date, to: result.date };
    const preset = presets.find((p) => p.days === result.rollingDays);
    return { from: result.from, to: result.to, ...(preset ? { preset } : {}) };
  });

  const summary = $derived.by(() => {
    if (noMatch) return noMatchLabel;
    if (!typed) return "";
    const { from, to, preset } = typed;
    const dates =
      from === to
        ? formatDayLabel(from, locale)
        : `${formatDayLabel(from, locale)} – ${formatDayLabel(to, locale)}`;
    return [preset?.longLabel, dates, applyLabel].filter(Boolean).join(" · ");
  });

  function clearPhrase(): void {
    phrase = "";
    noMatch = false;
    tabBeforeTyping = null;
  }

  function handlePhraseInput(): void {
    noMatch = false;
    if (typed) {
      tabBeforeTyping ??= tab;
      const wasCustom = tab === "custom";
      tab = typed.preset ? "relative" : "custom";
      customMonth = typed.from;
      // An already-open Custom calendar may be on its month or year grid.
      if (wasCustom && tab === "custom") calendar?.showMonth(typed.from);
    } else if (phrase.trim() === "" && tabBeforeTyping !== null) {
      tab = tabBeforeTyping;
      tabBeforeTyping = null;
      customMonth = clampDate(customTo || customFrom || todayStr(), maxDate);
    }
  }

  function submitPhrase(): void {
    endKeyPress();
    const range = typed;
    if (!range) {
      noMatch = phrase.trim() !== "";
      return;
    }
    clearPhrase();
    if (range.preset) {
      tab = "relative";
      applyRelative(range.preset.days);
      return;
    }
    tab = "custom";
    customPending = false;
    pendingFor = null;
    customFrom = range.from;
    customTo = range.to;
    onSelect({ mode: "custom", from: range.from, to: range.to });
  }

  function selectionKey(sel: RangeSelection): string {
    if (sel.mode === "relative") return `relative:${sel.days}`;
    if (sel.mode === "calendar") return `calendar:${sel.unit}:${sel.anchor}`;
    return `custom:${sel.from}:${sel.to}`;
  }

  const tabs = $derived<SegmentedControlOption[]>([
    { value: "relative", label: relativeTabLabel },
    { value: "calendar", label: calendarTabLabel },
    { value: "custom", label: customTabLabel },
  ]);

  const calendarUnits = $derived<{ unit: CalendarUnit; label: string }[]>([
    { unit: "day", label: dayLabel },
    { unit: "week", label: weekLabel },
    { unit: "month", label: monthLabel },
  ]);

  function calendarLabelFor(unit: CalendarUnit, anchor: string): string {
    if (unit === "day") return formatDayLabel(anchor, locale);
    if (unit === "month") return formatMonthLabel(anchor, locale);
    return formatWeekOfLabel(
      weekOfLabel,
      formatShortDate(periodBounds("week", anchor, weekStart).from, locale),
    );
  }

  /** Short label for the trigger button reflecting the current selection. */
  const label = $derived.by(() => {
    if (selection.mode === "relative") {
      const preset = presets.find((p) => p.days === selection.days);
      if (preset) return preset.longLabel;
      return lastDaysLabel.replace("{days}", String(selection.days));
    }
    if (selection.mode === "calendar") {
      return calendarLabelFor(selection.unit, selection.anchor);
    }
    if (!selection.from || !selection.to) return customRangeLabel;
    if (selection.from === selection.to) return selection.from;
    return `${selection.from} - ${selection.to}`;
  });

  function clampDate(date: string, max: string | null): string {
    return max != null && date > max ? max : date;
  }

  function clampRange(range: DateRange, max: string | null): DateRange {
    if (max == null || range.to <= max) return range;
    if (range.from > max) return { from: max, to: max };
    return { from: range.from, to: max };
  }

  // The period the calendar highlights: the day/week/month around the
  // current anchor, clipped at maxDate so periods containing maxDate do
  // not highlight disabled future dates.
  const calSelected = $derived.by((): DateRange | null => {
    const bounds = periodBounds(calUnit, calAnchor, weekStart);
    if (maxDate == null || bounds.to <= maxDate) return bounds;
    if (bounds.from > maxDate) return null;
    return { from: bounds.from, to: maxDate };
  });

  // While an end pick is pending only the start day highlights. A typed
  // range previews in place of the draft.
  const calCustomSelected = $derived<DateRange | null>(
    typed ?? (customFrom ? { from: customFrom, to: customTo || customFrom } : null),
  );

  function seed(): void {
    // A mid-pick draft survives dismiss/reopen — an Escape between the two
    // clicks shouldn't discard the chosen start — but only while the
    // committed selection is the one the draft was started against; a
    // selection swapped in from outside makes the draft stale.
    if (customPending && selectionKey(selection) === pendingFor) {
      tab = "custom";
      return;
    }
    tab = selection.mode;
    reseedFromSelection();
  }

  // Everything seed() resets except the active tab: calendar unit/anchor/
  // month plus the custom draft fields. Also the drift path, where the tab
  // is deliberately left alone — an open panel shouldn't switch tabs under
  // the user just because the parent swapped the selection.
  function reseedFromSelection(): void {
    const defaultDate = clampDate(todayStr(), maxDate);
    if (selection.mode === "calendar") {
      calUnit = selection.unit;
      calAnchor = selection.anchor;
    } else {
      calUnit = "week";
      calAnchor = clampDate(
        selection.mode === "custom" && selection.to ? selection.to : defaultDate,
        maxDate,
      );
    }
    const resolved = clampRange(resolveRange(selection, earliestDate, weekStart), maxDate);
    customFrom = selection.mode === "custom" ? selection.from : resolved.from;
    customTo = selection.mode === "custom" ? selection.to : resolved.to;
    // A controlled selection with only `from` is a range mid-pick: stay
    // armed so the next click completes it instead of restarting. Re-key
    // the draft to THIS selection either way — a full reseed that leaves
    // an older key behind would let a later reopen under the old selection
    // adopt this draft as its own.
    customPending = customFrom !== "" && customTo === "";
    pendingFor = customPending ? selectionKey(selection) : null;
    calMonth = clampDate(calAnchor, maxDate);
    customMonth = clampDate(customTo || customFrom || defaultDate, maxDate);
  }

  let panelEl = $state<HTMLDivElement>();
  let panelStyle = $state("");
  let compactPanel = $state(false);
  // The Calendar or Custom tab's calendar; the Relative tab has none.
  let calendar = $state<ReturnType<typeof Calendar>>();

  // Fixed positioning (shared popover contract) so the panel escapes
  // overflow-hidden ancestors; align maps left/right onto the trigger's
  // start/end edge and block mode pins the panel to the trigger width.
  function positionPanel(): void {
    if (!containerEl || !panelEl) return;
    const trigger = unzoomedRect(containerEl, panelEl);
    const viewport = unzoomedViewport(panelEl);
    const desiredWidth = block ? Math.max(240, trigger.width) : 360;
    const width = Math.min(desiredWidth, Math.max(0, viewport.width - 16));
    compactPanel = width < 360;
    panelStyle = `${floatingPopoverStyle({
      trigger,
      viewportWidth: viewport.width,
      viewportHeight: viewport.height,
      popoverWidth: width,
      popoverHeight: panelEl.offsetHeight,
      align: align === "right" ? "end" : "start",
      triggerGap: 6,
    })}; width: ${Math.round(width)}px`;
  }

  async function toggleOpen(): Promise<void> {
    endKeyPress();
    open = !open;
    clearPhrase();
    if (open) {
      seed();
      await tick();
      positionPanel();
      // Opening puts focus on the text field when there is one (except on
      // touch devices), otherwise on the day grid of a tab with a calendar.
      // The Relative tab has no grid, so focus stays on the trigger.
      if (!textField?.focus({ preventScroll: true })) calendar?.focus({ preventScroll: true });
    }
  }

  function isRelativeActive(days: number): boolean {
    return selection.mode === "relative" && selection.days === days;
  }

  // Keep the Custom tab's range in step with the latest committed selection
  // so switching tabs after picking a preset edits that range, not a stale
  // seed.
  function syncCustomFields(sel: RangeSelection): void {
    const resolved = clampRange(resolveRange(sel, earliestDate, weekStart), maxDate);
    customFrom = resolved.from;
    customTo = resolved.to;
    customPending = false;
    pendingFor = null;
    customMonth = clampDate(resolved.to, maxDate);
  }

  function applyRelative(days: number): void {
    clearPhrase();
    const sel: RangeSelection = { mode: "relative", days };
    calAnchor = clampDate(resolveRange(sel, earliestDate, weekStart).to, maxDate);
    syncCustomFields(sel);
    onSelect(sel);
  }

  function applyCalendar(unit: CalendarUnit, anchor: string): void {
    clearPhrase();
    const clampedAnchor = clampDate(anchor, maxDate);
    calUnit = unit;
    calAnchor = clampedAnchor;
    calMonth = clampedAnchor;
    const sel: RangeSelection = { mode: "calendar", unit, anchor: clampedAnchor };
    syncCustomFields(sel);
    onSelect(sel);
  }

  // The classic two-click range: the first pick starts a range, the second
  // completes it (an earlier second click swaps the ends so consumers always
  // get ordered bounds), and only a complete range commits.
  function pickCustomDay(date: string): void {
    // A click takes over from a typed preview and starts a fresh range.
    if (typed) customPending = false;
    clearPhrase();
    const currentSelectionKey = selectionKey(selection);
    if (!customPending || currentSelectionKey !== pendingFor) {
      customFrom = date;
      customTo = "";
      customPending = true;
      pendingFor = currentSelectionKey;
      return;
    }
    customPending = false;
    pendingFor = null;
    if (date < customFrom) {
      customTo = customFrom;
      customFrom = date;
    } else {
      customTo = date;
    }
    onSelect({ mode: "custom", from: customFrom, to: customTo });
  }

  // Invalidate while closed too: a selection A -> B -> A round trip before
  // reopening still means the draft that started under the first A is stale.
  // Reseed the calendar state along with the custom fields — an open panel
  // whose calendar tab still shows the pre-drift unit/anchor would commit
  // the wrong period on the next pill click.
  $effect(() => {
    if (!customPending || selectionKey(selection) === pendingFor) return;
    reseedFromSelection();
  });

  $effect(() => {
    if (!open) return;
    const cleanups = [
      dismissable({
        owners: () => [containerEl],
        dismiss: () => (open = false),
        escapeFocus: () => triggerEl,
      }),
      // Tab switches / calendar paging change the panel's height — track it
      // so a picker opened near the viewport bottom doesn't keep a stale top.
      autoReposition(() => [panelEl, triggerEl, containerEl], positionPanel),
    ];
    return () => cleanups.forEach((cleanup) => cleanup());
  });
</script>

{#snippet pillGroup(
  groupLabel: string,
  items: { key: string | number; label: string; active: boolean; pick: () => void }[],
)}
  <div class="kit-date-range-picker__pills" role="group" aria-label={groupLabel}>
    {#each items as item (item.key)}
      <button
        class="kit-date-range-picker__pill kit-control-states"
        class:active={item.active}
        type="button"
        onclick={() => {
          endKeyPress();
          item.pick();
        }}
      >
        {item.label}
      </button>
    {/each}
  </div>
{/snippet}

<div
  class="kit-date-range-picker"
  class:kit-date-range-picker--busy={busy}
  class:kit-date-range-picker--block={block}
  bind:this={containerEl}
  aria-busy={busy}
>
  <button
    class="kit-date-range-picker__trigger kit-control-states"
    class:open
    type="button"
    title={label}
    bind:this={triggerEl}
    onclick={toggleOpen}
    aria-haspopup="dialog"
    aria-expanded={open}
  >
    <span class="kit-date-range-picker__trigger-icon" aria-hidden="true">
      <CalendarIcon size="13" strokeWidth="2" />
    </span>
    <span class="kit-date-range-picker__trigger-label">{label}</span>
    <span class="kit-date-range-picker__trigger-chevron" class:open aria-hidden="true">
      <ChevronDownIcon size="11" strokeWidth="2.2" />
    </span>
  </button>

  {#if open}
    <div
      class="kit-date-range-picker__panel kit-popover-card"
      style={panelStyle}
      bind:this={panelEl}
      role="dialog"
      aria-label={dialogLabel}
    >
      {#if textEntry}
        <DateTextField
          bind:this={textField}
          bind:value={phrase}
          placeholder={textEntryPlaceholder}
          ariaLabel={textEntryLabel}
          {summary}
          invalid={noMatch}
          oninput={handlePhraseInput}
          onsubmit={submitPhrase}
        />
      {/if}
      <div class="kit-date-range-picker__tabs">
        <SegmentedControl
          block
          options={tabs}
          value={tab}
          onchange={(v) => {
            // Choosing a tab takes over from typed text, so Enter can't
            // apply a preview the user moved away from.
            clearPhrase();
            tab = v as RangeMode;
          }}
        />
      </div>

      {#if tab === "relative"}
        {@render pillGroup(
          relativeGroupLabel,
          presets.map((preset) => ({
            key: preset.days,
            label: preset.label,
            active: typed?.preset
              ? typed.preset.days === preset.days
              : isRelativeActive(preset.days),
            pick: () => applyRelative(preset.days),
          })),
        )}
      {:else if tab === "calendar"}
        {@render pillGroup(
          calendarGroupLabel,
          calendarUnits.map((u) => ({
            key: u.unit,
            label: u.label,
            active: calUnit === u.unit,
            pick: () => applyCalendar(u.unit, calAnchor),
          })),
        )}
        <div class="kit-date-range-picker__calendar">
          <Calendar
            bind:this={calendar}
            bind:month={calMonth}
            selected={calSelected}
            {maxDate}
            {...calendarLabels}
            {locale}
            {weekStart}
            onpick={(date) => applyCalendar(calUnit, date)}
          />
        </div>
      {:else}
        <!-- Readout, not inputs: the range is picked on the calendar below
             (two clicks) or typed with textEntry; the highlighted endpoint is
             the one the next click sets. A typed preview is announced by the
             text field's summary instead. -->
        <div
          class="kit-date-range-picker__endpoints"
          class:compact={compactPanel}
          aria-live={typed ? "off" : "polite"}
        >
          <span class="kit-date-range-picker__endpoint" class:active={!customPending}>
            <span class="kit-date-range-picker__endpoint-label">{fromLabel}</span>
            <span class="kit-date-range-picker__endpoint-value">
              {typed?.from ?? (customFrom || "…")}
            </span>
          </span>
          <span class="kit-date-range-picker__endpoint" class:active={customPending}>
            <span class="kit-date-range-picker__endpoint-label">{toLabel}</span>
            <span class="kit-date-range-picker__endpoint-value">
              {typed?.to ?? (customTo || "…")}
            </span>
          </span>
        </div>
        <div class="kit-date-range-picker__calendar">
          <Calendar
            bind:this={calendar}
            bind:month={customMonth}
            selected={calCustomSelected}
            {maxDate}
            {...calendarLabels}
            {locale}
            {weekStart}
            onpick={pickCustomDay}
          />
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .kit-date-range-picker {
    position: relative;
    display: inline-flex;
  }

  .kit-date-range-picker--block {
    display: flex;
    width: 100%;
  }

  .kit-date-range-picker--block .kit-date-range-picker__trigger {
    width: 100%;
    min-width: 0;
    justify-content: space-between;
  }

  .kit-date-range-picker__trigger {
    box-sizing: border-box;
    height: var(--kit-control-height, var(--control-height));
    /* Hold a stable width so the label changing (e.g. "Jun 19" vs
       "Mar 26 - Apr 25") never resizes the button and shifts neighbors. */
    width: 168px;
    min-width: 168px;
    padding: 0 var(--space-4);
    display: inline-flex;
    align-items: center;
    gap: var(--space-3);
    border: var(--border-width) solid var(--edge-field, var(--border-control));
    border-radius: var(--radius-md);
    background: var(--bg-surface);
    color: var(--text-primary);
    font-family: inherit;
    font-size: var(--font-size-sm);
    cursor: pointer;
    white-space: nowrap;
    transition:
      border-color var(--transition-fast) var(--transition-ease, ease),
      background var(--transition-fast) var(--transition-ease, ease);
  }

  .kit-date-range-picker__trigger:hover {
    background: var(--bg-surface-hover);
  }

  .kit-date-range-picker__trigger.open {
    border-color: var(--accent-blue);
  }

  .kit-date-range-picker--busy .kit-date-range-picker__trigger {
    opacity: 0.7;
  }

  .kit-date-range-picker__trigger-icon {
    display: inline-flex;
    color: var(--text-muted);
    flex-shrink: 0;
  }

  .kit-date-range-picker__trigger-label {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-align: left;
    text-overflow: ellipsis;
    font-variant-numeric: tabular-nums;
  }

  .kit-date-range-picker__trigger-chevron {
    display: inline-flex;
    color: var(--text-muted);
    flex-shrink: 0;
    transition: transform var(--transition-fast) var(--transition-ease, ease);
  }

  .kit-date-range-picker__trigger-chevron.open {
    transform: rotate(180deg);
  }

  .kit-date-range-picker__panel {
    position: fixed;
    box-sizing: border-box;
    z-index: var(--z-popover);
    padding: var(--space-4);
  }

  /* The mode switch is a stock SegmentedControl; only the panel spacing
   * lives here. */
  .kit-date-range-picker__tabs {
    margin-bottom: var(--space-4);
  }

  /* Two tiers of one choice. The mode tabs are the primary control; the
   * chosen mode's options hang under them as a lower tier. The tier starts
   * flush against the track's bottom edge with a straight, square top, and
   * is inset so the track overhangs it on both sides. Its top row is one
   * contact line across its full width, drawn over a quiet hairline ring so
   * the top corners stay square (a border join would leave a blended corner
   * pixel). Its fill, height, and type sit a step below the track; radii,
   * flat options, and the shared selected pill match SegmentedControl. */
  .kit-date-range-picker__tabs:has(+ .kit-date-range-picker__pills) {
    margin-bottom: 0;
  }

  .kit-date-range-picker__pills {
    --kit-date-range-picker-presets-radius: var(--kit-control-radius, var(--radius-sm));
    --kit-date-range-picker-presets-fill: color-mix(
      in srgb,
      var(--bg-inset) 68%,
      var(--bg-popover, var(--bg-surface))
    );
    --kit-date-range-picker-presets-edge: color-mix(
      in srgb,
      var(--border-default) 50%,
      var(--border-muted)
    );
    --kit-date-range-picker-presets-contact: color-mix(
      in srgb,
      var(--border-default) 75%,
      var(--border-muted)
    );
    display: flex;
    gap: 1px;
    margin: 0 calc(var(--space-6) + 4px);
    /* One pixel more above and below than the track, for the contact line
     * and so tier fill shows around the chosen preset. */
    padding: 3px;
    border-radius: 0 0 var(--kit-date-range-picker-presets-radius)
      var(--kit-date-range-picker-presets-radius);
    background: var(--kit-date-range-picker-presets-fill);
    /* The first shadow paints on top: the contact line covers the ring's
     * top row, corners included. */
    box-shadow:
      inset 0 1px 0 var(--kit-date-range-picker-presets-contact),
      inset 0 0 0 1px var(--kit-date-range-picker-presets-edge);
  }

  /* Dark: the tier sits a step above the near-black track with a quiet
   * outline, and a near-black contact line shows the track resting on it. */
  :global(:root.dark) .kit-date-range-picker__pills {
    --kit-date-range-picker-presets-fill: color-mix(
      in srgb,
      var(--bg-inset) 35%,
      var(--bg-popover, var(--bg-surface))
    );
    --kit-date-range-picker-presets-edge: color-mix(
      in srgb,
      var(--text-primary) 17%,
      var(--bg-surface)
    );
    --kit-date-range-picker-presets-contact: color-mix(in srgb, #000 55%, transparent);
  }

  .kit-date-range-picker__pill {
    flex: 1;
    /* A floor, not a fixed height: the label is rem, so the touch scale or
     * a larger browser font can outgrow 17px, and the option and its tier
     * grow with it. No block padding, so the label alone decides when. */
    min-height: 17px;
    padding-block: 0;
    border: 0;
    border-radius: max(0px, calc(var(--kit-date-range-picker-presets-radius) - 1px));
    background: transparent;
    /* The same ink as the unselected mode tabs. */
    color: var(--text-muted);
    font-family: inherit;
    /* A step below the mode labels, so the shared selected pill on a
     * preset still reads as the lesser choice. */
    font-size: calc(var(--kit-control-font-size, var(--font-size-xs)) - 1px);
    font-weight: 400;
    cursor: pointer;
    transition:
      background var(--transition-fast) var(--transition-ease, ease),
      color var(--transition-fast) var(--transition-ease, ease);
  }

  .kit-date-range-picker__pill:hover:not(.active) {
    color: var(--text-primary);
  }

  .kit-date-range-picker__pill.active {
    background: var(--selected-strong-bg);
    color: var(--text-primary);
    font-weight: var(--selected-strong-weight);
    box-shadow: var(--shadow-raised, var(--selected-strong-edge));
  }

  .kit-date-range-picker__calendar {
    display: flex;
    justify-content: center;
    margin-top: var(--space-4);
  }

  .kit-date-range-picker__endpoints {
    display: flex;
    gap: var(--space-2);
  }

  .kit-date-range-picker__endpoints.compact {
    flex-direction: column;
  }

  .kit-date-range-picker__endpoints.compact .kit-date-range-picker__endpoint {
    flex: none;
    width: 100%;
  }

  /* The accent border marks the endpoint the next calendar click sets. */
  .kit-date-range-picker__endpoint {
    flex: 1;
    box-sizing: border-box;
    height: 30px;
    padding: 0 var(--space-3);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    background: var(--bg-inset);
    border: var(--border-width) solid transparent;
    border-radius: var(--radius-md);
    transition: border-color var(--transition-fast) var(--transition-ease, ease);
  }

  .kit-date-range-picker__endpoint.active {
    border-color: var(--accent-blue);
  }

  .kit-date-range-picker__endpoint-label {
    font-size: var(--font-size-xs);
    font-weight: var(--font-weight-semibold, 600);
    color: var(--text-muted);
  }

  .kit-date-range-picker__endpoint-value {
    font-size: var(--font-size-sm);
    color: var(--text-secondary);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
</style>

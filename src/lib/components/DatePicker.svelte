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
  import { formatDayLabel, todayStr, type CalendarNavLabels } from "./date-range.js";

  interface Props extends CalendarNavLabels {
    /** The chosen date (YYYY-MM-DD), or null when none is chosen yet. */
    value: string | null;
    /** Called with the picked date; the popover closes after a pick. */
    onchange: (date: string) => void;
    /** Trigger text while no date is chosen. */
    placeholder?: string;
    /** Accessible name for the trigger; the chosen date is appended. */
    ariaLabel?: string;
    /** Dates after this are disabled (YYYY-MM-DD). */
    maxDate?: string | null;
    disabled?: boolean;
    /** Popover edge alignment. Defaults to left. */
    align?: "left" | "right";
    /** Stretch the trigger to fill its container. */
    block?: boolean;
    dialogLabel?: string;
    /** BCP 47 tag for the trigger label and calendar. Omitted = browser
     * locale. (`| undefined` keeps exactOptionalPropertyTypes consumers
     * happy.) */
    locale?: string | undefined;
    /** Add a field above the calendar for typing a date ("tomorrow",
     * "Sep 10", "last Friday"); Enter picks it. Off by default. */
    textEntry?: boolean;
    textEntryPlaceholder?: string;
    /** Accessible name of the text field. */
    textEntryLabel?: string;
    /** Shown when Enter is pressed on text that isn't a date. */
    noMatchLabel?: string;
    /** Shown after the typed date while Enter would pick it. */
    applyLabel?: string;
  }

  let {
    value,
    onchange,
    placeholder = "Choose a date",
    ariaLabel = "Date",
    maxDate = null,
    disabled = false,
    align = "left",
    block = false,
    dialogLabel = "Select date",
    locale = undefined,
    textEntry = false,
    textEntryPlaceholder = "Type a date",
    textEntryLabel = "Type a date",
    noMatchLabel = "No date matches that",
    applyLabel = "Press Enter to pick",
    ...calendarLabels
  }: Props = $props();

  let open = $state(false);
  let containerEl: HTMLDivElement | undefined = $state();
  let triggerEl: HTMLButtonElement | undefined = $state();
  let panelEl = $state<HTMLDivElement>();
  let panelStyle = $state("");
  let calendar = $state<ReturnType<typeof Calendar>>();
  // The month the calendar shows; reset to the chosen date on every open so
  // the selection is always in view.
  let month = $state<string>(todayStr());

  const label = $derived(value ? formatDayLabel(value, locale) : placeholder);

  // Typed entry: the calendar previews the date the text means; nothing is
  // picked until Enter.
  let textField = $state<ReturnType<typeof DateTextField>>();
  let phrase = $state("");
  let noMatch = $state(false);
  const typed = $derived.by(() => {
    const result = parseDatePhrase(phrase, { locale, maxDate });
    return result.kind === "date" ? result.date : null;
  });
  const summary = $derived(
    noMatch ? noMatchLabel : typed ? `${formatDayLabel(typed, locale)} · ${applyLabel}` : "",
  );

  // The month to show for the chosen date, or today without one.
  function homeMonth(): string {
    const initial = value ?? todayStr();
    return maxDate != null && initial > maxDate ? maxDate : initial;
  }

  function handlePhraseInput(): void {
    noMatch = false;
    if (typed) calendar?.showMonth(typed);
    else if (phrase.trim() === "") calendar?.showMonth(homeMonth());
  }

  function submitPhrase(): void {
    if (typed) pick(typed);
    else if (phrase.trim() !== "") noMatch = true;
  }

  function positionPanel(): void {
    if (!containerEl || !panelEl) return;
    const trigger = unzoomedRect(containerEl, panelEl);
    const viewport = unzoomedViewport(panelEl);
    const width = Math.min(300, Math.max(0, viewport.width - 16));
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
    if (disabled) return;
    endKeyPress();
    open = !open;
    phrase = "";
    noMatch = false;
    if (open) {
      month = homeMonth();
      await tick();
      positionPanel();
      // The dialog opens with focus on the text field when there is one
      // (except on touch devices), otherwise on the calendar's day grid, as
      // the APG date picker dialog does.
      if (!textField?.focus({ preventScroll: true })) calendar?.focus({ preventScroll: true });
    }
  }

  function pick(date: string): void {
    endKeyPress();
    open = false;
    // Before onchange, so focus that it moves elsewhere stays there.
    triggerEl?.focus();
    onchange(date);
  }

  $effect(() => {
    if (!open) return;
    const cleanups = [
      dismissable({
        owners: () => [containerEl],
        dismiss: () => (open = false),
        escapeFocus: () => triggerEl,
      }),
      // Drilling into the month or year grid changes the panel's height.
      autoReposition(() => [panelEl, triggerEl, containerEl], positionPanel),
    ];
    return () => cleanups.forEach((cleanup) => cleanup());
  });
</script>

<div class="kit-date-picker" class:kit-date-picker--block={block} bind:this={containerEl}>
  <button
    class="kit-date-picker__trigger kit-control-states"
    class:open
    class:kit-date-picker__trigger--empty={!value}
    type="button"
    title={label}
    aria-label={value ? `${ariaLabel}: ${label}` : ariaLabel}
    bind:this={triggerEl}
    onclick={toggleOpen}
    {disabled}
    aria-haspopup="dialog"
    aria-expanded={open}
  >
    <span class="kit-date-picker__trigger-icon" aria-hidden="true">
      <CalendarIcon size="13" strokeWidth="2" />
    </span>
    <span class="kit-date-picker__trigger-label">{label}</span>
    <span class="kit-date-picker__trigger-chevron" class:open aria-hidden="true">
      <ChevronDownIcon size="11" strokeWidth="2.2" />
    </span>
  </button>

  {#if open}
    <div
      class="kit-date-picker__panel kit-popover-card"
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
      <Calendar
        bind:this={calendar}
        bind:month
        selected={typed ? { from: typed, to: typed } : value ? { from: value, to: value } : null}
        {maxDate}
        {...calendarLabels}
        {locale}
        onpick={pick}
      />
    </div>
  {/if}
</div>

<style>
  .kit-date-picker {
    position: relative;
    display: inline-flex;
  }

  .kit-date-picker--block {
    display: flex;
    width: 100%;
  }

  .kit-date-picker--block .kit-date-picker__trigger {
    width: 100%;
    min-width: 0;
    justify-content: space-between;
  }

  .kit-date-picker__trigger {
    box-sizing: border-box;
    height: var(--kit-control-height, var(--control-height));
    /* Stable width so the label changing never shifts neighbors. */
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

  .kit-date-picker__trigger:hover:not(:disabled) {
    background: var(--bg-surface-hover);
  }

  .kit-date-picker__trigger:disabled {
    opacity: 0.6;
    cursor: default;
  }

  .kit-date-picker__trigger.open {
    border-color: var(--accent-blue);
  }

  .kit-date-picker__trigger--empty .kit-date-picker__trigger-label {
    color: var(--text-muted);
  }

  .kit-date-picker__trigger-icon,
  .kit-date-picker__trigger-chevron {
    display: inline-flex;
    color: var(--text-muted);
    flex-shrink: 0;
  }

  .kit-date-picker__trigger-label {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-align: left;
    text-overflow: ellipsis;
    font-variant-numeric: tabular-nums;
  }

  .kit-date-picker__trigger-chevron {
    transition: transform var(--transition-fast) var(--transition-ease, ease);
  }

  .kit-date-picker__trigger-chevron.open {
    transform: rotate(180deg);
  }

  .kit-date-picker__panel {
    position: fixed;
    box-sizing: border-box;
    z-index: var(--z-popover);
    padding: var(--space-4);
    display: flex;
    flex-direction: column;
    align-items: center;
  }
</style>

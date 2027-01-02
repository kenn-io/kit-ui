<script module lang="ts">
  import type {
    SelectDropdownIndicatorTone,
    SelectDropdownIndicator,
    SelectDropdownOption,
  } from "./select-dropdown.js";

  export type { SelectDropdownIndicatorTone, SelectDropdownIndicator, SelectDropdownOption };
</script>

<script lang="ts">
  import CheckIcon from "@lucide/svelte/icons/check";
  import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";
  import { flushSync, tick, untrack } from "svelte";
  import { endKeyPress } from "../utils/held-key.js";
  import { isComposingKey, isTypingKey } from "../utils/ime.js";
  import { floatingPopoverStyle } from "../utils/floating-position.js";
  import { autoReposition, dismissable } from "../utils/popover.js";
  import { overlayScrollbars } from "../utils/overlay-scrollbars.js";
  import { scrollFade } from "../utils/scroll-fade.js";
  import { foldText } from "../utils/text-match.js";

  interface Props {
    value: string;
    options: SelectDropdownOption[];
    onchange: (value: string) => void;
    title?: string;
    disabled?: boolean;
    /** Menu edge to align with the trigger. Keep the default `start` —
     * the menu clamps/flips itself when the viewport runs out of room. */
    align?: "start" | "end";
    class?: string;
  }

  let {
    value,
    options,
    onchange,
    title,
    disabled = false,
    align = "start",
    class: className = "",
  }: Props = $props();

  const LIST_MAX_HEIGHT = 320;
  const LIST_MAX_WIDTH = 280;
  const EDGE_GAP = 8;
  const TRIGGER_GAP = 2;

  let open = $state(false);
  // The highlight names its option by value, so a list that changes while open
  // cannot slide another choice under it. While that value is missing from the
  // list, nothing is highlighted and Enter does nothing.
  let highlightedValue = $state<string>();
  let containerEl = $state<HTMLDivElement>();
  let buttonEl = $state<HTMLButtonElement>();
  let listEl = $state<HTMLDivElement>();
  let listStyle = $state("");
  let listMaxHeight = $state<string>();
  let listMaxWidth = $state<string>();
  let typeahead = "";
  let typeaheadTimer: ReturnType<typeof setTimeout> | undefined;

  const dropdownID = $props.id();
  const listboxID = `${dropdownID}-listbox`;

  // Unlike a native select element, an unmatched `value` does not render blank:
  // it falls back to the first option. Callers that feed `options` from a
  // filtered or async list must keep `value` consistent with the visible
  // options (or derive anything used for submission with the same fallback),
  // otherwise the trigger can show one option while submit acts on a stale value.
  const selectedOption = $derived(options.find((option) => option.value === value) ?? options[0]);
  const highlightedIndex = $derived(
    options.findIndex((option) => option.value === highlightedValue),
  );
  const triggerText = $derived(selectedOption?.triggerLabel ?? selectedOption?.label ?? value);
  // A row of M's, the widest letter, as long as the longest trigger text any
  // option can show. It sits invisibly under the current text, so the
  // trigger is as wide as its longest choice, as a native select is, and
  // choosing an option never resizes it.
  const reservedWidth = $derived(
    "M".repeat(
      Math.max(
        triggerText.length,
        ...options.map((option) => (option.triggerLabel ?? option.label).length),
      ),
    ),
  );
  // aria-label on the trigger overrides its contents for assistive tech, so
  // the selected option's indicator title must be folded in here — the dot's
  // own label never reaches the accessible name.
  const triggerLabel = $derived.by(() => {
    const base = title ? `${title}: ${triggerText}` : triggerText;
    const note = selectedOption?.indicator?.title;
    return note ? `${base} (${note})` : base;
  });

  function resetTypeahead(): void {
    typeahead = "";
    if (typeaheadTimer !== undefined) {
      clearTimeout(typeaheadTimer);
      typeaheadTimer = undefined;
    }
  }

  $effect(() => {
    if (!open) {
      resetTypeahead();
      return;
    }
    const cleanups = [
      dismissable({
        owners: () => [containerEl],
        dismiss: () => (open = false),
        escapeFocus: () => buttonEl,
      }),
      // Follow async list changes and container-driven trigger reflow.
      autoReposition(() => [listEl, buttonEl, containerEl], positionList),
    ];
    return () => {
      resetTypeahead();
      cleanups.forEach((cleanup) => cleanup());
    };
  });

  // Options arriving while the menu is open can push the highlighted row out of
  // view. Only a change that moves that row scrolls: hovering, or options
  // arriving after it, leaves the user's scroll position alone.
  const optionValues = $derived(JSON.stringify(options.map((option) => option.value)));
  let shownValues: string[] = [];
  $effect(() => {
    const values: string[] = JSON.parse(optionValues);
    untrack(() => {
      const moved = values.indexOf(highlightedValue!) !== shownValues.indexOf(highlightedValue!);
      shownValues = values;
      if (!open || !moved) return;
      document.getElementById(optionID(highlightedIndex))?.scrollIntoView({ block: "nearest" });
    });
  });

  // Fixed positioning so the menu is never clipped by an overflow-hidden
  // ancestor: aligned to the trigger's start edge, clamped to the viewport,
  // flipped above when there is no room below, and capped to the chosen side's
  // room so the list never overlaps its own trigger.
  function positionList(): void {
    if (!buttonEl || !listEl) return;
    // Fixed offsets and offsetWidth/Height use the menu's unzoomed CSS units.
    // Engines without currentCSSZoom (WebKit's Linux ports) get the
    // pre-zoom-aware maths; dividing by undefined would NaN the whole style
    // and leave the list unpositioned and unsized.
    const zoom = listEl.currentCSSZoom ?? 1;
    const rect = buttonEl.getBoundingClientRect();
    const trigger = new DOMRect(
      rect.x / zoom,
      rect.y / zoom,
      rect.width / zoom,
      rect.height / zoom,
    );
    const viewportWidth = window.innerWidth / zoom;
    const viewportHeight = window.innerHeight / zoom;
    const spaceBelow = Math.max(
      0,
      Math.floor(viewportHeight - trigger.bottom - TRIGGER_GAP - EDGE_GAP),
    );
    const spaceAbove = Math.max(0, Math.floor(trigger.top - TRIGGER_GAP - EDGE_GAP));
    const desiredHeight = Math.min(
      LIST_MAX_HEIGHT,
      listEl.scrollHeight + (listEl.offsetHeight - listEl.clientHeight),
    );
    let placement: "below" | "above";
    if (desiredHeight <= spaceBelow) placement = "below";
    else if (desiredHeight <= spaceAbove) placement = "above";
    else placement = spaceBelow >= spaceAbove ? "below" : "above";
    const sideRoom = placement === "below" ? spaceBelow : spaceAbove;
    const nextMaxHeight = `${Math.min(LIST_MAX_HEIGHT, sideRoom)}px`;
    const nextMaxWidth = `${Math.max(
      0,
      Math.min(LIST_MAX_WIDTH, Math.floor(viewportWidth - EDGE_GAP * 2)),
    )}px`;
    if (listMaxHeight !== nextMaxHeight || listMaxWidth !== nextMaxWidth) {
      listMaxHeight = nextMaxHeight;
      listMaxWidth = nextMaxWidth;
      flushSync();
      // The same update can close the list.
      if (!buttonEl || !listEl) return;
    }
    const width = Math.max(listEl.offsetWidth, trigger.width);
    listStyle = `${floatingPopoverStyle({
      trigger,
      viewportWidth,
      viewportHeight,
      popoverWidth: width,
      popoverHeight: listEl.offsetHeight,
      align,
      edgeGap: EDGE_GAP,
      triggerGap: TRIGGER_GAP,
      placement,
    })}; min-width: ${Math.round(trigger.width)}px`;
  }

  async function openDropdown(): Promise<void> {
    if (disabled) return;
    open = !open;
    highlightedValue = selectedOption?.value ?? value;
    if (open) {
      // Safari does not focus buttons on click; focus the trigger so keyboard
      // navigation works immediately after opening with a pointer.
      buttonEl?.focus({ preventScroll: true });
      await tick();
      positionList();
      // Long lists scroll internally — bring the selected option into view.
      document.getElementById(optionID(highlightedIndex))?.scrollIntoView({ block: "nearest" });
    }
  }

  function selectOption(option: SelectDropdownOption): void {
    if (disabled || option.disabled) return;
    open = false;
    // Before onchange, so focus that it moves elsewhere stays there.
    buttonEl?.focus({ preventScroll: true });
    if (option.value !== value) {
      onchange(option.value);
    }
  }

  function highlightOption(index: number): void {
    const option = options[index];
    if (!option) return;
    highlightedValue = option.value;
    // The list scrolls internally when it caps out; keep the
    // highlighted option in view during keyboard navigation.
    document.getElementById(optionID(index))?.scrollIntoView({ block: "nearest" });
  }

  function moveHighlight(delta: number): void {
    if (options.length === 0) return;
    // With no highlight, ArrowUp starts at the last option.
    let next = highlightedIndex < 0 && delta < 0 ? 0 : highlightedIndex;
    for (let i = 0; i < options.length; i += 1) {
      next = (next + delta + options.length) % options.length;
      if (!options[next]?.disabled) {
        highlightOption(next);
        return;
      }
    }
  }

  function moveHighlightToEdge(edge: "first" | "last"): void {
    if (edge === "first") {
      for (let i = 0; i < options.length; i += 1) {
        if (!options[i]?.disabled) {
          highlightOption(i);
          return;
        }
      }
      return;
    }
    for (let i = options.length - 1; i >= 0; i -= 1) {
      if (!options[i]?.disabled) {
        highlightOption(i);
        return;
      }
    }
  }

  function highlightByPrefix(prefix: string, includeCurrent: boolean): void {
    if (options.length === 0) return;
    const needle = foldText(prefix);
    const start =
      highlightedIndex < 0 ? 0 : includeCurrent ? highlightedIndex : highlightedIndex + 1;
    for (let offset = 0; offset < options.length; offset += 1) {
      const index = (start + offset) % options.length;
      const option = options[index];
      if (option && !option.disabled && foldText(option.label.trim()).startsWith(needle)) {
        highlightOption(index);
        return;
      }
    }
  }

  function optionID(index: number): string {
    return `${dropdownID}-option-${index}`;
  }

  function onFocusout(event: FocusEvent): void {
    const nextTarget = event.relatedTarget as Node | null;
    if (nextTarget && containerEl?.contains(nextTarget)) return;
    open = false;
  }

  function onButtonKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented || isComposingKey(event)) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      resetTypeahead();
      if (!open) {
        openDropdown();
      } else {
        moveHighlight(1);
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      resetTypeahead();
      if (!open) {
        openDropdown();
      } else {
        moveHighlight(-1);
      }
    } else if (open && (event.key === "Home" || event.key === "End")) {
      event.preventDefault();
      resetTypeahead();
      moveHighlightToEdge(event.key === "Home" ? "first" : "last");
    } else if (event.key === "Enter" || (event.key === " " && (!open || typeahead === ""))) {
      // With Ctrl or Cmd it is a shortcut of the app, such as "send".
      if (!open && (event.ctrlKey || event.metaKey)) return;
      event.preventDefault();
      endKeyPress();
      if (!open) {
        openDropdown();
        return;
      }
      const option = options[highlightedIndex];
      if (option) selectOption(option);
    } else if (open && isTypingKey(event)) {
      event.preventDefault();
      // Compare unfolded keys: ß folds to two letters, İ lowercases to two code points.
      const key = event.key.toLowerCase();
      const repeatedKey = typeahead !== "" && typeahead.replaceAll(key, "") === "";
      typeahead = repeatedKey ? key : typeahead + key;
      highlightByPrefix(typeahead, !repeatedKey && typeahead.length > 1);
      if (typeaheadTimer !== undefined) clearTimeout(typeaheadTimer);
      typeaheadTimer = setTimeout(() => {
        typeahead = "";
        typeaheadTimer = undefined;
      }, 500);
    }
  }
</script>

<!-- Option status dot. In the option rows the role="img" label joins the
     option's accessible name; on the trigger the title is folded into
     triggerLabel instead (aria-label overrides content). A titleless dot is
     decorative — hidden from assistive tech. -->
{#snippet indicatorDot(indicator: SelectDropdownIndicator)}
  <span
    class="kit-select-dropdown__indicator"
    data-kit-tone={indicator.tone && indicator.tone !== "neutral" ? indicator.tone : undefined}
    title={indicator.title}
    role={indicator.title ? "img" : undefined}
    aria-label={indicator.title}
    aria-hidden={indicator.title ? undefined : true}
  ></span>
{/snippet}

<div class={["kit-select-dropdown", className]} bind:this={containerEl} onfocusout={onFocusout}>
  <button
    bind:this={buttonEl}
    class="kit-select-dropdown__trigger kit-control-states"
    type="button"
    role="combobox"
    onclick={openDropdown}
    onkeydown={onButtonKeydown}
    aria-haspopup="listbox"
    aria-expanded={open}
    aria-controls={listboxID}
    aria-activedescendant={open && highlightedIndex >= 0 ? optionID(highlightedIndex) : undefined}
    aria-label={triggerLabel}
    {title}
    {disabled}
  >
    <span class="kit-select-dropdown__value-box" data-reserve={reservedWidth}>
      <span class="kit-select-dropdown__value">{triggerText}</span>
    </span>
    {#if selectedOption?.indicator}
      {@render indicatorDot(selectedOption.indicator)}
    {/if}
    <ChevronDownIcon
      class="kit-select-dropdown__chevron"
      size="12"
      strokeWidth="2"
      aria-hidden="true"
    />
  </button>

  {#if open}
    <div
      id={listboxID}
      class="kit-select-dropdown__list kit-popover-card"
      role="listbox"
      style={listStyle}
      style:--kit-select-dropdown-list-max-width={listMaxWidth}
      style:--kit-select-dropdown-list-max-height={listMaxHeight}
      bind:this={listEl}
      {@attach scrollFade}
      {@attach overlayScrollbars({ axis: "both" })}
    >
      {#each options as option, index (option.value)}
        <button
          id={optionID(index)}
          type="button"
          tabindex="-1"
          class="kit-select-dropdown__option kit-control-states"
          class:highlighted={index === highlightedIndex}
          class:selected={option.value === value}
          role="option"
          aria-selected={option.value === value}
          disabled={disabled || option.disabled}
          onmousedown={(event) => event.preventDefault()}
          onclick={() => selectOption(option)}
          onpointermove={() => {
            highlightedValue = option.value;
          }}
        >
          <span class="kit-select-dropdown__option-label">
            {option.label}
            {#if option.indicator}
              {@render indicatorDot(option.indicator)}
            {/if}
          </span>
          <span class="kit-select-dropdown__check">
            {#if option.value === value}
              <CheckIcon size="12" strokeWidth="2.2" aria-hidden="true" />
            {/if}
          </span>
        </button>
      {/each}
    </div>
  {/if}
</div>

<style>
  @property --kit-select-dropdown-half {
    syntax: "<length>";
    inherits: false;
    initial-value: 0px;
  }
  .kit-select-dropdown {
    position: relative;
    min-width: 150px;
    max-width: var(--kit-select-dropdown-max-width, 300px);
  }

  .kit-select-dropdown__trigger {
    --kit-select-dropdown-px: 8px;
    --kit-select-dropdown-height: var(--kit-control-height, var(--control-height));
    --kit-select-dropdown-radius: var(--kit-control-radius, var(--radius-sm));
    --kit-select-dropdown-half: calc(var(--kit-select-dropdown-height) / 2);
    --kit-select-dropdown-ratio: tan(
      atan2(
        min(var(--kit-select-dropdown-radius), var(--kit-select-dropdown-half)),
        var(--kit-select-dropdown-half)
      )
    );
    --kit-select-dropdown-curve: calc(
      var(--kit-select-dropdown-half) * var(--kit-select-dropdown-ratio) *
        var(--kit-select-dropdown-ratio) * (1 - pi / 4)
    );
    /* Chevron is 12px; keep its trailing edge no closer than top/bottom. */
    --kit-select-dropdown-icon-floor: calc(
      var(--kit-select-dropdown-half) - 6px - var(--border-width, 1px) -
        var(--kit-select-dropdown-px)
    );
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: 6px;
    width: 100%;
    height: var(--kit-select-dropdown-height);
    padding: 0 var(--kit-select-dropdown-px);
    background: var(--bg-raised, var(--bg-inset));
    border: var(--border-width) solid var(--edge-field, var(--border-control));
    box-shadow: var(--shadow-raised, none);
    border-radius: var(--kit-select-dropdown-radius);
    color: var(--text-secondary);
    cursor: pointer;
    font-family: inherit;
    font-size: var(--kit-control-font-size, var(--font-size-xs));
    font-weight: var(--font-weight-semibold, 600);
    text-align: left;
    transition:
      border-color var(--transition-fast) var(--transition-ease, ease),
      color var(--transition-fast) var(--transition-ease, ease),
      background var(--transition-fast) var(--transition-ease, ease),
      box-shadow var(--transition-fast) var(--transition-ease, ease);
  }

  .kit-select-dropdown__trigger:hover:not(:disabled),
  .kit-select-dropdown__trigger[aria-expanded="true"] {
    border-color: var(--border-default);
    color: var(--text-primary);
  }

  .kit-select-dropdown__trigger:where([aria-expanded="true"], :active:not(:disabled)) {
    background: var(--bg-inset);
    box-shadow: var(--shadow-sunken, none);
  }

  .kit-select-dropdown__trigger:disabled {
    cursor: default;
    opacity: var(--opacity-disabled);
  }

  /* One grid cell holds the text and the reserved row of M's, so the
     column takes the wider; minmax(0, …) still lets a capped trigger
     ellipsize. The M's are generated content, so they never join the
     trigger's text or accessible name; the second content declaration
     gives them empty alternative text, as TopBar's reserved labels do. */
  .kit-select-dropdown__value-box {
    flex: 1;
    min-width: 0;
    display: grid;
    grid-template-columns: minmax(0, auto);
    margin-inline-start: var(--kit-select-dropdown-curve);
  }

  .kit-select-dropdown__value,
  .kit-select-dropdown__value-box::after {
    grid-area: 1 / 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* A little slack past the M's, matching Typeahead. */
  .kit-select-dropdown__value-box::after {
    content: attr(data-reserve);
    content: attr(data-reserve) / "";
    height: 0;
    padding-inline-end: var(--space-2);
    visibility: hidden;
  }

  :global(.kit-select-dropdown__chevron) {
    flex-shrink: 0;
    opacity: 0.55;
    margin-inline-end: min(
      0px,
      max(var(--kit-select-dropdown-icon-floor), calc(-1 * var(--kit-select-dropdown-curve)))
    );
  }

  .kit-select-dropdown__list {
    position: fixed;
    z-index: var(--z-popover);
    width: max-content;
    overflow-y: auto;
    padding: 2px;
  }

  :where(.kit-select-dropdown__list) {
    max-width: var(--kit-select-dropdown-list-max-width, min(280px, calc(100vw - 16px)));
    max-height: var(--kit-select-dropdown-list-max-height, min(320px, calc(100vh - 16px)));
  }

  .kit-select-dropdown__option {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    padding: 5px 8px;
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--text-secondary);
    cursor: pointer;
    font-family: inherit;
    font-size: var(--font-size-xs);
    text-align: left;
    white-space: nowrap;
  }

  .kit-select-dropdown__option.highlighted {
    background: var(--bg-surface-hover);
    color: var(--text-primary);
  }

  .kit-select-dropdown__option.selected {
    color: var(--accent-blue);
    font-weight: var(--font-weight-semibold, 600);
  }

  .kit-select-dropdown__option:disabled {
    cursor: default;
    opacity: var(--opacity-disabled);
  }

  .kit-select-dropdown__option-label {
    flex: 1;
    display: inline-flex;
    align-items: center;
    gap: var(--space-3);
  }

  /* Neutral (tone-less) dots fall back to muted; data-kit-tone resolves
   * --kit-tone for the semantic tones via the shared theme map. */
  .kit-select-dropdown__indicator {
    width: 6px;
    height: 6px;
    border-radius: var(--radius-dot, 50%);
    background: var(--kit-tone, var(--text-muted));
    flex-shrink: 0;
  }

  .kit-select-dropdown__check {
    display: inline-flex;
    width: 12px;
    color: currentColor;
  }
</style>

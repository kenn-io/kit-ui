<script module lang="ts">
  import type {
    TypeaheadInputAttributes,
    TypeaheadOption,
    TypeaheadTriggerProps,
  } from "./typeahead.js";

  export type { TypeaheadInputAttributes, TypeaheadOption, TypeaheadTriggerProps };

  // A list longer than this sizes the trigger from this many of its widest
  // labels and rows, measured in their fonts, rather than all of them.
  const SIZER_CAP = 32;

  let measureContext: CanvasRenderingContext2D | null | undefined;

  // One shared canvas context measures text in a computed font.
  function textWidth(text: string | undefined, font: string): number {
    if (!text) return 0;
    measureContext ??= document.createElement("canvas").getContext("2d");
    if (!measureContext) return 0;
    measureContext.font = font;
    return measureContext.measureText(text).width;
  }

  function fontOf(style: CSSStyleDeclaration): string {
    return `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  }

  // The widest SIZER_CAP of a long list's candidates, each measured once.
  function widest<T>(items: T[], width: (item: T) => number): T[] {
    if (items.length <= SIZER_CAP) return items;
    return items
      .map((item) => [width(item), item] as const)
      .sort((a, b) => b[0] - a[0])
      .slice(0, SIZER_CAP)
      .map(([, item]) => item);
  }
</script>

<script lang="ts">
  import { endKeyPress } from "../utils/held-key.js";
  import { foldText, matchesWords } from "../utils/text-match.js";
  import type { Attachment } from "svelte/attachments";
  import CheckIcon from "@lucide/svelte/icons/check";
  import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";
  import ChevronRightIcon from "@lucide/svelte/icons/chevron-right";
  import { tick, untrack, type Snippet } from "svelte";
  import { SvelteMap } from "svelte/reactivity";
  import { floatingPopoverPosition } from "../utils/floating-position.js";
  import { highlightSegments } from "../utils/highlight.js";
  import { isComposingKey } from "../utils/ime.js";
  import { choosesOption } from "../utils/option-press.js";
  import { overlayScrollbars } from "../utils/overlay-scrollbars.js";
  import { escapeLayer } from "../utils/overlay.js";
  import { autoReposition } from "../utils/popover.js";
  import { scrollFade } from "../utils/scroll-fade.js";
  import { RowBatches } from "./row-batches.svelte.js";
  import { ROW_BATCH, watchListEnd } from "./virtual.js";

  interface Props {
    options: TypeaheadOption[];
    /** The chosen option name. Unused in `multiple` mode, which reads
     * `values`. */
    value?: string;
    /** Choose several options: each choice calls `onselect` with that
     * option's name and the list stays open. The caller adds or removes it
     * from `values`. */
    multiple?: boolean;
    /** The chosen option names in `multiple` mode. */
    values?: readonly string[];
    /** Closed-trigger text when `multiple` has more than one choice;
     * `{count}` is replaced with the number chosen. */
    multipleLabel?: string;
    fallbackLabel: string;
    placeholder: string;
    /** Native attributes for the open search input. Typeahead-owned behavior
     * and ARIA attributes take precedence. */
    inputAttributes?: TypeaheadInputAttributes;
    /** Id of the element that describes the picker, such as its error. The
     * closed trigger and the open search input both name it, so the
     * description is read whichever one has focus. A custom `trigger` sets
     * its own. */
    ariaDescribedby?: string;
    title?: string;
    emptyLabel?: string;
    disabled?: boolean;
    /** Prepend a row that selects `""`; the trigger falls back to
     * `fallbackLabel` when nothing matches the value. */
    allowClear?: boolean;
    clearLabel?: string;
    /** Start on the first visible choice instead of a group row. */
    highlightFirstOption?: boolean;
    /** Offer any non-empty trimmed query as a row that selects it verbatim,
     * unless it is exactly the name or label of an option. */
    allowCustom?: boolean;
    /** Label of the custom-value row; `{query}` is replaced with the trimmed
     * query. */
    customLabel?: string;
    /** Force the list above/below the trigger; "auto" (default) flips near
     * the viewport bottom. */
    placement?: "auto" | "top" | "bottom";
    /** Align the panel's left edge and width with this element. */
    panelAnchor?: HTMLElement;
    /** Makes the built-in trigger a filter chip. It shows this text, less a
     * trailing colon, until something is picked, then the pick alone in the
     * active style. */
    triggerPrefix?: string;
    /** Replace the option rows with a loading row (async option sources). */
    loading?: boolean;
    loadingLabel?: string;
    /** Disable local filtering when the caller supplies remotely filtered options. */
    remote?: boolean;
    /** Called when the query changes, including the initial query on open and reset on close. */
    onquery?: (query: string) => void;
    /** Error row rendered above the options, which stay selectable so the
     * user can retry (clear it in `onselect`). */
    error?: string;
    /** Rendered inside the popover above the option list (e.g. a tab
     * switcher); receives no arguments. */
    header?: Snippet;
    /** Decorative icon before each option and the selected trigger label. */
    icon?: Snippet<[TypeaheadOption]>;
    /** Replaces the built-in trigger with a button the caller renders, such as an
     * IconButton. Attach `attachment` to it. The button stays in place while
     * the list is open and the search field moves into the popover. The
     * caller names the button. */
    trigger?: Snippet<[TypeaheadTriggerProps]>;
    /** Return `false` (or a promise of `false`), or throw, to keep the list
     * open — e.g. to veto a value or surface `error`. */
    onselect: (value: string) => void | boolean | Promise<void | boolean>;
  }

  let {
    options,
    value = "",
    multiple = false,
    values = [],
    multipleLabel = "{count} selected",
    fallbackLabel,
    placeholder,
    inputAttributes = {},
    ariaDescribedby = undefined,
    title,
    emptyLabel = "No matches",
    disabled = false,
    allowClear = false,
    clearLabel = "None",
    highlightFirstOption = false,
    allowCustom = false,
    customLabel = 'Use "{query}"',
    placement = "auto",
    panelAnchor,
    triggerPrefix = "",
    loading = false,
    loadingLabel = "Loading…",
    remote = false,
    onquery,
    error = "",
    header,
    icon,
    trigger,
    onselect,
  }: Props = $props();

  let query = $state("");
  let open = $state(false);
  // The row the user moved to, by key, so that a list that changes while open
  // cannot slide another choice under the mark. Without one, the mark follows
  // the default row. A row that is gone leaves nothing marked, and Enter does
  // nothing.
  let markedKey = $state<string>();
  // Where that row was, so the arrow keys carry on from there once it is gone.
  let markedAt = 0;
  // The rows a `remote` picker showed when the user last typed. Until they
  // change, they answer `answeredQuery`.
  let staleRows = $state.raw<Row[]>();
  let answeredQuery = "";
  let inputEl = $state<HTMLInputElement>();
  // The built-in trigger, or the caller's button when `trigger` is set.
  let triggerEl = $state<HTMLButtonElement>();
  let containerEl = $state<HTMLDivElement>();
  // What the hidden trigger showed when the list opened. It keeps showing it
  // while open, so a choice in `multiple` mode, a custom value, or a remote
  // label never resizes the field under the pointer. No width is pinned, so
  // the field still follows its container and app CSS.
  let openLabel = $state<string>();
  let openWasCustom = $state<boolean>();
  let panelEl = $state<HTMLDivElement>();
  let bodyEl = $state<HTMLDivElement>();
  let panelStyle = $state("");
  // Places a filter chip's search input at the list's left edge and width.
  let inputStyle = $state("");
  // The widest row a filter chip's list is showing.
  let rowsWidth = 0;
  // Guards the focusout dismissal during the trigger→input focus handoff.
  let opening = false;
  // Group rows the user has toggled away from their initial state.
  let expansionOverrides = $state<Record<string, boolean>>({});
  // Remote result sets are commonly cleared when the picker closes. Retain
  // labels by option name so the controlled value still has meaningful trigger
  // text after its source row disappears. Versions prevent an older async
  // selection from replacing a newer label for the same option.
  const selectedLabelCache = new SvelteMap<string, { label: string; version: number }>();
  let labelSeq = 0;

  const uid = $props.id();
  const listId = `${uid}-list`;

  interface Row {
    option: TypeaheadOption;
    depth: number;
    group: boolean;
    expanded: boolean;
    posInSet: number;
    setSize: number;
  }

  // The list's unwrapped width, with the panel's padding and border.
  function listWidth(panel: HTMLElement): number {
    const list = panel.querySelector<HTMLElement>(".kit-typeahead__list");
    if (!list) return 0;
    list.style.width = "max-content";
    // offsetWidth rounds, so allow a pixel.
    const width = list.offsetWidth + 1 + panel.offsetWidth - list.parentElement!.clientWidth;
    list.style.width = "";
    return width;
  }

  // Where `left: 0; top: 0` puts a fixed element here, and how many viewport
  // pixels each of its CSS pixels covers. An ancestor's zoom or transform
  // moves the one and changes the other, so measure both. Engines whose rects
  // ignore zoom measure 1.
  function fixedSpace(el: HTMLElement) {
    const { left, top } = el.style;
    el.style.left = "0px";
    el.style.top = "0px";
    const origin = el.getBoundingClientRect();
    el.style.left = "100px";
    el.style.top = "100px";
    const moved = el.getBoundingClientRect();
    el.style.left = left;
    el.style.top = top;
    return {
      origin,
      scaleX: (moved.left - origin.left) / 100 || 1,
      scaleY: (moved.top - origin.top) / 100 || 1,
    };
  }

  // Fixed positioning (same contract as SelectDropdown) so the list is
  // never clipped by an overflow-hidden ancestor. The list is as wide as the
  // trigger so long labels keep truncating instead of widening the menu, unless
  // `--typeahead-panel-min-width` asks for more room (a compact trigger over
  // long option labels). A filter chip's list also widens to its widest row,
  // and its search input moves with it. A wider list is positioned with its
  // real width, so it slides left to stay inside the viewport instead of
  // hanging past the right edge.
  function positionPanel(): void {
    if (!containerEl || !panelEl) return;
    // Fixed offsets and offsetWidth/Height are in the menu's own CSS pixels,
    // so divide viewport measurements by its scale. The input shares the
    // panel's ancestors, so one measurement places both.
    const { origin, scaleX, scaleY } = fixedSpace(panelEl);
    // A caller's button stays visible while open, so the list hangs off it.
    // Otherwise the container marks the spot: the input covers it, except a
    // filter chip's, which moves.
    const rect = ((trigger && triggerEl) || containerEl).getBoundingClientRect();
    const horizontalRect = panelAnchor?.getBoundingClientRect() ?? rect;
    const anchor = new DOMRect(
      horizontalRect.left / scaleX,
      rect.top / scaleY,
      horizontalRect.width / scaleX,
      rect.height / scaleY,
    );
    const viewportWidth = window.innerWidth / scaleX;
    // CSS vw ignores ancestor zoom and scale, so the stylesheet's width cap
    // reads this instead. Set it before measuring so min-width resolves against it.
    const maxWidth = Math.max(0, viewportWidth - 16);
    const widthLimit = `${maxWidth}px`;
    panelEl.style.setProperty("--kit-typeahead-width-limit", widthLimit);
    const minWidth = parseFloat(getComputedStyle(panelEl).minWidth) || 0;
    // A trigger wider than the window must not drag the list off screen.
    const wanted = Math.max(anchor.width, minWidth, panelAnchor ? 0 : rowsWidth);
    const clamped = Math.min(wanted, maxWidth);
    // A filter chip's box never rounds below the chip it covers.
    const width = filterChip ? Math.ceil(clamped) : Math.round(clamped);
    const { left, top } = floatingPopoverPosition({
      trigger: anchor,
      viewportWidth,
      viewportHeight: window.innerHeight / scaleY,
      popoverWidth: width,
      popoverHeight: panelEl.offsetHeight,
      triggerGap: trigger ? 4 : 2,
      placement: placement === "top" ? "above" : placement === "bottom" ? "below" : "auto",
    });
    const x = left - origin.left / scaleX;
    const y = origin.top / scaleY;
    panelStyle = `left: ${x}px; top: ${top - y}px; width: ${width}px; --kit-typeahead-width-limit: ${widthLimit}`;
    inputStyle = filterChip
      ? `left: ${x}px; top: ${anchor.top - y}px; width: ${width}px; height: ${anchor.height}px`
      : "";
  }

  // Rows that arrive or change while open can change the widest one.
  $effect(() => {
    void [renderedRows, query, customValue, listShown, value, values];
    if (!open || !panelEl) return;
    // A loading row stands in for the list, so keep the last rows' width.
    if (!filterChip) rowsWidth = 0;
    else if (!loading) rowsWidth = listWidth(panelEl);
    positionPanel();
  });

  // When a change draws the marked row or moves it, bring it into view and
  // remember where it is.
  let markDrawn = false;
  $effect(() => {
    void [rows, query, value];
    const listed = open && listShown;
    untrack(() => {
      const drawn = listed && activeIndex !== -1;
      const scroll = drawn && (!markDrawn || activeIndex !== markedAt);
      markDrawn = drawn;
      if (drawn) markedAt = activeIndex;
      if (scroll) scrollToMarked();
    });
  });

  // The list closes on blur and takes its own Escape, so it needs no
  // dismissable(). As a layer, it keeps the press that closes it from also
  // closing the dialog around it.
  $effect(() => {
    if (!open) return;
    return escapeLayer(() => void closeDropdown(true), containerEl);
  });

  // Filtering/expansion changes the panel's height — keep the flip/clamp
  // current.
  $effect(() => {
    if (!open) return;
    return autoReposition(() => [panelEl, triggerEl, containerEl, panelAnchor], positionPanel);
  });

  function matches(option: TypeaheadOption): boolean {
    return matchesQuery([option.label, option.name, option.meta]);
  }

  function isExpanded(option: TypeaheadOption): boolean {
    return expansionOverrides[option.name] ?? option.expanded ?? true;
  }

  /** Flatten the option tree into visible rows. While filtering, groups are
   * forced open and shown only when they (or a descendant) match; a group
   * whose own label matches keeps all its descendants. */
  function buildRows(
    opts: TypeaheadOption[],
    depth: number,
    q: string,
    force: boolean,
    match = matches,
  ): Row[] {
    const visible: {
      option: TypeaheadOption;
      group: boolean;
      expanded: boolean;
      children: Row[];
    }[] = [];
    for (const option of opts) {
      if (option.children) {
        const selfMatch = q !== "" && match(option);
        const childQuery = selfMatch ? "" : q;
        const kids = buildRows(option.children, depth + 1, childQuery, force || selfMatch, match);
        if (q !== "" && !selfMatch && kids.length === 0) continue;
        const expanded = q !== "" || force ? true : isExpanded(option);
        visible.push({ option, group: true, expanded, children: kids });
      } else if (q === "" || match(option)) {
        visible.push({ option, group: false, expanded: false, children: [] });
      }
    }
    return visible.flatMap(({ option, group, expanded, children }, index) => {
      const row = {
        option,
        depth,
        group,
        expanded,
        posInSet: index + 1,
        setSize: visible.length,
      };
      return group && expanded ? [row, ...children] : [row];
    });
  }

  const filterQuery = $derived(remote ? "" : query.trim());
  const matchesQuery = $derived(matchesWords(filterQuery));
  const rows = $derived(buildRows(options, 0, filterQuery, false));
  const grouped = $derived(options.some((o) => o.children));
  const clearOffset = $derived(allowClear ? 1 : 0);
  // The first option with each name that the user can choose, so never a group.
  const choicesByName = $derived.by(() => {
    const found = new Map<string, TypeaheadOption>();
    const walk = (opts: TypeaheadOption[]) => {
      for (const option of opts) {
        if (option.children) walk(option.children);
        else if (!found.has(option.name)) found.set(option.name, option);
      }
    };
    walk(options);
    return found;
  });
  const exactOption = $derived(
    query.trim() === ""
      ? undefined
      : (choicesByName.get(query.trim()) ?? findChoice(options, "label", query.trim())),
  );
  const customValue = $derived(
    allowCustom && query.trim() !== "" && !exactOption ? query.trim() : "",
  );
  const customOffset = $derived(clearOffset + rows.length);
  const rowCount = $derived(rows.length + clearOffset + (customValue !== "" ? 1 : 0));
  // The listbox (or tree) exists only while it has rows to choose from: an
  // empty one is invalid ARIA, so loading, empty, and error messages render
  // beside it and the combobox reports its popup collapsed meanwhile.
  const listShown = $derived(!loading && rowCount > 0);
  const rootTreeSize = $derived(
    rows.filter((row) => row.depth === 0).length + clearOffset + (customValue !== "" ? 1 : 0),
  );

  // Rendering, aria-activedescendant, and selection all read this one index,
  // or -1 with no row marked.
  const activeIndex = $derived(markedKey === undefined ? defaultIndex() : indexOfKey(markedKey));

  const CLEAR_KEY = "clear";
  const CUSTOM_KEY = "custom";
  const optionKey = (name: string) => `option:${name}`;

  function indexOfKey(key: string): number {
    if (key === CLEAR_KEY) return allowClear ? 0 : -1;
    if (key === CUSTOM_KEY && customValue !== "") return customOffset;
    const index = rows.findIndex((row) => optionKey(row.option.name) === key);
    return index === -1 ? -1 : index + clearOffset;
  }

  function keyAt(index: number): string {
    if (allowClear && index === 0) return CLEAR_KEY;
    const row = rows[index - clearOffset];
    return row ? optionKey(row.option.name) : CUSTOM_KEY;
  }

  // Words typed together win: the first row a whole-phrase search would list,
  // or else the first row listed.
  function firstMatchIndex(): number {
    const eligible = ({ group }: Row) => !(highlightFirstOption && group);
    if (/\s/.test(filterQuery)) {
      const phrase = foldText(filterQuery);
      const hasPhrase = ({ label, name, meta }: TypeaheadOption) =>
        [label, name, meta].some((field) => field && foldText(field).includes(phrase));
      const best = buildRows(options, 0, filterQuery, false, hasPhrase).find(eligible);
      if (best) return rows.findIndex((row) => row.option === best.option);
    }
    return rows.findIndex(eligible);
  }

  // The row Enter takes when the user has not moved to one. Before typing, that
  // is the current choice, or the collapsed group that holds it. If the list
  // has neither, Enter must not replace the choice, so no row is marked. After
  // typing, it is the option the query names in full, the query as a custom
  // value, or the first match, preferring phrases. Never default to the clear
  // row: Enter would drop the choice when a search finds nothing.
  function defaultIndex(): number {
    if (query.trim() === "") {
      const chosen = multiple ? -1 : indexOfOption(value);
      if (chosen !== -1 || (!multiple && value !== "")) return chosen;
    } else if (exactOption) {
      const exact = indexOfOption(exactOption.name);
      if (exact !== -1) return exact;
    }
    if (staleRows === rows) return -1;
    if (customValue !== "" && (!remote || rows.length === 0)) return customOffset;
    if (rows.length === 0) return -1;
    const first = firstMatchIndex();
    if (first === -1 && customValue !== "") return customOffset;
    return Math.min(clearOffset + Math.max(first, 0), rowCount - 1);
  }

  // The row of an option, or of the collapsed group that holds it.
  function indexOfOption(name: string): number {
    const index = rows.findIndex(({ option, group, expanded }) =>
      group ? !expanded && findChoice(option.children!, "name", name) : option.name === name,
    );
    return index === -1 ? -1 : index + clearOffset;
  }

  // A long list renders its first rows, and more as they are scrolled or
  // moved to. Each opening and each query starts over.
  const batches = new RowBatches(
    () => [open, query],
    () => (activeIndex === customOffset ? -1 : activeIndex - clearOffset),
  );
  const renderedRows = $derived(rows.length > batches.drawn ? rows.slice(0, batches.drawn) : rows);
  // Assistive tech counts the rows in the page unless told otherwise.
  const numbered = $derived(rows.length > ROW_BATCH);
  // The same row, as one flag per index, so that moving the highlight updates
  // two rows rather than comparing every row with `activeIndex`.
  const highlighted = $state<Record<number, boolean>>({});
  $effect.pre(() => {
    const index = activeIndex;
    highlighted[index] = true;
    return () => (highlighted[index] = false);
  });

  // An option the user can choose, so never a group.
  function findChoice(
    opts: TypeaheadOption[],
    key: "name" | "label",
    text: string,
  ): TypeaheadOption | undefined {
    for (const option of opts) {
      const found = option.children
        ? findChoice(option.children, key, text)
        : option[key] === text && option;
      if (found) return found;
    }
    return undefined;
  }

  // A set, since every row looks itself up in it.
  const chosen = $derived(new Set(multiple ? values : [value]));
  const nothingChosen = $derived(multiple ? values.length === 0 : value === "");
  // The one value the closed trigger names: in multiple mode, the only
  // choice, or none when there are several.
  const shownValue = $derived(multiple ? (values.length === 1 ? values[0]! : "") : value);
  const selectedOption = $derived(shownValue === "" ? undefined : choicesByName.get(shownValue));
  // A `triggerPrefix` makes a filter chip.
  const filterChip = $derived(!trigger && triggerPrefix !== "");
  // A custom value has no matching option — show it verbatim so the closed
  // trigger doesn't look unselected. A filter chip does so for any value it
  // can't name, since that value still filters.
  const showsRaw = $derived((allowCustom || filterChip) && shownValue !== "");
  const displayValue = $derived(
    multiple && values.length > 1
      ? multipleLabel.replace("{count}", String(values.length))
      : (selectedOption?.displayLabel ??
          selectedOption?.label ??
          (remote ? selectedLabelCache.get(shownValue)?.label : undefined) ??
          (showsRaw ? shownValue : fallbackLabel)),
  );
  const chipLabel = $derived(triggerPrefix.trim().replace(/\s*:$/, ""));
  // "" is nothing picked, even when an "All" option has that name.
  const picked = $derived((multiple && values.length > 1) || shownValue !== "");
  // Several picks name no filter, so a chip counts them after its label.
  const chipCount = (n: number) => `${chipLabel}: ${n}`;
  const shownText = $derived(
    !filterChip
      ? displayValue
      : !picked
        ? chipLabel
        : multiple && values.length > 1
          ? chipCount(values.length)
          : displayValue,
  );
  // Hidden sizers sit in the value's grid cell: each option's list row, and
  // the clear row, drawn in the row's type with its label, any meta, the
  // icon column, and a group's chevron and indent, and each option's trigger
  // label in the trigger's font. The trigger is as wide as the widest, as a
  // native select is, so choosing never resizes it. A long list measures each
  // one once in the fonts its sizers use and keeps only the widest, so a few
  // thousand options don't each add hidden nodes. A remote list changes with
  // every query, so no row counts there; its shown value holds its own width
  // open and closed instead.
  // A custom value is no option row, so it sizes the chip itself. While open,
  // the value the list opened with keeps doing so, whatever is chosen since.
  const isCustom = $derived(showsRaw && !selectedOption);
  const openCustom = $derived(open && openWasCustom !== undefined ? openWasCustom : isCustom);
  const triggerLabel = $derived(open && openLabel !== undefined ? openLabel : shownText);
  type Sizer = {
    label: string;
    meta?: string;
    row?: { depth: number; group: boolean };
  };
  const candidates = $derived.by(() => {
    const labels: Sizer[] = [];
    const rows: Sizer[] = [];
    let count = 0;
    const walk = (opts: TypeaheadOption[], depth: number) => {
      for (const option of opts) {
        count += 1;
        if (!remote) {
          labels.push({ label: option.displayLabel ?? option.label });
          const group = option.children !== undefined;
          rows.push({ label: option.label, meta: option.meta, row: { depth, group } });
        }
        if (option.children) walk(option.children, depth + 1);
      }
    };
    if (!trigger) walk(options, 0);
    return { labels, rows, count };
  });
  const longList = $derived(candidates.rows.length > SIZER_CAP);
  let labelEl = $state<HTMLSpanElement>();
  let rowProbe = $state<HTMLSpanElement>();
  let groupProbe = $state<HTMLSpanElement>();
  // A web font that finishes loading changes what a long list measures.
  let fontLoads = $state(0);
  $effect(() => {
    const fonts = typeof document === "undefined" ? undefined : document.fonts;
    if (!longList || !fonts) return;
    const bump = () => (fontLoads += 1);
    fonts.addEventListener("loadingdone", bump);
    return () => fonts.removeEventListener("loadingdone", bump);
  });
  // A font or theme switch that loads no font still changes what the probes
  // measure. Each probe holds text, so its size moves with its font.
  $effect(() => {
    if (!longList || !labelEl || !rowProbe || !groupProbe) return;
    if (typeof ResizeObserver === "undefined") return;
    const probes = [labelEl, rowProbe, groupProbe];
    const fonts = () =>
      probes
        .flatMap((probe) =>
          [probe, probe.firstElementChild].flatMap((el) =>
            el ? [fontOf(getComputedStyle(el))] : [],
          ),
        )
        .join("|");
    let seen = fonts();
    const observer = new ResizeObserver(() => {
      const now = fonts();
      if (now !== seen) {
        seen = now;
        // Re-rank after this frame's resize pass, not inside it.
        requestAnimationFrame(() => (fontLoads += 1));
      }
    });
    for (const probe of probes) observer.observe(probe);
    return () => observer.disconnect();
  });

  // A row's label and meta in their fonts, the meta's gap, a group's chevron,
  // and a nested row's indent past a top-level one, as the row sizers draw
  // them, read from an empty row and group row.
  function rowWidth(rowProbe: HTMLElement, groupProbe: HTMLElement): (sizer: Sizer) => number {
    const kind = (probe: HTMLElement) => {
      const meta = getComputedStyle(probe.firstElementChild!);
      return {
        font: fontOf(getComputedStyle(probe)),
        metaFont: fontOf(meta),
        gap: parseFloat(meta.marginInlineStart),
      };
    };
    const plain = kind(rowProbe);
    const grouped = kind(groupProbe);
    const chevron = parseFloat(getComputedStyle(groupProbe, "::after").width);
    const style = getComputedStyle(rowProbe);
    const step = parseFloat(style.getPropertyValue("--space-6"));
    const indent = parseFloat(style.getPropertyValue("--space-7")) - 8;
    return ({ label, meta, row }) => {
      const { font, metaFont, gap } = row?.group ? grouped : plain;
      return (
        textWidth(label, font) +
        (meta ? gap + textWidth(meta, metaFont) : 0) +
        (row?.group ? chevron : 0) +
        (row && row.depth > 0 ? indent + (row.depth - 1) * step : 0)
      );
    };
  }

  // Apart from `sizers`, which reads the shown label, so that a choice doesn't
  // measure a long list again.
  const ranked = $derived.by((): Sizer[] => {
    const { labels, rows } = candidates;
    if (!longList) return [...labels, ...rows];
    if (!labelEl || !rowProbe || !groupProbe) return [];
    void fontLoads;
    const labelFont = fontOf(getComputedStyle(labelEl));
    return [
      ...widest(labels, ({ label }) => textWidth(label, labelFont)),
      ...widest(rows, rowWidth(rowProbe, groupProbe)),
    ];
  });

  const sizers = $derived.by(() => {
    if (trigger) return [];
    const found = new Map<string, Sizer>();
    const add = (sizer: Sizer) => {
      const { label, meta, row } = sizer;
      if (label || meta) found.set(JSON.stringify([label, meta, row?.depth, row?.group]), sizer);
    };
    for (const sizer of ranked) add(sizer);
    if (allowClear) add({ label: clearLabel, row: { depth: 0, group: false } });
    // What the trigger shows with nothing picked. fallbackLabel is typed as
    // required, but some callers leave it out.
    add({ label: (filterChip ? chipLabel : fallbackLabel) ?? "" });
    if (multiple) {
      const most = Math.max(candidates.count, 2);
      for (const n of filterChip ? [2, most] : [most]) {
        add({ label: filterChip ? chipCount(n) : multipleLabel.replace("{count}", String(n)) });
      }
    }
    // A filter chip's shown text sizes it only where no option does.
    if (!filterChip || remote || openCustom) add({ label: triggerLabel });
    return [...found];
  });

  // The closed trigger's accessible name carries the current selection, so a
  // screen reader hears "Time zone: UTC" rather than only the placeholder.
  const triggerName = $derived(
    triggerPrefix
      ? `${triggerPrefix} ${displayValue}`
      : displayValue && displayValue !== placeholder
        ? `${placeholder}: ${displayValue}`
        : placeholder,
  );

  function cacheSelectedLabel(name: string, label: string, version = ++labelSeq): void {
    const cached = selectedLabelCache.get(name);
    if (!cached || cached.version <= version) {
      selectedLabelCache.set(name, { label, version });
    }
  }

  // With several choices no single option is "selected", so remember the
  // label of every chosen row still listed. Removing all but one choice
  // must leave its label on the trigger after the remote rows are gone.
  function rememberSelectedLabel(): void {
    if (!remote) return;
    const names = multiple ? values : selectedOption ? [selectedOption.name] : [];
    for (const name of names) {
      const option = choicesByName.get(name);
      if (option) cacheSelectedLabel(name, option.displayLabel ?? option.label);
    }
  }

  function updateQuery(nextQuery: string): void {
    if (open && nextQuery !== query) selectSeq += 1;
    rememberSelectedLabel();
    // New results start at the top, where the highlight goes.
    if (nextQuery !== query && bodyEl) bodyEl.scrollTop = 0;
    query = nextQuery;
    onquery?.(nextQuery);
  }

  // Typing starts over from the default row.
  function search(text: string): void {
    markedKey = undefined;
    markedAt = -1;
    if (remote && text.trim() !== query.trim()) {
      if (staleRows !== rows) answeredQuery = query.trim();
      staleRows = text.trim() === answeredQuery ? undefined : rows;
    }
    updateQuery(text);
  }

  async function openDropdown(initialQuery = "") {
    if (disabled) return;
    endKeyPress();
    search(initialQuery);
    openLabel = shownText;
    openWasCustom = isCustom;
    open = true;
    // The trigger button hides as the input mounts over it; focus briefly
    // lands on <body> and would fire focusout on the container. Suppress
    // dismissal until we've handed focus to the input.
    opening = true;
    await tick();
    positionPanel();
    inputEl?.focus();
    opening = false;
    scrollToMarked();
  }

  // `refocus` moves focus back to the (re-shown) trigger — pass it whenever
  // the close is keyboard-driven (Escape, Enter-select), where unmounting the
  // input would otherwise drop focus on <body>. Focusout-driven closes must
  // NOT refocus: the user is deliberately leaving.
  async function closeDropdown(refocus = false) {
    open = false;
    openLabel = undefined;
    openWasCustom = undefined;
    inputStyle = "";
    rowsWidth = 0;
    staleRows = undefined;
    updateQuery("");
    // Invalidate in-flight selections: a slow onselect from this (or an
    // earlier) open instance must not close a menu the user reopens later.
    selectSeq += 1;
    if (refocus) {
      await tick();
      triggerEl?.focus();
    }
  }

  function handleTriggerKeydown(event: KeyboardEvent): void {
    if (isComposingKey(event)) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      void openDropdown();
      return;
    }
    if (
      event.key.length !== 1 ||
      event.key === " " ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    )
      return;
    event.preventDefault();
    event.stopPropagation();
    void openDropdown(event.key);
  }

  // Wires a caller's button the way MenuTrigger's `child` attachment does: it
  // adds the popup ARIA state, click and type-to-search handling, and
  // `kit-control-states`, and restores the button's own values on detach.
  const triggerAttachment: Attachment<HTMLButtonElement> = (node) => {
    const attributes = ["type", "aria-haspopup", "aria-expanded", "aria-controls"];
    const previousAttributes = new Map(
      attributes.map((name) => [name, node.getAttribute(name)] as const),
    );
    const wasDisabled = node.disabled;
    const hadControlStates = node.classList.contains("kit-control-states");
    // IconButton's ariaDisabled guards only its own onclick, not these
    // listeners.
    const unavailable = () => node.getAttribute("aria-disabled") === "true";
    // Safari and Firefox on macOS do not focus a pressed button, so the
    // input's blur would close the list before the click reopened it. Keep
    // focus in the input until the click closes the list.
    const mousedown = (event: MouseEvent) => {
      if (open) event.preventDefault();
    };
    const toggle = () => {
      if (open) void closeDropdown(true);
      else if (!unavailable()) void openDropdown();
    };
    const keydown = (event: KeyboardEvent) => {
      // Shift+Tab from the input lands here with the list still open.
      if (open && handleEscape(event)) return;
      if (unavailable()) return;
      handleTriggerKeydown(event);
    };

    triggerEl = node;
    node.classList.add("kit-control-states");
    node.addEventListener("mousedown", mousedown);
    node.addEventListener("click", toggle);
    node.addEventListener("keydown", keydown);

    $effect(() => {
      node.type = "button";
      node.setAttribute("aria-haspopup", grouped ? "tree" : "listbox");
      node.setAttribute("aria-expanded", String(open));
      if (open && listShown) node.setAttribute("aria-controls", listId);
      else node.removeAttribute("aria-controls");
      node.disabled = disabled;
    });

    return () => {
      node.removeEventListener("mousedown", mousedown);
      node.removeEventListener("click", toggle);
      node.removeEventListener("keydown", keydown);
      if (triggerEl === node) triggerEl = undefined;
      node.disabled = wasDisabled;
      if (!hadControlStates) node.classList.remove("kit-control-states");
      for (const [name, value] of previousAttributes) {
        if (value === null) node.removeAttribute(name);
        else node.setAttribute(name, value);
      }
    };
  };

  // Orders concurrent async onselect calls: only the latest attempt may close
  // the list, so a slow earlier selection resolving after a later veto/error
  // can't hide the caller's error state or interrupt a new search, and none
  // may outlive the open instance it started in.
  let selectSeq = 0;

  async function select(name: string) {
    const seq = ++selectSeq;
    const option = choicesByName.get(name);
    const selectedLabel = option?.displayLabel ?? option?.label;
    const selectedLabelVersion = ++labelSeq;
    try {
      const vetoed = (await onselect(name)) === false;
      if (!vetoed) {
        if (remote && selectedLabel !== undefined) {
          cacheSelectedLabel(name, selectedLabel, selectedLabelVersion);
        }
        // A multiple choice leaves the list open for the next one.
        if (seq === selectSeq && !multiple) void closeDropdown(true);
      }
    } catch {
      // Keep the list open so the caller can surface its own error state
      // (e.g. the `error` prop) without losing the attempted value.
    }
  }

  // The pointer marks a row when it moves, not when it enters one: rows that
  // appear or scroll under a resting pointer are not pointed at.
  function markRow(index: number): void {
    markedKey = keyAt(index);
    markedAt = index;
    markDrawn = true;
  }

  function scrollToMarked(): void {
    document.getElementById(`${listId}-row-${activeIndex}`)?.scrollIntoView?.({ block: "nearest" });
    if (bodyEl && customValue !== "" && activeIndex === customOffset)
      batches.hold(bodyEl.scrollTop);
    else batches.release();
  }

  async function moveMark(index: number): Promise<void> {
    if (rowCount === 0) return;
    markRow(Math.max(0, Math.min(index, rowCount - 1)));
    // The row may not be rendered yet.
    await tick();
    scrollToMarked();
  }

  function toggleExpand(option: TypeaheadOption) {
    expansionOverrides[option.name] = !isExpanded(option);
    markRow(indexOfKey(optionKey(option.name)));
  }

  function activateRow(row: Row) {
    if (row.group) toggleExpand(row.option);
    else void select(row.option.name);
  }

  // Enter commits exactly the row aria-activedescendant names — never a
  // different value than what a screen reader announced as active.
  function selectHighlighted() {
    if (activeIndex === -1) return;
    endKeyPress();
    if (allowClear && activeIndex === 0) {
      void select("");
      return;
    }
    if (customValue !== "" && activeIndex === customOffset) {
      void select(customValue);
      return;
    }
    const row = rows[activeIndex - clearOffset];
    if (row) activateRow(row);
  }

  // Escape must close the typeahead from any focused descendant — the input
  // or a header snippet control — without also closing a parent overlay.
  // Attached to both the input and the panel (the header lives in the panel,
  // which is a DOM sibling of the input). Skips events a descendant already
  // consumed, e.g. a header SearchInput clearing its own text. An Escape
  // that cancels an input method's composition keeps the list open, and
  // still stops here so it cannot close a parent overlay instead.
  function handleEscape(e: KeyboardEvent): boolean {
    if (e.key !== "Escape" || e.defaultPrevented) return false;
    e.stopPropagation();
    if (isComposingKey(e)) return true;
    e.preventDefault();
    void closeDropdown(true);
    return true;
  }

  function handleKeydown(e: KeyboardEvent) {
    if (handleEscape(e)) return;
    // Enter and the arrows belong to an input method while it composes.
    if (isComposingKey(e)) return;
    // A loading status row stands in for the options, so there is nothing to
    // navigate to or select — keep selection/navigation keys inert (Enter
    // would otherwise submit an enclosing form) but let editing keys reach
    // the input. An error row does NOT stand in: the options stay selectable
    // so the user can immediately retry (which is where callers clear the
    // caller-owned `error`).
    if (loading) {
      if (e.key === "Enter" || e.key === "ArrowDown" || e.key === "ArrowUp") e.preventDefault();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      void moveMark(activeIndex !== -1 ? activeIndex + 1 : markedKey === undefined ? 0 : markedAt);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      void moveMark(
        (activeIndex !== -1 ? activeIndex : markedKey === undefined ? 1 : markedAt) - 1,
      );
    } else if (e.key === "ArrowRight" && grouped && filterQuery === "") {
      const row = rows[activeIndex - clearOffset];
      if (row?.group && !row.expanded) {
        e.preventDefault();
        toggleExpand(row.option);
      }
    } else if (e.key === "ArrowLeft" && grouped && filterQuery === "") {
      const idx = activeIndex - clearOffset;
      const row = rows[idx];
      if (!row) return;
      if (row.group && row.expanded) {
        e.preventDefault();
        toggleExpand(row.option);
      } else if (row.depth > 0) {
        // On a leaf (or an already-collapsed group), move to the parent:
        // the nearest preceding row at a shallower depth.
        e.preventDefault();
        for (let i = idx - 1; i >= 0; i -= 1) {
          if (rows[i]!.depth < row.depth) {
            void moveMark(i + clearOffset);
            break;
          }
        }
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      selectHighlighted();
    }
  }

  // focusout bubbles (blur does not), so one handler on the container catches
  // focus leaving the input *or* a focusable header control. Without it, a
  // keyboard user could tab from the input into a header button and then out
  // of the component, leaving the panel stuck open.
  function handleFocusOut(e: FocusEvent) {
    if (!open || opening) return;
    const related = e.relatedTarget as Node | null;
    if (containerEl && related && containerEl.contains(related)) return;
    // Switching to another window or tab leaves the search as it was.
    if (!document.hasFocus()) return;
    closeDropdown();
  }

  // Keeps focus in the input while the pointer uses the list. A press on the
  // input itself, which sits in the popover under a caller's trigger, still
  // places the caret.
  function preventBlur(e: MouseEvent) {
    if (e.target === inputEl) return;
    e.preventDefault();
  }
</script>

{#snippet segments(text: string)}
  {#each highlightSegments(text, query.trim()) as seg, segIndex (segIndex)}
    {#if seg.match}<mark class="kit-typeahead__match">{seg.text}</mark>{:else}{seg.text}{/if}
  {/each}
{/snippet}

<!-- aria-selected carries the state; the mark only shows it. -->
{#snippet check(chosen: boolean)}
  <span class="kit-typeahead__check" aria-hidden="true">
    {#if chosen}<CheckIcon size="12" strokeWidth="2.2" />{/if}
  </span>
{/snippet}

{#snippet searchInput()}
  <input
    {...inputAttributes}
    bind:this={inputEl}
    class="kit-typeahead__input"
    class:kit-typeahead__input--over-trigger={!trigger}
    class:kit-typeahead__input--placed={inputStyle !== ""}
    style={inputStyle ? `${inputAttributes.style ?? ""}; ${inputStyle}` : inputAttributes.style}
    type="text"
    role="combobox"
    value={query}
    oninput={(event) => search(event.currentTarget.value)}
    onkeydown={handleKeydown}
    {placeholder}
    {disabled}
    aria-label={placeholder}
    aria-expanded={listShown}
    aria-controls={listShown ? listId : undefined}
    aria-haspopup={grouped ? "tree" : "listbox"}
    aria-autocomplete="list"
    aria-activedescendant={
      listShown && activeIndex !== -1 ? `${listId}-row-${activeIndex}` : undefined
    }
    aria-describedby={ariaDescribedby ?? inputAttributes["aria-describedby"]}
    autocomplete="off"
    data-1p-ignore="true"
    data-bwignore="true"
    data-lpignore="true"
    data-form-type="other"
  />
{/snippet}

<div
  class="kit-typeahead"
  class:kit-typeahead--custom-trigger={trigger !== undefined}
  bind:this={containerEl}
  onfocusout={handleFocusOut}
>
  {#if trigger}
    {@render trigger({ attachment: triggerAttachment })}
  {:else}
    <!-- Stays laid out while open, hidden behind the search input, so the
         control keeps the closed trigger's size and nothing beside it moves. -->
    <button
      bind:this={triggerEl}
      class="kit-typeahead__trigger kit-control-states"
      class:kit-typeahead__trigger--holding={open}
      class:kit-typeahead__trigger--picked={filterChip && picked}
      type="button"
      onclick={() => void openDropdown()}
      onkeydown={handleTriggerKeydown}
      {title}
      {disabled}
      aria-label={triggerName}
      aria-describedby={ariaDescribedby}
    >
      <span class="kit-typeahead__value">
        <span
          class="kit-typeahead__value-text"
          class:kit-typeahead__value-text--check={multiple}
          class:kit-typeahead__value-text--icon={icon}
        >
          <span class="kit-typeahead__shown">
            {#if icon && (!filterChip || picked)}
              <span class="kit-typeahead__icon" aria-hidden="true">
                {#if selectedOption}{@render icon(selectedOption)}{/if}
              </span>
            {/if}
            <span bind:this={labelEl} class="kit-typeahead__value-label">{triggerLabel}</span>
          </span>
          {#each sizers as [key, sizer] (key)}
            <span
              class="kit-typeahead__sizer"
              class:kit-typeahead__sizer--row={sizer.row}
              class:kit-typeahead__sizer--group={sizer.row?.group}
              class:kit-typeahead__sizer--nested={sizer.row && sizer.row.depth > 0}
              style:--typeahead-depth={sizer.row?.depth}
              aria-hidden="true"
            >
              {sizer.label}{#if sizer.meta}
                <span class="kit-typeahead__sizer-meta">
                  {sizer.meta}
                </span>
              {/if}
            </span>
          {/each}
          {#if longList}
            <!-- Empty, out-of-flow copies of a row and a group row, whose
                 computed fonts and spacing measure a long list's rows. -->
            <span
              bind:this={rowProbe}
              class="kit-typeahead__sizer kit-typeahead__sizer--row kit-typeahead__sizer-probe"
              aria-hidden="true"
            >
              0<span class="kit-typeahead__sizer-meta">0</span>
            </span>
            <span
              bind:this={groupProbe}
              class="kit-typeahead__sizer kit-typeahead__sizer--row kit-typeahead__sizer--group kit-typeahead__sizer-probe"
              aria-hidden="true"
            >
              0<span class="kit-typeahead__sizer-meta">0</span>
            </span>
          {/if}
        </span>
      </span>
      <ChevronDownIcon
        class="kit-typeahead__chevron"
        size="12"
        strokeWidth="2"
        aria-hidden="true"
      />
    </button>
  {/if}
  {#if open}
    {#if !trigger}{@render searchInput()}{/if}
    <div
      class="kit-typeahead__panel kit-popover-card"
      style={panelStyle}
      bind:this={panelEl}
      onmousedown={preventBlur}
      onkeydown={(e) => void handleEscape(e)}
      role="presentation"
    >
      {#if trigger}
        <div class="kit-typeahead__search">{@render searchInput()}</div>
      {/if}
      {#if header}
        <div class="kit-typeahead__header">{@render header()}</div>
      {/if}
      <!-- Messages sit outside the listbox but scroll with it, so a long error
           can't push the panel past its height cap and hide the options. -->
      <div
        bind:this={bodyEl}
        class="kit-typeahead__body"
        onscroll={(event) => batches.scrolled(event.currentTarget.scrollTop)}
        {@attach scrollFade}
        {@attach overlayScrollbars({ axis: "both", host: panelEl })}
      >
        {#if loading}
          <div class="kit-typeahead__status">{loadingLabel}</div>
        {:else if error}
          <!-- Above (not instead of) the options: the user must be able to
             retry, since callers clear `error` on the next onselect.
             role="alert" announces the veto to screen readers. -->
          <div class="kit-typeahead__status kit-typeahead__status--error" role="alert">
            {error}
          </div>
        {/if}
        {#if listShown}
          <ul
            class="kit-typeahead__list"
            id={listId}
            role={grouped ? "tree" : "listbox"}
            aria-label={placeholder}
            aria-multiselectable={multiple || undefined}
          >
            {#if allowClear}
              <li
                class="kit-typeahead__option"
                class:highlighted={activeIndex === 0}
                class:selected={nothingChosen}
                id={`${listId}-row-0`}
                role={grouped ? "treeitem" : "option"}
                aria-selected={nothingChosen}
                aria-level={grouped ? 1 : undefined}
                aria-posinset={grouped || numbered ? 1 : undefined}
                aria-setsize={grouped ? rootTreeSize : numbered ? rowCount : undefined}
                onmousedown={(event) => choosesOption(event) && void select("")}
                onclick={(event) => choosesOption(event) && void select("")}
                onpointermove={() => markRow(0)}
              >
                {#if multiple}{@render check(nothingChosen)}{/if}
                {#if icon}<span class="kit-typeahead__icon" aria-hidden="true"></span>{/if}
                <span class="kit-typeahead__option-label">{clearLabel}</span>
              </li>
            {/if}
            {#each renderedRows as row, i (row.option.name)}
              {@const selected = !row.group && chosen.has(row.option.name)}
              <li
                class="kit-typeahead__option"
                class:kit-typeahead__option--group={row.group}
                class:kit-typeahead__option--root-group={row.group && row.depth === 0}
                class:kit-typeahead__option--nested={row.depth > 0}
                class:highlighted={highlighted[i + clearOffset]}
                class:selected
                id={`${listId}-row-${i + clearOffset}`}
                role={grouped ? "treeitem" : "option"}
                aria-selected={row.group ? undefined : selected}
                aria-expanded={row.group ? row.expanded : undefined}
                aria-level={grouped ? row.depth + 1 : undefined}
                aria-posinset={
                  grouped
                    ? row.posInSet + (row.depth === 0 ? clearOffset : 0)
                    : numbered
                      ? i + clearOffset + 1
                      : undefined
                }
                aria-setsize={
                  grouped
                    ? row.depth === 0
                      ? rootTreeSize
                      : row.setSize
                    : numbered
                      ? rowCount
                      : undefined
                }
                style:--typeahead-depth={row.depth}
                onmousedown={(event) => choosesOption(event) && activateRow(row)}
                onclick={(event) => choosesOption(event) && activateRow(row)}
                onpointermove={() => markRow(i + clearOffset)}
              >
                {#if row.group}
                  <ChevronRightIcon
                    class="kit-typeahead__group-chevron{row.expanded
                      ? ' kit-typeahead__group-chevron--open'
                      : ''}"
                    size="12"
                    strokeWidth="2"
                    aria-hidden="true"
                  />
                {/if}
                {#if multiple && !row.group}{@render check(selected)}{/if}
                {#if icon}
                  <span class="kit-typeahead__icon" aria-hidden="true">
                    {@render icon(row.option)}
                  </span>
                {/if}
                <span class="kit-typeahead__option-label">
                  {@render segments(row.option.label)}
                </span>
                {#if row.option.meta}
                  <span class="kit-typeahead__option-meta">
                    {@render segments(row.option.meta)}
                  </span>
                {/if}
              </li>
            {/each}
            {#if customValue !== ""}
              <li
                class="kit-typeahead__option"
                class:highlighted={activeIndex === customOffset}
                class:selected={chosen.has(customValue)}
                id={`${listId}-row-${customOffset}`}
                role={grouped ? "treeitem" : "option"}
                aria-selected={chosen.has(customValue)}
                aria-level={grouped ? 1 : undefined}
                aria-posinset={grouped ? rootTreeSize : numbered ? rowCount : undefined}
                aria-setsize={grouped ? rootTreeSize : numbered ? rowCount : undefined}
                onmousedown={(event) => choosesOption(event) && void select(customValue)}
                onclick={(event) => choosesOption(event) && void select(customValue)}
                onpointermove={() => markRow(customOffset)}
              >
                {#if multiple}{@render check(chosen.has(customValue))}{/if}
                {#if icon}<span class="kit-typeahead__icon" aria-hidden="true"></span>{/if}
                <span class="kit-typeahead__option-label">
                  {customLabel.replace("{query}", customValue)}
                </span>
              </li>
            {/if}
          </ul>
          {#if renderedRows.length < rows.length && batches.growsAtEnd}
            <!-- Keyed, so a batch that leaves the end in view asks again. -->
            {#key batches.drawn}
              <div {@attach (node) => watchListEnd(node, () => batches.grow())}></div>
            {/key}
          {/if}
        {/if}
        {#if !loading && rows.length === 0 && customValue === ""}
          <div class="kit-typeahead__empty">{emptyLabel}</div>
        {/if}
      </div>
    </div>
  {/if}
</div>

<style>
  .kit-typeahead {
    position: relative;
    min-width: min(100%, var(--typeahead-min-width, 180px));
    max-width: var(--typeahead-max-width, 300px);
  }

  .kit-typeahead__trigger {
    height: var(--typeahead-control-height, var(--kit-control-height, var(--control-height)));
    width: 100%;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: 4px;
    padding: var(--typeahead-control-padding, 0 8px);
    background: var(--bg-raised, var(--bg-inset));
    border: var(--border-width) solid var(--edge-field, var(--border-control));
    box-shadow: var(--shadow-raised, none);
    border-radius: var(--radius-sm);
    font-family: inherit;
    font-size: var(--typeahead-control-font-size, var(--font-size-xs));
    color: var(--text-secondary);
    cursor: pointer;
    transition:
      border-color var(--transition-fast) var(--transition-ease, ease),
      box-shadow var(--transition-fast) var(--transition-ease, ease);
    text-align: left;
  }

  .kit-typeahead__trigger:hover {
    border-color: var(--border-default);
  }

  .kit-typeahead__trigger:focus {
    outline: none;
    border-color: var(--accent-blue);
  }

  /* A press only: while open, the input covers the trigger and sinks as a field. */
  .kit-typeahead__trigger:where(:active:not(:disabled)) {
    background: var(--bg-inset);
    box-shadow: var(--shadow-sunken, none);
  }

  /* Open: the trigger keeps its box so the control never resizes, but the
     search input covers it and it leaves the focus order and a11y tree. */
  .kit-typeahead__trigger--holding {
    visibility: hidden;
  }

  .kit-typeahead__trigger:disabled {
    opacity: var(--opacity-disabled);
    cursor: default;
  }

  /* A filter chip with a pick, in FilterDropdown's active colors. */
  .kit-typeahead__trigger.kit-typeahead__trigger--picked {
    color: var(--accent-blue);
    border-color: var(--accent-blue);
  }

  /* Its blue border can't also show focus. */
  .kit-typeahead__trigger.kit-typeahead__trigger--picked:focus-visible {
    outline: var(--focus-ring);
    outline-offset: 1px;
  }

  .kit-typeahead__value {
    flex: 1;
    min-width: 0;
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }

  .kit-typeahead__icon {
    width: var(--typeahead-icon-width, 16px);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: 0 0 auto;
  }

  /* One grid cell holds the shown value and the hidden sizers, so the column
     is as wide as the widest sizer; minmax(0, …) still lets a capped trigger
     ellipsize. The shown row adds no width of its own: it fills the column
     and clips, so a long value never widens the trigger. The cell
     grows into free chip space, so a minimum width gives the label room. */
  .kit-typeahead__value-text {
    display: grid;
    grid-template-columns: minmax(0, auto);
    flex: 1 1 auto;
    min-width: 0;
  }

  .kit-typeahead__shown {
    grid-area: 1 / 1;
    width: 0;
    min-width: 100%;
    display: flex;
    align-items: center;
    gap: 4px;
    overflow: hidden;
  }

  .kit-typeahead__value-label {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .kit-typeahead__sizer {
    grid-area: 1 / 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* The sizers add a little slack so the longest label never sits tight
     against the chevron. aria-hidden keeps them out of the accessible name. */
  .kit-typeahead__sizer {
    height: 0;
    padding-inline-end: var(--space-2);
    visibility: hidden;
  }

  /* A row's meta follows its label after the row's gap. */
  .kit-typeahead__sizer-meta {
    margin-inline-start: 6px;
  }

  /* A row sizer takes the list row's type, and a deeper row's extra indent
     past the trigger's own padding, which matches a top-level row's. */
  .kit-typeahead__sizer--row {
    font-size: var(--font-size-xs);
  }

  .kit-typeahead__sizer--nested {
    --sizer-indent: calc(var(--space-7) + (var(--typeahead-depth) - 1) * var(--space-6) - 8px);
  }

  /* A group row adds its chevron and gap before a bolder label. */
  .kit-typeahead__sizer--group {
    font-weight: var(--font-weight-semibold, 600);
  }

  .kit-typeahead__sizer--group::after {
    content: "";
    display: inline-block;
    width: calc(12px + var(--space-2));
  }

  .kit-typeahead__sizer--group .kit-typeahead__sizer-meta {
    margin-inline-start: var(--space-2);
  }

  /* The icon column sits in the shown row, so each sizer reserves it. */
  .kit-typeahead__value-text--icon .kit-typeahead__sizer {
    --sizer-icon: calc(var(--typeahead-icon-width, 16px) + 4px);
  }

  .kit-typeahead__sizer {
    padding-inline-start: calc(var(--sizer-icon, 0px) + var(--sizer-indent, 0px));
  }

  .kit-typeahead__sizer-probe {
    position: absolute;
  }

  /* A multiple-choice row also carries the check column and its gap, so the
     chip, and the list at its width, keeps room for them. */
  .kit-typeahead__value-text--check .kit-typeahead__sizer {
    padding-inline-end: calc(var(--space-2) + 12px + 6px);
  }

  :global(.kit-typeahead__chevron) {
    flex-shrink: 0;
    opacity: 0.72;
  }

  .kit-typeahead__input {
    height: var(--typeahead-control-height, var(--kit-control-height, var(--control-height)));
    width: 100%;
    padding: var(--typeahead-control-padding, 0 8px);
    background: var(--bg-inset);
    border: var(--border-width) solid var(--accent-blue);
    box-shadow: var(--shadow-sunken, none);
    border-radius: var(--radius-sm);
    font-family: inherit;
    font-size: var(--typeahead-control-font-size, var(--font-size-xs));
    color: var(--text-primary);
    outline: none;
    box-sizing: border-box;
  }

  .kit-typeahead__input--over-trigger {
    position: absolute;
    inset: 0;
    height: 100%;
  }

  /* A filter chip's input is fixed over the chip, beside its list, so a wider
     one moves nothing and no overflow-hidden ancestor clips it. */
  .kit-typeahead__input--placed {
    position: fixed;
    inset: auto;
    z-index: var(--z-popover);
  }

  .kit-typeahead__input::placeholder {
    color: var(--text-muted);
  }

  .kit-typeahead__panel {
    position: fixed;
    box-sizing: border-box;
    /* Never wider than the viewport minus the popover edge gaps, so the
       positioning clamp can always keep the list on screen. positionPanel
       sets the limit in scale-corrected pixels; 100vw covers first paint. */
    min-width: min(
      var(--typeahead-panel-min-width, 0px),
      var(--kit-typeahead-width-limit, calc(100vw - 16px))
    );
    display: flex;
    flex-direction: column;
    max-height: 50vh;
    z-index: var(--z-popover);
    padding: 2px;
  }

  /* A caller's button sizes the component, and the list needs its own width. */
  .kit-typeahead--custom-trigger {
    display: inline-flex;
    min-width: 0;
    max-width: none;
  }

  .kit-typeahead--custom-trigger .kit-typeahead__panel {
    min-width: min(
      var(--typeahead-panel-min-width, 240px),
      var(--kit-typeahead-width-limit, calc(100vw - 16px))
    );
  }

  .kit-typeahead__search {
    flex-shrink: 0;
    padding: 2px;
    border-bottom: 1px solid var(--border-muted);
    margin-bottom: 2px;
  }

  .kit-typeahead__header {
    flex-shrink: 0;
    padding: 2px;
    border-bottom: 1px solid var(--border-muted);
    margin-bottom: 2px;
  }

  /* An overlay scrollbar draws over the row's trailing edge, so keep the
     meta text clear of it; a classic one gets its own gutter. */
  .kit-typeahead__body {
    min-height: 0;
    overflow-y: auto;
  }

  .kit-typeahead__list {
    list-style: none;
    padding: 0;
    margin: 0;
  }

  .kit-typeahead__option {
    position: relative;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 4px 8px;
    padding-left: calc(8px + var(--typeahead-depth, 0) * 14px);
    font-size: var(--font-size-xs);
    color: var(--text-secondary);
    cursor: pointer;
    border-radius: var(--radius-sm);
    white-space: nowrap;
  }

  .kit-typeahead__check {
    display: inline-flex;
    flex-shrink: 0;
    width: 12px;
  }

  .kit-typeahead__option-label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .kit-typeahead__option-meta {
    flex-shrink: 0;
    margin-left: auto;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .kit-typeahead__option--group {
    gap: var(--space-2);
    color: var(--text-primary);
    font-weight: var(--font-weight-semibold, 600);
  }

  .kit-typeahead__option--root-group {
    margin-top: var(--space-1);
    background-color: color-mix(in srgb, var(--bg-inset) 55%, transparent);
  }

  .kit-typeahead__option--nested {
    padding-left: calc(var(--space-7) + (var(--typeahead-depth) - 1) * var(--space-6));
  }

  :global(.kit-typeahead__group-chevron) {
    flex-shrink: 0;
    opacity: 0.72;
    transition: transform var(--transition-fast) var(--transition-ease, ease);
  }

  :global(.kit-typeahead__group-chevron--open) {
    transform: rotate(90deg);
  }

  .kit-typeahead__option.highlighted {
    background: var(--bg-surface-hover);
    color: var(--text-primary);
  }

  .kit-typeahead__option.selected {
    color: var(--accent-blue);
    font-weight: var(--font-weight-semibold, 600);
  }

  /* Primary ink on a light tint: accent-colored text on an accent tint
     can't reach AA (4.5:1) for option-sized text. */
  .kit-typeahead__match {
    background: color-mix(in srgb, var(--accent-blue) 22%, transparent);
    color: var(--text-primary);
    font-weight: var(--font-weight-semibold, 600);
    border-radius: var(--radius-sm);
  }

  .kit-typeahead__empty,
  .kit-typeahead__status {
    padding: 6px 8px;
    font-size: var(--font-size-xs);
    color: var(--text-secondary);
    font-style: italic;
  }

  .kit-typeahead__status--error {
    color: var(--accent-red);
    font-style: normal;
  }
</style>

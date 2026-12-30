import CommandPalette from "../../../src/lib/components/CommandPalette.svelte";
import Typeahead from "../../../src/lib/components/Typeahead.svelte";
import { mountReactive } from "./mount-reactive.svelte.js";

export type LongList = "palette" | "typeahead" | "typeahead with custom values";

const ACTIONS = ["down", "up", "point", "end", "nudge", "update"] as const;
type Action = (typeof ACTIONS)[number];

const named = (name: string, count: number) =>
  Array.from({ length: count }, (_, i) => `${name} ${i + 1}`);
const BASE = named("Option", 350);
// Pushes the second option to the start of a batch.
const UPDATED = [...named("Option new", 199), ...BASE];

const frame = () => new Promise(requestAnimationFrame);

/** Drives a real list through every sequence of three actions, each after a
 * fresh search, and returns what broke the rules a reader relies on. */
export async function checkLongList(kind: LongList, firstActions: number[]): Promise<string[]> {
  const host = document.createElement("div");
  document.body.replaceChildren(host);
  const custom = kind === "typeahead with custom values";
  const palette = kind === "palette";
  let labels = BASE;
  const props = () =>
    palette
      ? { commands: labels.map((label) => ({ id: label, label })) }
      : { options: labels.map((label) => ({ name: label, label })) };
  const { update } = palette
    ? mountReactive(CommandPalette, host, { open: true, commands: [], onrun() {} })
    : mountReactive(Typeahead, host, {
        options: [],
        fallbackLabel: "Any",
        placeholder: "Filter",
        allowCustom: custom,
        onselect() {},
      });
  update(props());
  await frame();
  host.querySelector<HTMLElement>(".kit-typeahead__trigger")?.click();
  await frame();

  const input = host.querySelector<HTMLInputElement>('[role="combobox"]')!;
  const scroller = host.querySelector<HTMLElement>(
    palette ? ".kit-command-palette__list" : ".kit-typeahead__body",
  )!;
  const allRows = () => Array.from(host.querySelectorAll<HTMLElement>('[role="option"]'));
  const drawnRows = () => (custom ? allRows().slice(0, -1) : allRows());
  const active = () =>
    document.getElementById(input.getAttribute("aria-activedescendant") ?? "none");
  const press = (key: string) =>
    input.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));

  // Rows load a frame after the end comes near, and may bring it near again.
  async function settle(): Promise<void> {
    for (let count = -1; count !== allRows().length;) {
      count = allRows().length;
      await frame();
      await frame();
    }
  }
  function inView(row: HTMLElement): boolean {
    const box = scroller.getBoundingClientRect();
    const { top, bottom } = row.getBoundingClientRect();
    return top >= box.top - 1 && bottom <= box.bottom + 1;
  }

  const act: Record<Action, () => void> = {
    down: () => press("ArrowDown"),
    up: () => press("ArrowUp"),
    point: () => drawnRows()[1]!.dispatchEvent(new PointerEvent("pointermove", { bubbles: true })),
    end: () => (scroller.scrollTop = scroller.scrollHeight),
    nudge: () => (scroller.scrollTop -= 20),
    update: () => {
      labels = labels === BASE ? UPDATED : BASE;
      update(props());
    },
  };

  const broken: string[] = [];
  let search = "";
  async function restart(): Promise<void> {
    labels = BASE;
    update(props());
    // Both match every option.
    search = search === "o" ? "op" : "o";
    input.value = search;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await settle();
  }

  // The row the reader highlighted last. If an update drops it, none is.
  let markedLabel = "";
  async function check(
    path: string,
    action: Action | undefined,
    before: HTMLElement[],
    top: number,
  ) {
    const fail = (rule: string) => broken.push(`${path}: ${rule}`);
    const rows = drawnRows();
    if (rows.some((row, i) => row.textContent?.trim() !== labels[i]))
      fail("the rows are not the start of the list");
    if (rows.length !== labels.length && rows.length % 100 !== 0) fail("part of a batch is drawn");
    if (!action) {
      if (rows.length !== 100) fail(`a new search drew ${rows.length} rows`);
    } else if (action === "update") {
      if (rows.length < Math.min(before.length, labels.length)) fail("an update shrank the list");
    } else if (before.some((row) => !row.isConnected)) {
      fail("a drawn row was taken away");
    }

    const marked = active();
    const moved = action === "down" || action === "up" || action === "point";
    const gone = !moved && !markedLabel.startsWith("Use ") && !labels.includes(markedLabel);
    if (marked) markedLabel = marked.textContent?.trim() ?? "";
    else if (!gone) fail("the highlighted row is not drawn");
    if (marked && (!action || action === "down" || action === "up") && !inView(marked))
      fail("the highlighted row is out of view");

    // At the end, more rows come, unless the list itself scrolled there.
    const readerScrolled =
      (action === "end" || action === "nudge") && Math.abs(scroller.scrollTop - top) > 0;
    const stuck = () =>
      readerScrolled &&
      drawnRows().length < labels.length &&
      scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop <
        scroller.clientHeight / 4;
    // A busy machine can report the scroll some frames late.
    for (let i = 0; i < 60 && stuck(); i += 1) await frame();
    if (stuck()) fail("the reader is at the end and no more rows came");
  }

  for (const first of firstActions)
    for (const second of ACTIONS)
      for (const third of ACTIONS) {
        await restart();
        await check("search", undefined, [], 0);
        let path = "search";
        for (const action of [ACTIONS[first]!, second, third]) {
          path += ` > ${action}`;
          const before = drawnRows();
          const top = scroller.scrollTop;
          act[action]();
          await settle();
          await check(path, action, before, top);
        }
      }
  return [...new Set(broken)];
}

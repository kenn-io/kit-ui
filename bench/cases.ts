import type { Page } from "@playwright/test";
import { dockCases } from "./cases-docks.ts";
import { pickerCases } from "./cases-pickers.ts";
import type { Bench } from "./main.js";

declare global {
  interface Window {
    bench: Bench;
  }
}

export interface BenchCase {
  name: string;
  /** What a person does to cause this work. */
  about: string;
  scenario: string;
  props?: Record<string, unknown>;
  /** Untimed steps after the scenario has rendered. */
  prepare?: (page: Page) => Promise<void>;
  /** The timed interaction; omitted to time the scenario's first render. */
  run?: (page: Page) => Promise<void>;
}

const settle = (page: Page) => page.evaluate(() => window.bench.settle());

/** Puts the pointer over a scroller and shows its scrollbars, untimed. */
const hover = (selector: string) => async (page: Page) => {
  await page
    .locator(selector)
    .first()
    .hover({ position: { x: 300, y: 300 } });
  await settle(page);
};

/** Real wheel input, one notch per frame, through the browser's own
 * scrolling. */
function wheel(notches: number, deltaY = 240) {
  return async (page: Page): Promise<void> => {
    for (let i = 0; i < notches; i += 1) {
      await page.mouse.wheel(0, deltaY);
      await page.evaluate(() => window.bench.settle(1));
    }
    await settle(page);
  };
}

function press(key: string, times: number) {
  return async (page: Page): Promise<void> => {
    for (let i = 0; i < times; i += 1) {
      await page.keyboard.press(key);
      await page.evaluate(() => window.bench.settle(1));
    }
    await settle(page);
  };
}

const frames = (name: string, times: number) => (page: Page) =>
  page.evaluate(([fn, n]) => window.bench.callEachFrame(fn, n), [name, times] as const);

const SCROLLER =
  "[data-test=scroller], [aria-label='Activity feed'], [aria-label='Changed file diffs']";

export const cases: BenchCase[] = [
  {
    name: "feed: open 1,000 events",
    about: "Opening Forge's activity feed",
    scenario: "ActivityFeed",
    props: { rows: 1000 },
  },
  {
    name: "feed: scroll 5,000 events",
    about: "Wheeling through a full activity feed",
    scenario: "ActivityFeed",
    props: { rows: 5000 },
    prepare: hover(SCROLLER),
    run: wheel(30),
  },
  {
    name: "feed: clock ticks, 5,000 events",
    about: "Relative times refresh while the feed is open",
    scenario: "ActivityFeed",
    props: { rows: 5000 },
    run: frames("tick", 10),
  },
  {
    name: "chat: open 200 messages",
    about: "Opening an agent chat with 400 scrolling output blocks",
    scenario: "Transcript",
  },
  {
    name: "chat: stream 60 chunks",
    about: "A reply streams into a long agent chat that follows it",
    scenario: "Transcript",
    run: frames("stream", 60),
  },
  {
    name: "chat: scroll",
    about: "Wheeling through a long agent chat",
    scenario: "Transcript",
    prepare: hover(SCROLLER),
    run: wheel(30),
  },
  {
    name: "log: stream 100 lines onto 5,000",
    about: "A job log streams into Forge's roborev log viewer",
    scenario: "JobLog",
    run: frames("append", 100),
  },
  {
    name: "log: scroll 5,000 lines",
    about: "Wheeling through a long job log",
    scenario: "JobLog",
    prepare: hover(SCROLLER),
    run: wheel(30),
  },
  {
    name: "diffs: open 300 files",
    about: "Opening a pull request's changed files",
    scenario: "DiffFiles",
  },
  {
    name: "diffs: move the pointer",
    about: "Moving the pointer across the changed files",
    scenario: "DiffFiles",
    run: async (page) => {
      for (let i = 0; i < 40; i += 1) {
        await page.mouse.move(200 + i * 10, 200 + (i % 20) * 20);
        await page.evaluate(() => window.bench.settle(1));
      }
      await settle(page);
    },
  },
  {
    name: "diffs: resize the window",
    about: "Resizing the window over 300 changed files",
    scenario: "DiffFiles",
    run: async (page) => {
      for (let i = 0; i < 8; i += 1) {
        await page.setViewportSize({ width: 1240 - i * 20, height: 800 });
        await settle(page);
      }
    },
  },
  {
    name: "diffs: scroll 5,000-line files",
    about: "Wheeling through large files in a pull request",
    scenario: "VirtualDiff",
    prepare: async (page) => {
      await page.locator("diffs-container").first().waitFor();
      await page.waitForTimeout(500);
      await hover(".kit-scrollbox__viewport")(page);
    },
    run: wheel(15, 600),
  },
  {
    name: "chat: stream 40 chunks of Markdown",
    about: "A 30 KB reply with code fences is still streaming",
    scenario: "StreamedReply",
    prepare: async (page) => {
      await page.locator("pre.shiki").last().waitFor();
      await page.waitForTimeout(200);
    },
    run: frames("stream", 40),
  },
  {
    name: "diffs: open a 400-block Markdown diff",
    about: "The rich preview of a long document's changes",
    scenario: "DocDiff",
  },
  {
    name: "list: open 20,000 measured rows",
    about: "Opening a long transcript in a VirtualList",
    scenario: "VirtualMessages",
  },
  {
    name: "list: scroll 20,000 measured rows",
    about: "Wheeling through a long transcript",
    scenario: "VirtualMessages",
    prepare: hover("[role=listbox]"),
    run: wheel(30),
  },
  {
    name: "list: hold ArrowDown",
    about: "Holding ArrowDown in a long transcript",
    scenario: "VirtualMessages",
    prepare: (page) => page.locator("[role=listbox]").focus(),
    run: press("ArrowDown", 40),
  },
  {
    name: "list: append 20 rows",
    about: "Messages arriving in a long transcript",
    scenario: "VirtualMessages",
    run: frames("append", 20),
  },
  {
    name: "table: open 20,000 rows",
    about: "Opening a mail or issue list",
    scenario: "VirtualTableRows",
  },
  {
    name: "table: scroll 20,000 measured rows",
    about: "Wheeling through a mail or issue list",
    scenario: "VirtualTableRows",
    prepare: hover(".kit-table-viewport"),
    run: wheel(30),
  },
  {
    name: "table: scroll 20,000 fixed rows",
    about: "Wheeling through a list whose rows are one line",
    scenario: "VirtualTableRows",
    props: { rowHeight: 34 },
    prepare: hover(".kit-table-viewport"),
    run: wheel(30),
  },
  {
    name: "table: hold ArrowDown",
    about: "Holding ArrowDown in a mail or issue list",
    scenario: "VirtualTableRows",
    prepare: (page) => page.getByRole("grid").focus(),
    run: press("ArrowDown", 40),
  },
  ...pickerCases,
  ...dockCases,
];

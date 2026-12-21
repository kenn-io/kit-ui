// The page the benchmark runner drives. `?scenario=<name>` picks a component
// from scenarios/; `mount()` renders it, so the runner can time the render.
import "@kenn-io/kit-ui/theme.css";
import "@kenn-io/kit-ui/themes.css";
import "./bench.css";
import { flushSync, mount, unmount, type Component } from "svelte";

type Actions = Record<string, (...args: unknown[]) => unknown>;

const scenarios = import.meta.glob<{ default: Component<Record<string, unknown>> }>(
  "./scenarios/*.svelte",
);
const params = new URLSearchParams(location.search);
const { default: Scenario } = await scenarios[`./scenarios/${params.get("scenario")}.svelte`]!();
const props = JSON.parse(params.get("props") ?? "{}") as Record<string, unknown>;

let app: Actions | undefined;

// Two animation frames, then a task: everything an action caused has been
// laid out and painted, and observers have reported.
const settle = (frames = 2): Promise<void> =>
  new Promise((resolve) => {
    const next = (left: number): void => {
      if (left === 0) setTimeout(resolve, 0);
      else requestAnimationFrame(() => next(left - 1));
    };
    next(frames);
  });

let longest = 0;
const noteTasks = (tasks: PerformanceEntryList): void => {
  for (const { duration } of tasks) longest = Math.max(longest, duration);
};
const tasks = new PerformanceObserver((list) => noteTasks(list.getEntries()));

const bench = {
  settle,
  watchTasks(): void {
    tasks.observe({ entryTypes: ["longtask"] });
  },
  async longestTask(): Promise<number> {
    await settle();
    noteTasks(tasks.takeRecords());
    return longest;
  },
  mount(): Promise<void> {
    app = mount(Scenario, { target: document.getElementById("app")!, props }) as Actions;
    flushSync();
    return settle(4);
  },
  async unmount(): Promise<void> {
    if (app) await unmount(app);
    app = undefined;
    return settle();
  },
  /** Calls a function the scenario exports. */
  call(name: string, ...args: unknown[]): Promise<void> {
    app![name]!(...args);
    flushSync();
    return settle();
  },
  /** Calls a function the scenario exports once per frame, as a stream or a
   * ticking clock does. */
  async callEachFrame(name: string, times: number): Promise<void> {
    for (let i = 0; i < times; i += 1) {
      app![name]!(i);
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    return settle();
  },
};

export type Bench = typeof bench;
Object.assign(window, { bench });

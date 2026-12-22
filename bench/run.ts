// Benchmarks kit-ui in real browsers. See docs/benchmarks.md.
//
//   bun run bench                          measure this checkout
//   bun run bench --baseline origin/main   compare it with another commit
//   bun run bench --only "table|list" --runs 9
import { execFile, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, promisify } from "node:util";
import {
  chromium,
  firefox,
  webkit,
  type Browser,
  type CDPSession,
  type Page,
} from "@playwright/test";
import { cases, type BenchCase } from "./cases.ts";
import { serve } from "./serve.ts";
import { warmUp } from "./warm-up.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "output/bench");
const { values: args } = parseArgs({
  options: {
    baseline: { type: "string" },
    only: { type: "string" },
    runs: { type: "string", default: "5" },
    throttle: { type: "string", default: "1" },
    browser: { type: "string", default: "chromium,firefox,webkit" },
    json: { type: "string" },
    "skip-build": { type: "boolean", default: false },
  },
});
const runs = Number(args.runs);

const ENGINES = { chromium, firefox, webkit };
type Engine = keyof typeof ENGINES;
const engines = args.browser.split(",").map((name) => {
  if (!Object.hasOwn(ENGINES, name)) throw new Error(`No browser named "${name}"`);
  return name as Engine;
});

/** Main-thread milliseconds, except the counts. */
interface Sample {
  total: number;
  longest: number;
  /** From Chromium's counters, so missing in the other browsers. */
  script?: number;
  layout?: number;
  style?: number;
  layouts?: number;
}

// Copies a commit's library source here, where it resolves this checkout's
// node_modules.
function checkout(ref: string): string {
  const sha = execFileSync("git", ["rev-parse", `${ref}^{commit}`], { cwd: root })
    .toString()
    .trim();
  const dir = path.join(out, `source-${sha.slice(0, 12)}`);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
    const tar = execFileSync("git", ["archive", sha, "src/lib", "package.json"], {
      cwd: root,
      maxBuffer: 1 << 28,
    });
    execFileSync("tar", ["-x", "-C", dir], { input: tar });
  }
  return dir;
}

async function build(lib: string, name: string): Promise<{ name: string; dir: string }> {
  const dir = path.join(out, `build-${name}`);
  if (args["skip-build"] && existsSync(dir)) return { name, dir };
  await promisify(execFile)(
    path.join(root, "node_modules/.bin/vp"),
    ["build", "-c", "bench/vite.config.ts"],
    {
      cwd: root,
      env: { ...process.env, KIT_BENCH_LIB: lib, KIT_BENCH_OUT: dir },
    },
  );
  return { name, dir };
}

async function metrics(cdp: CDPSession): Promise<Map<string, number>> {
  const { metrics: list } = await cdp.send("Performance.getMetrics");
  return new Map(list.map(({ name, value }) => [name, value]));
}

/** Chromium's own counters. Its longest task is 0 when none reached the 50 ms
 * it reports. */
async function count(page: Page, run: () => Promise<void>): Promise<Sample> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  await page.evaluate(() => window.bench.watchTasks());
  const before = await metrics(cdp);
  await run();
  const after = await metrics(cdp);
  const longest = await page.evaluate(() => window.bench.longestTask());
  const spent = (name: string) => (after.get(name) ?? 0) - (before.get(name) ?? 0);
  return {
    total: spent("TaskDuration") * 1000,
    longest,
    script: spent("ScriptDuration") * 1000,
    layout: spent("LayoutDuration") * 1000,
    style: spent("RecalcStyleDuration") * 1000,
    layouts: spent("LayoutCount"),
  };
}

async function timeBusy(page: Page, run: () => Promise<void>): Promise<Sample> {
  await page.evaluate(() => window.bench.watchBusy());
  await run();
  return page.evaluate(() => window.bench.busyTime());
}

async function measure(
  engine: Engine,
  browser: Browser,
  url: string,
  bench: BenchCase,
): Promise<Sample> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", ({ message }) => {
    // WebKit reports it when a resize callback waits for the next frame.
    if (!message.startsWith("ResizeObserver loop")) errors.push(message);
  });
  const query = new URLSearchParams({
    scenario: bench.scenario,
    props: JSON.stringify(bench.props ?? {}),
  });
  await page.goto(`${url}/?${query}`);
  await page.waitForFunction(() => "bench" in window);
  await warmUp(page);
  if (engine === "chromium") {
    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: Number(args.throttle) });
  }
  const mount = () => page.evaluate(() => window.bench.mount());
  if (bench.run) {
    await mount();
    await bench.prepare?.(page);
    await page.waitForTimeout(100);
  }
  await page.requestGC();
  const run = () => (bench.run ? bench.run(page) : mount());
  const sample = await (engine === "chromium" ? count(page, run) : timeBusy(page, run));
  await context.close();
  if (errors.length > 0) throw new Error(`${bench.name}: ${errors.join("; ")}`);
  return sample;
}

/** Medians, but the worst run for the longest task: a freeze in one run of
 * three is one a user meets, and a median hides it. */
function summarize(samples: Sample[]): Sample {
  const summary: Sample = { total: 0, longest: 0 };
  for (const key of Object.keys(samples[0]!) as (keyof Sample)[]) {
    const sorted = samples.map((sample) => sample[key]!).sort((a, b) => a - b);
    summary[key] = key === "longest" ? sorted.at(-1)! : sorted[Math.floor(sorted.length / 2)]!;
  }
  return summary;
}

const builds = await Promise.all([
  ...(args.baseline ? [build(checkout(args.baseline), "before")] : []),
  build(root, "after"),
]);

const only = new RegExp(args.only ?? "", "i");
const selected = cases.filter((bench) => only.test(bench.name));
const sites = await Promise.all(builds.map(async (b) => ({ ...b, ...(await serve(b.dir)) })));
const results: Record<string, Record<string, Record<string, Sample>>> = {};
const ms = (value: number) => value.toFixed(value < 10 ? 1 : 0);

const COLUMNS: [keyof Sample, string][] = [
  ["script", "Script"],
  ["layout", "Layout"],
  ["style", "Style"],
  ["layouts", "Layouts"],
  ["longest", "Longest task"],
];

async function compare(engine: Engine, browser: Browser): Promise<void> {
  const columns = COLUMNS.filter(([key]) => engine === "chromium" || key === "longest");
  const headings = [
    ...(args.baseline ? ["Before", "After", "Faster"] : ["Total"]),
    ...columns.map(([, heading]) => heading),
  ];
  console.log(`\n### ${engine} ${browser.version()}\n`);
  console.log(`| Case | ${headings.join(" | ")} |`);
  console.log(`| --- | ${headings.map(() => "---:").join(" | ")} |`);
  const medians: Record<string, Record<string, Sample>> = (results[engine] = {});
  for (const bench of selected) {
    const samples = new Map<string, Sample[]>(sites.map((site) => [site.name, []]));
    // The builds take turns, so a busy moment on the machine hits both.
    for (let i = 0; i < runs; i += 1) {
      for (const site of i % 2 ? [...sites].reverse() : sites) {
        samples.get(site.name)!.push(await measure(engine, browser, site.url, bench));
      }
    }
    const byBuild = Object.fromEntries([...samples].map(([name, list]) => [name, summarize(list)]));
    medians[bench.name] = byBuild;
    const { before, after } = byBuild as { before?: Sample; after: Sample };
    const cells = before
      ? [ms(before.total), ms(after.total), `${(before.total / after.total).toFixed(1)}x`]
      : [ms(after.total)];
    for (const [key] of columns) {
      cells.push(before ? `${ms(before[key]!)} → ${ms(after[key]!)}` : ms(after[key]!));
    }
    console.log(`| ${bench.name} | ${cells.join(" | ")} |`);
  }
}

try {
  // One browser at a time, so they do not slow each other down.
  for (const engine of engines) {
    const browser = await ENGINES[engine].launch();
    try {
      await compare(engine, browser);
    } finally {
      await browser.close();
    }
  }
} finally {
  for (const { server } of sites) server.close();
}
mkdirSync(out, { recursive: true });
writeFileSync(args.json ?? path.join(out, "results.json"), `${JSON.stringify(results, null, 2)}\n`);

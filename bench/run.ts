// Benchmarks kit-ui in a real Chromium. See docs/benchmarks.md.
//
//   bun run bench                          measure this checkout
//   bun run bench --baseline origin/main   compare it with another commit
//   bun run bench --only "table|list" --runs 9
import { execFile, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, promisify } from "node:util";
import { chromium, type Browser, type CDPSession } from "@playwright/test";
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
    json: { type: "string" },
    "skip-build": { type: "boolean", default: false },
  },
});
const runs = Number(args.runs);

/** Main-thread milliseconds, except the counts. */
interface Sample {
  total: number;
  script: number;
  layout: number;
  style: number;
  layouts: number;
  /** Longest single task; 0 when none reached the 50 ms the browser reports. */
  longest: number;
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

async function measure(browser: Browser, url: string, bench: BenchCase): Promise<Sample> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const query = new URLSearchParams({
    scenario: bench.scenario,
    props: JSON.stringify(bench.props ?? {}),
  });
  await page.goto(`${url}/?${query}`);
  await page.waitForFunction(() => "bench" in window);
  await warmUp(page);
  const cdp = await context.newCDPSession(page);
  await cdp.send("Performance.enable");
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: Number(args.throttle) });
  const mount = () => page.evaluate(() => window.bench.mount());
  if (bench.run) {
    await mount();
    await bench.prepare?.(page);
    await page.waitForTimeout(100);
  }
  await cdp.send("HeapProfiler.collectGarbage");
  await page.evaluate(() => window.bench.watchTasks());
  const before = await metrics(cdp);
  await (bench.run ? bench.run(page) : mount());
  const after = await metrics(cdp);
  const longest = await page.evaluate(() => window.bench.longestTask());
  await context.close();
  if (errors.length > 0) throw new Error(`${bench.name}: ${errors.join("; ")}`);
  const spent = (name: string) => (after.get(name) ?? 0) - (before.get(name) ?? 0);
  return {
    total: spent("TaskDuration") * 1000,
    script: spent("ScriptDuration") * 1000,
    layout: spent("LayoutDuration") * 1000,
    style: spent("RecalcStyleDuration") * 1000,
    layouts: spent("LayoutCount"),
    longest,
  };
}

/** Medians, but the worst run for the longest task: a freeze in one run of
 * three is one a user meets, and a median hides it. */
function summarize(samples: Sample[]): Sample {
  const middle = (key: keyof Sample): number => {
    const sorted = samples.map((sample) => sample[key]).sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)]!;
  };
  return {
    total: middle("total"),
    script: middle("script"),
    layout: middle("layout"),
    style: middle("style"),
    layouts: middle("layouts"),
    longest: Math.max(...samples.map((sample) => sample.longest)),
  };
}

const builds = await Promise.all([
  ...(args.baseline ? [build(checkout(args.baseline), "before")] : []),
  build(root, "after"),
]);

const only = new RegExp(args.only ?? "", "i");
const selected = cases.filter((bench) => only.test(bench.name));
const browser = await chromium.launch();
const sites = await Promise.all(builds.map(async (b) => ({ ...b, ...(await serve(b.dir)) })));
const results: Record<string, Record<string, Sample>> = {};
const ms = (value: number) => value.toFixed(value < 10 ? 1 : 0);

console.log(
  args.baseline
    ? "| Case | Before | After | Faster | Script | Layout | Style | Layouts | Longest task |\n| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |"
    : "| Case | Total | Script | Layout | Style | Layouts | Longest task |\n| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
);
try {
  for (const bench of selected) {
    const samples = new Map<string, Sample[]>(sites.map((site) => [site.name, []]));
    // The builds take turns, so a busy moment on the machine hits both.
    for (let i = 0; i < runs; i += 1) {
      for (const site of i % 2 ? [...sites].reverse() : sites) {
        samples.get(site.name)!.push(await measure(browser, site.url, bench));
      }
    }
    const medians = Object.fromEntries([...samples].map(([name, list]) => [name, summarize(list)]));
    results[bench.name] = medians;
    const { before, after } = medians as { before?: Sample; after: Sample };
    const pair = (key: keyof Sample) =>
      before ? `${ms(before[key])} → ${ms(after[key])}` : ms(after[key]);
    const cells = before
      ? [ms(before.total), ms(after.total), `${(before.total / after.total).toFixed(1)}x`]
      : [ms(after.total)];
    cells.push(pair("script"), pair("layout"), pair("style"), pair("layouts"), pair("longest"));
    console.log(`| ${bench.name} | ${cells.join(" | ")} |`);
  }
} finally {
  await browser.close();
  for (const { server } of sites) server.close();
}
mkdirSync(out, { recursive: true });
writeFileSync(args.json ?? path.join(out, "results.json"), `${JSON.stringify(results, null, 2)}\n`);

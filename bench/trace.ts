// Where one benchmark case spends the main thread. See docs/benchmarks.md.
//
//   bun bench/trace.ts "table: scroll 20,000 measured rows" [after|before]
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { cases } from "./cases.ts";
import { serve } from "./serve.ts";
import { warmUp } from "./warm-up.ts";

interface TraceEvent {
  name: string;
  ph: string;
  ts: number;
  dur?: number;
  tid: number;
  pid: number;
  args?: { name?: string; data?: { functionName?: string; url?: string } };
}

const [name, build = "after"] = process.argv.slice(2);
const bench = cases.find((item) => item.name === name);
if (!bench) throw new Error(`No case named "${name}"`);
const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../output/bench");
const { server, url } = await serve(path.join(out, `build-${build}`));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const query = new URLSearchParams({
  scenario: bench.scenario,
  props: JSON.stringify(bench.props ?? {}),
});
await page.goto(`${url}/?${query}`);
await page.waitForFunction(() => "bench" in window);
await warmUp(page);
const file = path.join(out, "trace.json");
const start = () =>
  browser.startTracing(page, {
    path: file,
    categories: [
      "devtools.timeline",
      "disabled-by-default-devtools.timeline",
      "toplevel",
      "blink",
      "cc",
      "blink.user_timing",
    ],
  });
const cdp = await page.context().newCDPSession(page);
await cdp.send("Profiler.enable");
await cdp.send("Profiler.setSamplingInterval", { interval: 100 });
if (bench.run) {
  await page.evaluate(() => window.bench.mount());
  await bench.prepare?.(page);
  await page.waitForTimeout(100);
}
await start();
await cdp.send("Profiler.start");
if (bench.run) await bench.run(page);
else await page.evaluate(() => window.bench.mount());
const { profile } = await cdp.send("Profiler.stop");
await browser.stopTracing();
await browser.close();
server.close();

const { traceEvents } = JSON.parse(readFileSync(file, "utf8")) as { traceEvents: TraceEvent[] };
const mains = traceEvents.filter(
  (event) => event.name === "thread_name" && event.args?.name === "CrRendererMain",
);
const complete = (tid: number, pid: number) =>
  traceEvents
    .filter((e) => e.ph === "X" && e.tid === tid && e.pid === pid)
    .sort((a, b) => a.ts - b.ts || (b.dur ?? 0) - (a.dur ?? 0));
const main = mains.map((e) => complete(e.tid, e.pid)).sort((a, b) => b.length - a.length)[0]!;

// Time in each kind of event, less the events nested in it.
const self = new Map<string, { ms: number; count: number }>();
const stack: { name: string; end: number }[] = [];
const add = (key: string, ms: number, count: number) => {
  const entry = self.get(key) ?? { ms: 0, count: 0 };
  entry.ms += ms;
  entry.count += count;
  self.set(key, entry);
};
for (const event of main) {
  const dur = event.dur ?? 0;
  while (stack.length > 0 && stack.at(-1)!.end <= event.ts) stack.pop();
  if (stack.length > 0) add(stack.at(-1)!.name, -dur / 1000, 0);
  add(event.name, dur / 1000, 1);
  stack.push({ name: event.name, end: event.ts + dur });
}
console.log("Main thread, self time");
for (const [key, { ms, count }] of [...self].sort((a, b) => b[1].ms - a[1].ms).slice(0, 18)) {
  console.log(`${ms.toFixed(1).padStart(8)} ms ${String(count).padStart(7)}  ${key}`);
}

const own = new Map<number, number>();
profile.samples?.forEach((id, i) => {
  own.set(id, (own.get(id) ?? 0) + (profile.timeDeltas?.[i] ?? 0) / 1000);
});
const functions = new Map<string, number>();
for (const node of profile.nodes) {
  const { functionName, lineNumber, columnNumber } = node.callFrame;
  const key = `${functionName || "(anonymous)"}:${lineNumber}:${columnNumber}`;
  functions.set(key, (functions.get(key) ?? 0) + (own.get(node.id) ?? 0));
}
console.log("\nScript, self time");
for (const [key, ms] of [...functions].sort((a, b) => b[1] - a[1]).slice(0, 14)) {
  console.log(`${ms.toFixed(1).padStart(8)} ms  ${key}`);
}

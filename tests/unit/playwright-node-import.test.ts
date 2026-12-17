import { afterAll, beforeAll, expect, test } from "bun:test";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import * as capture from "../../src/lib/playwright/capture.mjs";

// Playwright leaves files under node_modules to Node, and Node refuses to
// strip TypeScript there. Bun strips it anyway, so this runs plain `node`
// against a copy installed under node_modules, the way consumers load it.
const ROOT = path.resolve(import.meta.dir, "../..");
const pkg = JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8")) as {
  exports: Record<string, { default: string }>;
};
const entry = pkg.exports["./playwright"]?.default;

let consumer = "";

beforeAll(() => {
  if (!entry) throw new Error('package.json has no "./playwright" export');
  consumer = mkdtempSync(path.join(os.tmpdir(), "kit-ui-consumer-"));
  // A copy, not a symlink: Node resolves symlinks to their real path, which
  // would sit outside node_modules.
  const installed = path.join(consumer, "node_modules", "@kenn-io", "kit-ui");
  cpSync(path.join(ROOT, "package.json"), path.join(installed, "package.json"));
  cpSync(path.join(ROOT, entry), path.join(installed, entry));
});

afterAll(() => {
  if (consumer) rmSync(consumer, { recursive: true, force: true });
});

test("plain node loads every @kenn-io/kit-ui/playwright export from node_modules", () => {
  const script = [
    'const playwright = await import("@kenn-io/kit-ui/playwright");',
    "console.log(JSON.stringify(Object.keys(playwright).sort()));",
  ].join("\n");
  const result = Bun.spawnSync(["node", "--input-type=module", "--eval", script], {
    cwd: consumer,
  });
  const stderr = result.stderr.toString();
  expect(stderr).not.toContain("ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING");
  expect(result.exitCode).toBe(0);

  expect(JSON.parse(result.stdout.toString())).toEqual(Object.keys(capture).sort());
});

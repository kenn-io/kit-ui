#!/usr/bin/env node
/**
 * kit-ui-check — scan a project that consumes @kenn-io/kit-ui for hand-rolled
 * component equivalents, design-token violations, and layout/copy regressions.
 *
 * Usage:
 *   kit-ui-check [paths…] [options]        (paths default to config.paths or ./src)
 *
 * Options:
 *   --disable <rules>          comma-separated rule names to skip
 *   --rules <rules>            run only these comma-separated rules
 *   --config <path>            path to kit-ui-check.json (auto-discovered in cwd)
 *   --no-config                ignore any kit-ui-check.json in cwd
 *   --baseline <path>          path to kit-ui-baseline.json (auto-discovered in cwd)
 *   --no-baseline              ignore any kit-ui-baseline.json in cwd
 *   --strict                   forbid inline kit-ui-check-ignore comments
 *   --update-baseline          write current non-locked findings to kit-ui-baseline.json
 *   --check-ratchet <base-ref> fail if kit-ui-baseline.json added keys or increased counts vs <base-ref>
 *   --warn                     report findings but exit 0
 *   --json                     machine-readable output
 *   --list-rules               print rule names and exit
 */

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { parseFile } from "../checks/ast.mjs";
import {
  buildBaseline,
  checkBaselineRatchet,
  DEFAULT_BASELINE_FILE,
  discoverBaselinePath,
  findingFingerprint,
  loadBaseline,
  parseBaseline,
  reconcileBaseline,
  writeBaseline,
} from "../checks/baseline.mjs";
import { discoverConfigPath, isThemeFile, loadConfig, matchExemption } from "../checks/config.mjs";
import {
  ALL_AVAILABLE_RULES,
  ALL_RULES,
  checkSource,
  collectCssTokenDefinitions,
  LOCKDOWN_RULES,
  UNSUPPRESSIBLE_RULES,
} from "../checks/rules.mjs";

const SKIP_DIRS = new Set([
  "node_modules",
  "dist",
  "build",
  ".git",
  ".svelte-kit",
  "coverage",
  "test-results",
]);

function normalizePath(filePath) {
  return filePath.replaceAll("\\", "/").replace(/^\.\//, "");
}

function parseArgs(argv) {
  const opts = {
    paths: /** @type {string[]} */ ([]),
    rules: /** @type {string[] | null} */ (null),
    disable: /** @type {string[]} */ ([]),
    warn: false,
    json: false,
    strict: /** @type {boolean | null} */ (null),
    lockdown: /** @type {boolean | null} */ (null),
    configPath: /** @type {string | null} */ (null),
    noConfig: false,
    baselinePath: /** @type {string | null} */ (null),
    noBaseline: false,
    updateBaseline: false,
    checkRatchetRef: /** @type {string | null} */ (null),
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--warn") {
      opts.warn = true;
    } else if (arg === "--json") {
      opts.json = true;
    } else if (arg === "--strict") {
      opts.strict = true;
    } else if (arg === "--lockdown") {
      opts.lockdown = true;
    } else if (arg === "--no-config") {
      opts.noConfig = true;
    } else if (arg === "--no-baseline") {
      opts.noBaseline = true;
    } else if (arg === "--update-baseline") {
      opts.updateBaseline = true;
    } else if (arg === "--config") {
      opts.configPath = argv[++i] ?? null;
    } else if (arg === "--baseline") {
      opts.baselinePath = argv[++i] ?? null;
    } else if (arg === "--check-ratchet") {
      opts.checkRatchetRef = argv[++i] ?? null;
    } else if (arg === "--list-rules") {
      for (const name of Object.keys(ALL_AVAILABLE_RULES)) {
        console.log(name);
      }
      process.exit(0);
    } else if (arg === "--rules") {
      opts.rules = (argv[++i] ?? "").split(",").filter(Boolean);
    } else if (arg === "--disable") {
      opts.disable.push(...(argv[++i] ?? "").split(",").filter(Boolean));
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        "usage: kit-ui-check [paths…] [--rules a,b] [--disable a,b] [--config file] [--baseline file] [--strict] [--update-baseline] [--check-ratchet <ref>] [--warn] [--json]",
      );
      process.exit(0);
    } else {
      opts.paths.push(arg);
    }
  }
  return opts;
}

function* walk(path) {
  const stats = statSync(path);
  if (stats.isFile()) {
    yield path;
    return;
  }
  for (const entry of readdirSync(path, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      yield* walk(join(path, entry.name));
    } else if (/\.(svelte|css|ts|js|mjs)$/.test(entry.name)) {
      // Declarations and tests aren't app code; scanning them only produces
      // noise (test fixtures legitimately contain the flagged patterns).
      if (/\.(d\.ts|test\.[tj]s|spec\.[tj]s)$/.test(entry.name)) continue;
      yield join(path, entry.name);
    }
  }
}

function readGitFile(baseRef, repoRelPath) {
  try {
    return execFileSync("git", ["show", `${baseRef}:${repoRelPath}`], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (error) {
    const rawStderr = /** @type {{ stderr?: string | Buffer }} */ (error)?.stderr;
    const stderr =
      typeof rawStderr === "string"
        ? rawStderr
        : Buffer.isBuffer(rawStderr)
          ? rawStderr.toString("utf8")
          : "";
    if (stderr.includes("does not exist") || stderr.includes("exists on disk, but not in")) {
      return null;
    }
    throw new Error(
      `git show ${baseRef}:${repoRelPath} failed: ${stderr.trim() || (error instanceof Error ? error.message : "unknown error")}`,
    );
  }
}

function main() {
  const cwd = process.cwd();
  const opts = parseArgs(process.argv.slice(2));

  let config = null;
  if (!opts.noConfig) {
    const resolvedConfig = opts.configPath
      ? resolve(cwd, opts.configPath)
      : discoverConfigPath(cwd);
    if (resolvedConfig) {
      try {
        config = loadConfig(resolvedConfig, UNSUPPRESSIBLE_RULES);
      } catch (error) {
        console.error(error instanceof Error ? error.message : String(error));
        process.exit(2);
      }
    }
  }

  const strict = opts.strict ?? config?.strict ?? false;
  const lockdown = opts.lockdown ?? strict;
  const knownRules = new Set(Object.keys(ALL_AVAILABLE_RULES));

  let ruleNames =
    opts.rules ??
    (lockdown
      ? [...Object.keys(ALL_RULES), ...Object.keys(LOCKDOWN_RULES)]
      : Object.keys(ALL_RULES));
  const allDisabled = new Set([...(config?.disable ?? []), ...opts.disable]);
  const lockedDisabled = [...allDisabled].filter((r) => UNSUPPRESSIBLE_RULES.has(r));
  if (lockedDisabled.length > 0) {
    console.error(`cannot disable ${lockedDisabled.join(", ")}: kit-ui requires these checks`);
    process.exit(2);
  }
  ruleNames = ruleNames.filter((r) => !allDisabled.has(r));

  const unknown = ruleNames.filter((r) => !knownRules.has(r));
  if (unknown.length > 0) {
    console.error(`unknown rule(s): ${unknown.join(", ")} (see --list-rules)`);
    process.exit(2);
  }

  const scanPaths = opts.paths.length > 0 ? opts.paths : (config?.paths ?? ["src"]);
  const fileEntries = [];
  /** @type {Set<string>} */
  const definedTokens = new Set();

  for (const root of scanPaths) {
    for (const file of walk(root)) {
      const relFile = normalizePath(relative(cwd, file));
      const source = readFileSync(file, "utf8");
      fileEntries.push({ relFile, source });
      for (const token of collectCssTokenDefinitions(source)) definedTokens.add(token);
    }
  }

  const rawFindings = [];
  const scanned = fileEntries.length;

  for (const { relFile, source } of fileEntries) {
    const parsed = parseFile(source, relFile);
    const themeFile = isThemeFile(config, relFile);
    for (const finding of checkSource(source, relFile, ruleNames, {
      strict,
      lockdown,
      parsed,
      definedTokens,
      isThemeFile: themeFile,
    })) {
      const lineText = parsed.lines[finding.line - 1] ?? "";
      if (
        !UNSUPPRESSIBLE_RULES.has(finding.rule) &&
        matchExemption(config, relFile, finding.rule, lineText)
      ) {
        continue;
      }
      rawFindings.push({
        file: relFile,
        ...finding,
        fingerprint: findingFingerprint(finding, parsed.lines),
      });
    }
  }

  const resolvedBaselinePath = opts.noBaseline
    ? null
    : opts.baselinePath
      ? resolve(cwd, opts.baselinePath)
      : discoverBaselinePath(cwd);

  if (opts.updateBaseline) {
    const targetPath = resolvedBaselinePath ?? resolve(cwd, DEFAULT_BASELINE_FILE);
    const nextBaseline = buildBaseline(rawFindings, UNSUPPRESSIBLE_RULES);
    writeBaseline(targetPath, nextBaseline);
    const lockedFindings = rawFindings.filter((f) => UNSUPPRESSIBLE_RULES.has(f.rule));
    if (!opts.json) {
      console.log(
        `kit-ui-check: wrote ${nextBaseline.entries.length} baseline entry(ies) to ${relative(cwd, targetPath)} (${scanned} file(s) scanned)`,
      );
      for (const f of lockedFindings) {
        console.log(`${f.file}:${f.line}  [${f.rule}]  ${f.message}`);
      }
    } else {
      console.log(
        JSON.stringify(
          {
            scanned,
            baselineWritten: relative(cwd, targetPath),
            baselineEntries: nextBaseline.entries.length,
            findings: lockedFindings,
          },
          null,
          2,
        ),
      );
    }
    process.exitCode = lockedFindings.length > 0 && !opts.warn ? 1 : 0;
    return;
  }

  let activeFindings = rawFindings;
  let acceptedCount = 0;
  let staleEntries = [];
  let lockedEntries = [];
  let ratchetViolations = [];
  let currentBaseline = null;

  if (resolvedBaselinePath && existsSync(resolvedBaselinePath)) {
    try {
      currentBaseline = loadBaseline(resolvedBaselinePath);
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      process.exit(2);
    }
    const reconciled = reconcileBaseline(rawFindings, currentBaseline, UNSUPPRESSIBLE_RULES);
    activeFindings = reconciled.newFindings;
    acceptedCount = reconciled.accepted.length;
    staleEntries = reconciled.staleEntries;
    lockedEntries = reconciled.lockedEntries;
  }

  if (opts.checkRatchetRef && resolvedBaselinePath && currentBaseline) {
    const repoTop = execFileSync("git", ["rev-parse", "--show-toplevel"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
    const baselineRepoRel = normalizePath(relative(repoTop, resolvedBaselinePath));
    const baseText = readGitFile(opts.checkRatchetRef, baselineRepoRel);
    if (baseText !== null) {
      const baseBaseline = parseBaseline(baseText, `${opts.checkRatchetRef}:${baselineRepoRel}`);
      ratchetViolations = checkBaselineRatchet(currentBaseline, baseBaseline);
    }
  }

  const totalProblems =
    activeFindings.length + staleEntries.length + lockedEntries.length + ratchetViolations.length;

  if (opts.json) {
    console.log(
      JSON.stringify(
        {
          scanned,
          strict,
          acceptedBaseline: acceptedCount,
          findings: activeFindings,
          staleBaselineEntries: staleEntries,
          lockedBaselineEntries: lockedEntries,
          ratchetViolations,
        },
        null,
        2,
      ),
    );
  } else {
    for (const f of activeFindings) {
      console.log(`${f.file}:${f.line}  [${f.rule}]  ${f.message}`);
    }
    for (const entry of lockedEntries) {
      console.log(
        `${entry.file}  [${entry.rule}]  cannot baseline unsuppressible rule (${entry.fingerprint})`,
      );
    }
    for (const stale of staleEntries) {
      console.log(
        `${stale.entry.file}  [${stale.entry.rule}]  stale baseline entry: expected ${stale.expectedCount}, found ${stale.actualCount} (${stale.entry.fingerprint}) — run --update-baseline to shrink debt`,
      );
    }
    for (const v of ratchetViolations) {
      console.log(
        `${v.file}  [${v.rule}]  baseline ratchet violation (${v.kind}): ${v.baseCount} -> ${v.currentCount} (${v.fingerprint})`,
      );
    }
    const summaryParts = [`${activeFindings.length} finding(s)`];
    if (acceptedCount > 0) summaryParts.push(`${acceptedCount} baselined`);
    if (staleEntries.length > 0) summaryParts.push(`${staleEntries.length} stale baseline`);
    if (lockedEntries.length > 0) summaryParts.push(`${lockedEntries.length} locked baseline`);
    if (ratchetViolations.length > 0)
      summaryParts.push(`${ratchetViolations.length} ratchet violation(s)`);
    console.log(`\nkit-ui-check: ${summaryParts.join(", ")} in ${scanned} file(s)`);
  }

  process.exitCode = totalProblems > 0 && !opts.warn ? 1 : 0;
}

main();

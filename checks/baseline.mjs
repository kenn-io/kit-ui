/**
 * Counted, fingerprinted, strictly-shrinking baseline (`kit-ui-baseline.json`)
 * and PR ratchet enforcement (`--check-ratchet <base-ref>`).
 *
 * Each entry tracks `(file, rule, fingerprint)` with an exact integer `count`.
 * Identical lines in different selectors or components carry distinct
 * fingerprints when produced by AST rules, and count checks guarantee a removed
 * legacy finding cannot silently offset a newly added violation.
 */

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

export const DEFAULT_BASELINE_FILE = "kit-ui-baseline.json";

function normalizePath(filePath) {
  return filePath.replaceAll("\\", "/").replace(/^\.\//, "");
}

/** Composite map key for a baseline entry. */
export function baselineKey(file, rule, fingerprint) {
  return `${normalizePath(file)}\0${rule}\0${fingerprint}`;
}

/**
 * Derive a stable fingerprint for a finding. AST rules attach structured
 * fingerprints (e.g. `selector|property|value`); legacy rules fall back to the
 * trimmed source line.
 */
export function findingFingerprint(finding, lines) {
  if (typeof finding.fingerprint === "string" && finding.fingerprint.length > 0) {
    return finding.fingerprint;
  }
  return (lines[finding.line - 1] ?? "").trim();
}

/** Validate a parsed `kit-ui-baseline.json` document. */
export function validateBaseline(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("kit-ui-baseline.json must be a JSON object");
  }
  const obj = /** @type {Record<string, unknown>} */ (raw);
  if (obj.schemaVersion !== 1) {
    throw new Error(`baseline schemaVersion must be 1 (got ${JSON.stringify(obj.schemaVersion)})`);
  }
  if (!Array.isArray(obj.entries)) {
    throw new Error("baseline entries must be an array");
  }
  const entries = [];
  for (let i = 0; i < obj.entries.length; i += 1) {
    const item = obj.entries[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new Error(`baseline entries[${i}] must be an object`);
    }
    const e = /** @type {Record<string, unknown>} */ (item);
    if (typeof e.file !== "string" || !e.file.trim()) {
      throw new Error(`baseline entries[${i}].file must be a non-empty string`);
    }
    if (typeof e.rule !== "string" || !e.rule.trim()) {
      throw new Error(`baseline entries[${i}].rule must be a non-empty string`);
    }
    if (typeof e.fingerprint !== "string") {
      throw new Error(`baseline entries[${i}].fingerprint must be a string`);
    }
    if (!Number.isInteger(e.count) || /** @type {number} */ (e.count) < 1) {
      throw new Error(`baseline entries[${i}].count must be a positive integer`);
    }
    entries.push({
      file: normalizePath(e.file),
      rule: e.rule,
      fingerprint: e.fingerprint,
      count: /** @type {number} */ (e.count),
    });
  }
  return { schemaVersion: 1, entries };
}

/** Parse baseline JSON from a string. */
export function parseBaseline(jsonText, label = DEFAULT_BASELINE_FILE) {
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch (error) {
    throw new Error(
      `Failed to parse ${label}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  return validateBaseline(parsed);
}

/** Load a baseline JSON file from disk. */
export function loadBaseline(baselinePath) {
  return parseBaseline(readFileSync(baselinePath, "utf8"), baselinePath);
}

/** Discover `kit-ui-baseline.json` in `cwd`, or return null if absent. */
export function discoverBaselinePath(cwd) {
  const candidate = resolve(cwd, DEFAULT_BASELINE_FILE);
  return existsSync(candidate) ? candidate : null;
}

/** Build a deterministic, sorted baseline object from findings, excluding locked rules. */
export function buildBaseline(findings, lockedRules = new Set()) {
  const counts = new Map();
  for (const finding of findings) {
    if (lockedRules.has(finding.rule)) continue;
    const file = normalizePath(finding.file);
    const fingerprint = finding.fingerprint ?? "";
    const key = baselineKey(file, finding.rule, fingerprint);
    const existing = counts.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      counts.set(key, { file, rule: finding.rule, fingerprint, count: 1 });
    }
  }
  const entries = [...counts.values()].sort((a, b) => {
    if (a.file !== b.file) return a.file < b.file ? -1 : 1;
    if (a.rule !== b.rule) return a.rule < b.rule ? -1 : 1;
    return a.fingerprint < b.fingerprint ? -1 : a.fingerprint > b.fingerprint ? 1 : 0;
  });
  return { schemaVersion: 1, entries };
}

/** Serialize and write a baseline JSON file with a trailing newline. */
export function writeBaseline(baselinePath, baseline) {
  writeFileSync(baselinePath, `${JSON.stringify(baseline, null, 2)}\n`, "utf8");
}

/**
 * Reconcile current findings against a checked-in baseline.
 *
 * - Findings for `lockedRules` are never accepted by baseline and always report as new.
 * - Any baseline entry for a locked rule is reported in `lockedEntries`.
 * - Up to `entry.count` matching findings are `accepted`; any excess findings report as `newFindings`.
 * - Any baseline entry whose observed count is smaller than `entry.count` reports as `staleEntries`.
 */
export function reconcileBaseline(findings, baseline, lockedRules = new Set()) {
  const lockedEntries = [];
  const budget = new Map();

  for (const entry of baseline.entries) {
    if (lockedRules.has(entry.rule)) {
      lockedEntries.push(entry);
      continue;
    }
    const key = baselineKey(entry.file, entry.rule, entry.fingerprint);
    const existing = budget.get(key);
    if (existing) {
      existing.count += entry.count;
    } else {
      budget.set(key, { entry, count: entry.count, used: 0 });
    }
  }

  const accepted = [];
  const newFindings = [];

  for (const finding of findings) {
    if (lockedRules.has(finding.rule)) {
      newFindings.push(finding);
      continue;
    }
    const key = baselineKey(finding.file, finding.rule, finding.fingerprint ?? "");
    const slot = budget.get(key);
    if (slot && slot.used < slot.count) {
      slot.used += 1;
      accepted.push(finding);
    } else {
      newFindings.push(finding);
    }
  }

  const staleEntries = [];
  for (const slot of budget.values()) {
    if (slot.used < slot.count) {
      staleEntries.push({
        entry: slot.entry,
        expectedCount: slot.count,
        actualCount: slot.used,
      });
    }
  }

  return { accepted, newFindings, staleEntries, lockedEntries };
}

/**
 * Compare a PR's baseline against the base branch's baseline.
 * Fails if any new key is introduced or any existing key's count increases.
 */
export function checkBaselineRatchet(currentBaseline, baseBaseline) {
  const baseCounts = new Map();
  for (const entry of baseBaseline.entries) {
    const key = baselineKey(entry.file, entry.rule, entry.fingerprint);
    baseCounts.set(key, (baseCounts.get(key) ?? 0) + entry.count);
  }

  const currentCounts = new Map();
  for (const entry of currentBaseline.entries) {
    const key = baselineKey(entry.file, entry.rule, entry.fingerprint);
    const prev = currentCounts.get(key);
    if (prev) {
      prev.count += entry.count;
    } else {
      currentCounts.set(key, {
        file: entry.file,
        rule: entry.rule,
        fingerprint: entry.fingerprint,
        count: entry.count,
      });
    }
  }

  const violations = [];
  for (const [key, item] of currentCounts.entries()) {
    const baseCount = baseCounts.get(key) ?? 0;
    if (baseCount === 0) {
      violations.push({
        kind: "added",
        file: item.file,
        rule: item.rule,
        fingerprint: item.fingerprint,
        baseCount: 0,
        currentCount: item.count,
      });
    } else if (item.count > baseCount) {
      violations.push({
        kind: "increased",
        file: item.file,
        rule: item.rule,
        fingerprint: item.fingerprint,
        baseCount,
        currentCount: item.count,
      });
    }
  }

  return violations;
}

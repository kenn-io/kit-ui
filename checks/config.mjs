/**
 * Permanent reviewed exception configuration (`kit-ui-check.json`).
 *
 * Replaces ad-hoc inline `kit-ui-check-ignore` comments with an auditable,
 * checked-in JSON manifest where every exemption must carry a human-reviewed
 * `reason` string.
 */

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

export const DEFAULT_CONFIG_FILE = "kit-ui-check.json";

function normalizePath(filePath) {
  return filePath.replaceAll("\\", "/").replace(/^\.\//, "");
}

/**
 * Validate a parsed `kit-ui-check.json` object and compile its linePatterns.
 * Throws an Error with all schema violations on invalid config.
 *
 * @param {unknown} raw
 * @param {Set<string>} [unsuppressibleRules]
 */
export function validateConfig(raw, unsuppressibleRules = new Set()) {
  const errors = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("kit-ui-check.json must be a JSON object");
  }

  const obj = /** @type {Record<string, unknown>} */ (raw);
  if (obj.schemaVersion !== 1) {
    errors.push(`schemaVersion must be 1 (got ${JSON.stringify(obj.schemaVersion)})`);
  }

  const strict = obj.strict === undefined ? true : obj.strict;
  if (typeof strict !== "boolean") {
    errors.push("strict must be a boolean");
  }

  let paths = null;
  if (obj.paths !== undefined) {
    if (!Array.isArray(obj.paths) || !obj.paths.every((p) => typeof p === "string" && p.trim())) {
      errors.push("paths must be an array of non-empty strings");
    } else {
      paths = obj.paths.map((p) => normalizePath(p.trim()));
    }
  } else if (obj.sourceRoot !== undefined) {
    if (typeof obj.sourceRoot !== "string" || !obj.sourceRoot.trim()) {
      errors.push("sourceRoot must be a non-empty string");
    } else {
      paths = [normalizePath(obj.sourceRoot.trim())];
    }
  }

  const themeFiles = [];
  if (obj.themeFiles !== undefined) {
    if (
      !Array.isArray(obj.themeFiles) ||
      !obj.themeFiles.every((f) => typeof f === "string" && f.trim())
    ) {
      errors.push("themeFiles must be an array of non-empty file path strings");
    } else {
      for (const f of obj.themeFiles) themeFiles.push(normalizePath(f.trim()));
    }
  }

  const disable = [];
  if (obj.disable !== undefined) {
    if (
      !Array.isArray(obj.disable) ||
      !obj.disable.every((r) => typeof r === "string" && r.trim())
    ) {
      errors.push("disable must be an array of rule name strings");
    } else {
      for (const r of obj.disable) {
        const rule = r.trim();
        if (unsuppressibleRules.has(rule)) {
          errors.push(`disable cannot include unsuppressible rule "${rule}"`);
        }
        disable.push(rule);
      }
    }
  }

  const exemptions = [];
  if (obj.exemptions !== undefined) {
    if (!Array.isArray(obj.exemptions)) {
      errors.push("exemptions must be an array");
    } else {
      obj.exemptions.forEach((entry, idx) => {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
          errors.push(`exemptions[${idx}] must be an object`);
          return;
        }
        const e = /** @type {Record<string, unknown>} */ (entry);
        if (typeof e.file !== "string" || !e.file.trim()) {
          errors.push(`exemptions[${idx}].file must be a non-empty string`);
        }
        if (
          !Array.isArray(e.rules) ||
          e.rules.length === 0 ||
          !e.rules.every((r) => typeof r === "string" && r.trim())
        ) {
          errors.push(`exemptions[${idx}].rules must be a non-empty array of rule names`);
        } else {
          for (const r of e.rules) {
            if (unsuppressibleRules.has(r.trim())) {
              errors.push(`exemptions[${idx}] cannot exempt unsuppressible rule "${r.trim()}"`);
            }
          }
        }
        if (typeof e.reason !== "string" || !e.reason.trim()) {
          errors.push(`exemptions[${idx}].reason is required and must be a non-empty string`);
        }
        let lineRegex = null;
        if (e.linePattern !== undefined) {
          if (typeof e.linePattern !== "string" || !e.linePattern.trim()) {
            errors.push(`exemptions[${idx}].linePattern must be a non-empty regex string`);
          } else {
            try {
              lineRegex = new RegExp(e.linePattern);
            } catch (err) {
              errors.push(
                `exemptions[${idx}].linePattern is not a valid regex: ${err instanceof Error ? err.message : String(err)}`,
              );
            }
          }
        }
        if (
          typeof e.file === "string" &&
          e.file.trim() &&
          Array.isArray(e.rules) &&
          typeof e.reason === "string" &&
          e.reason.trim()
        ) {
          exemptions.push({
            file: normalizePath(e.file.trim()),
            rules: new Set(e.rules.map((r) => String(r).trim())),
            linePattern: typeof e.linePattern === "string" ? e.linePattern : undefined,
            lineRegex,
            reason: e.reason.trim(),
          });
        }
      });
    }
  }

  if (errors.length > 0) {
    throw new Error(`Invalid kit-ui-check config:\n- ${errors.join("\n- ")}`);
  }

  return {
    schemaVersion: 1,
    strict: /** @type {boolean} */ (strict),
    paths,
    themeFiles,
    disable,
    exemptions,
  };
}

/** Load and validate a `kit-ui-check.json` file from disk. */
export function loadConfig(configPath, unsuppressibleRules = new Set()) {
  const text = readFileSync(configPath, "utf8");
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new Error(
      `Failed to parse ${configPath}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  return validateConfig(parsed, unsuppressibleRules);
}

/** Discover `kit-ui-check.json` in `cwd`, or return null if absent. */
export function discoverConfigPath(cwd) {
  const candidate = resolve(cwd, DEFAULT_CONFIG_FILE);
  return existsSync(candidate) ? candidate : null;
}

/** Return true if `relFile` is declared as a theme palette stylesheet in `config.themeFiles`. */
export function isThemeFile(config, relFile) {
  if (!config?.themeFiles?.length) return false;
  const normalized = normalizePath(relFile);
  return config.themeFiles.some(
    (entry) => normalized === entry || normalized.endsWith(`/${entry}`),
  );
}

/**
 * Find a matching permanent exemption in `config` for `(relFile, rule, lineText)`.
 * Theme files automatically exempt `raw-color` so palette definitions do not need
 * per-line suppressions.
 */
export function matchExemption(config, relFile, rule, lineText = "") {
  if (!config) return null;
  if (rule === "raw-color" && isThemeFile(config, relFile)) {
    return { reason: "Declared theme palette file (themeFiles)" };
  }
  const normalized = normalizePath(relFile);
  for (const exemption of config.exemptions ?? []) {
    if (exemption.file !== normalized) continue;
    if (!exemption.rules.has(rule)) continue;
    if (exemption.lineRegex && !exemption.lineRegex.test(lineText)) continue;
    return exemption;
  }
  return null;
}

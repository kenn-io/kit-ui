import { describe, expect, test } from "bun:test";
import {
  getStaticAttrValue,
  getStaticClassNames,
  getStaticInnerText,
  parseFile,
  walkCss,
  walkTemplate,
} from "./ast.mjs";
import {
  buildBaseline,
  checkBaselineRatchet,
  reconcileBaseline,
  validateBaseline,
} from "./baseline.mjs";
import { isThemeFile, matchExemption, validateConfig } from "./config.mjs";
import { checkSource, UNSUPPRESSIBLE_RULES } from "./rules.mjs";

describe("AST parse-once frontend", () => {
  test("parses Svelte 5 template and style once with exact line numbers", () => {
    const src = `<script lang="ts">
  const x = 1;
</script>
<section class="wrap main">
  <Button label="Save">Save</Button>
</section>
<style>
  .wrap {
    display: flex;
  }
</style>
`;
    const parsed = parseFile(src, "Demo.svelte");
    expect(parsed.svelteParseError).toBeNull();
    expect(parsed.svelteAst).not.toBeNull();
    expect(parsed.cssAst).not.toBeNull();

    const seenElements: string[] = [];
    const labels: Array<string | null> = [];
    let wrapClasses = new Set<string>();

    walkTemplate(parsed.svelteAst, (node) => {
      if (node.type === "RegularElement" && typeof node.name === "string") {
        seenElements.push(node.name);
        if (node.name === "section") wrapClasses = getStaticClassNames(node);
      }
      if (node.type === "Component" && node.name === "Button") {
        labels.push(getStaticAttrValue(node, "label"), getStaticInnerText(node));
      }
    });

    expect(seenElements).toEqual(["section"]);
    expect([...wrapClasses]).toEqual(["wrap", "main"]);
    expect(labels).toEqual(["Save", "Save"]);

    const decls: Array<{ property: string; value: string; line: number; selectorText: string }> =
      [];
    walkCss(parsed, {
      onDeclaration(d) {
        decls.push({
          property: d.property,
          value: d.value,
          line: d.line,
          selectorText: d.selectorText,
        });
      },
    });
    expect(decls).toEqual([{ property: "display", value: "flex", line: 9, selectorText: ".wrap" }]);
  });

  test("records cssParseError without throwing when standalone CSS has selector-internal comment", () => {
    const broken = `.a /* comment */ .b { color: red; }\n`;
    const parsed = parseFile(broken, "e-reader.css");
    expect(parsed.cssAst).toBeNull();
    expect(parsed.cssParseError).not.toBeNull();
    const findings = checkSource(broken, "e-reader.css", ["css-parse-error"], { parsed });
    expect(findings).toHaveLength(1);
    expect(findings[0]!.rule).toBe("css-parse-error");
  });
});

describe("kit-ui-check.json config governance", () => {
  test("requires a non-empty reason for every exemption", () => {
    expect(() =>
      validateConfig({
        schemaVersion: 1,
        exemptions: [{ file: "src/A.svelte", rules: ["raw-color"], reason: "   " }],
      }),
    ).toThrow(/reason is required/);
  });

  test("rejects exempting or disabling unsuppressible rules", () => {
    expect(() =>
      validateConfig(
        {
          schemaVersion: 1,
          exemptions: [
            {
              file: "src/A.svelte",
              rules: ["rounded-side-stripe"],
              reason: "Want a stripe",
            },
          ],
        },
        UNSUPPRESSIBLE_RULES,
      ),
    ).toThrow(/unsuppressible/);
  });

  test("exempts declared themeFiles from raw-color and matches linePattern exemptions", () => {
    const config = validateConfig({
      schemaVersion: 1,
      themeFiles: ["src/app.css"],
      exemptions: [
        {
          file: "src/lib/Chart.svelte",
          rules: ["raw-color"],
          linePattern: "height: 6px|stroke: #",
          reason: "SVG sparkline geometry",
        },
      ],
    });
    expect(isThemeFile(config, "src/app.css")).toBe(true);
    expect(matchExemption(config, "src/app.css", "raw-color", "color: #fff")).not.toBeNull();
    expect(matchExemption(config, "src/app.css", "nonstandard-breakpoint", "")).toBeNull();
    expect(
      matchExemption(config, "src/lib/Chart.svelte", "raw-color", "stroke: #123456"),
    ).not.toBeNull();
    expect(
      matchExemption(config, "src/lib/Chart.svelte", "raw-color", "color: #123456"),
    ).toBeNull();
  });
});

describe("strict inline-ignore ban", () => {
  test("forbids kit-ui-check-ignore comments in strict mode and still reports the underlying violation", () => {
    const src = `<style>
  /* kit-ui-check-ignore */
  .x { color: #ff0000; }
</style>
`;
    const nonStrict = checkSource(src, "A.svelte", ["raw-color"]);
    expect(nonStrict).toHaveLength(0);

    const strict = checkSource(src, "A.svelte", ["raw-color"], { strict: true });
    expect(strict.map((f) => f.rule)).toEqual(["inline-ignore-forbidden", "raw-color"]);
  });
});

describe("counted baseline and ratchet enforcement", () => {
  test("counts identical fingerprints precisely and catches excess or stale entries", () => {
    const initialFindings = [
      {
        file: "src/A.svelte",
        rule: "raw-color",
        line: 3,
        message: "m",
        fingerprint: ".a|color|#f00",
      },
      {
        file: "src/A.svelte",
        rule: "raw-color",
        line: 8,
        message: "m",
        fingerprint: ".a|color|#f00",
      },
    ];
    const baseline = validateBaseline(buildBaseline(initialFindings, UNSUPPRESSIBLE_RULES));
    expect(baseline.entries).toHaveLength(1);
    expect(baseline.entries[0]!.count).toBe(2);

    // Exact match -> clean
    const exact = reconcileBaseline(initialFindings, baseline, UNSUPPRESSIBLE_RULES);
    expect(exact.accepted).toHaveLength(2);
    expect(exact.newFindings).toHaveLength(0);
    expect(exact.staleEntries).toHaveLength(0);

    // Adding a 3rd identical occurrence -> fails with 1 new finding
    const added = reconcileBaseline(
      [...initialFindings, { ...initialFindings[0]!, line: 12 }],
      baseline,
      UNSUPPRESSIBLE_RULES,
    );
    expect(added.accepted).toHaveLength(2);
    expect(added.newFindings).toHaveLength(1);

    // Fixing 1 occurrence -> reports stale baseline entry so debt must shrink
    const reduced = reconcileBaseline([initialFindings[0]!], baseline, UNSUPPRESSIBLE_RULES);
    expect(reduced.accepted).toHaveLength(1);
    expect(reduced.staleEntries).toHaveLength(1);
    expect(reduced.staleEntries[0]!.expectedCount).toBe(2);
    expect(reduced.staleEntries[0]!.actualCount).toBe(1);
  });

  test("ratchet allows shrinking or deleting entries and rejects adding or increasing counts", () => {
    const base = validateBaseline({
      schemaVersion: 1,
      entries: [
        { file: "src/A.svelte", rule: "raw-color", fingerprint: ".a|color|#f00", count: 3 },
        { file: "src/B.svelte", rule: "raw-color", fingerprint: ".b|color|#0f0", count: 1 },
      ],
    });

    const shrunk = validateBaseline({
      schemaVersion: 1,
      entries: [
        { file: "src/A.svelte", rule: "raw-color", fingerprint: ".a|color|#f00", count: 2 },
      ],
    });
    expect(checkBaselineRatchet(shrunk, base)).toHaveLength(0);

    const regressed = validateBaseline({
      schemaVersion: 1,
      entries: [
        { file: "src/A.svelte", rule: "raw-color", fingerprint: ".a|color|#f00", count: 4 },
        { file: "src/C.svelte", rule: "raw-color", fingerprint: ".c|color|#00f", count: 1 },
      ],
    });
    const violations = checkBaselineRatchet(regressed, base);
    expect(violations).toHaveLength(2);
    expect(violations.map((v) => v.kind).sort()).toEqual(["added", "increased"]);
  });
});

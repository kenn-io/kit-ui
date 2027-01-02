import { afterEach, describe, expect, test } from "bun:test";
import type { BunPlugin } from "bun";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { compile } from "svelte/compiler";
import type { DiffFileInput } from "../../src/lib/utils/diff.js";
import { applyStyleDeclarations } from "../../src/lib/utils/inline-style.js";
import {
  diffFileWithPatch,
  fileLanguage,
  hasCollapsedContext,
  parsePierreFileDiff,
  parsePierreFileDiffWithContents,
  patchPath,
  pierreFileContents,
  sparseContextMayDistortSyntax,
  validateFileContextForPatch,
} from "../../src/lib/utils/pierre-diff.js";
import {
  createPierreDiffWorkerPool,
  disposeSharedPierreDiffWorkerPool,
  syntaxHighlightingDisabledForAutomation,
} from "../../src/lib/utils/pierre-worker-pool.js";

function makeFile(path: string, patchBody: string): DiffFileInput {
  const patch = `diff --git a/${path} b/${path}
--- a/${path}
+++ b/${path}
@@ -1,2 +1,2 @@
 line 1
${patchBody}
`;

  return {
    path,
    old_path: path,
    status: "modified",
    patch,
    hunks: [
      {
        old_start: 1,
        old_count: 2,
        new_start: 1,
        new_count: 2,
        lines: [
          { type: "context", content: "line 1", old_num: 1, new_num: 1 },
          { type: "delete", content: "old line", old_num: 2 },
          { type: "add", content: "new line", new_num: 2 },
        ],
      },
    ],
  };
}

function makeSparseTemplateGapFile(): DiffFileInput {
  const path = "src/example.test.ts";
  return {
    path,
    old_path: path,
    status: "modified",
    patch: `diff --git a/${path} b/${path}
--- a/${path}
+++ b/${path}
@@ -10,3 +10,4 @@ function render() {
 const html = \`
+  <span>new</span>
   <div>
@@ -80,2 +81,5 @@ afterRender();
+const ok = true;
 function makeFile() {}
`,
    hunks: [
      {
        old_start: 10,
        old_count: 3,
        new_start: 10,
        new_count: 4,
        section: "function render() {",
        lines: [
          { type: "context", content: "const html = `", old_num: 10, new_num: 10 },
          { type: "add", content: "  <span>new</span>", new_num: 11 },
          { type: "context", content: "  <div>", old_num: 11, new_num: 12 },
        ],
      },
      {
        old_start: 80,
        old_count: 2,
        new_start: 81,
        new_count: 5,
        section: "afterRender();",
        lines: [
          { type: "add", content: "const ok = true;", new_num: 81 },
          { type: "context", content: "function makeFile() {}", old_num: 80, new_num: 84 },
        ],
      },
    ],
  };
}

function makeGitQuotedPathFile(patchBody = "-old line\n+new line"): DiffFileInput {
  const path = 'src/a"b.go';
  const patch = `diff --git "a/src/a\\"b.go" "b/src/a\\"b.go"
--- "a/src/a\\"b.go"
+++ "b/src/a\\"b.go"
@@ -1,2 +1,2 @@
 line 1
${patchBody}
`;

  return {
    path,
    old_path: path,
    status: "modified",
    patch,
    hunks: [
      {
        old_start: 1,
        old_count: 2,
        new_start: 1,
        new_count: 2,
        lines: [
          { type: "context", content: "line 1", old_num: 1, new_num: 1 },
          { type: "delete", content: "old line", old_num: 2 },
          { type: "add", content: "new line", new_num: 2 },
        ],
      },
    ],
  };
}

describe("Pierre diff parsing", () => {
  test("uses distinct cache keys for different patches and sparse vs full context", () => {
    const first = parsePierreFileDiff(makeFile("src/foo.ts", "-old line\n+new line"));
    const second = parsePierreFileDiff(makeFile("src/foo.ts", "-other line\n+changed line"));
    expect(first?.cacheKey).toBeDefined();
    expect(second?.cacheKey).toBeDefined();
    expect(first?.cacheKey).not.toBe(second?.cacheKey);

    const file = makeFile("src/foo.ts", "-old line\n+new line");
    const sparse = parsePierreFileDiff(file, { enableDemandContextExpansion: true });
    const full = parsePierreFileDiffWithContents(file, {
      oldFile: pierreFileContents("src/foo.ts", "line 1\nold line\n", "full-old"),
      newFile: pierreFileContents("src/foo.ts", "line 1\nnew line\n", "full-new"),
    });
    expect(sparse?.cacheKey).toBeDefined();
    expect(full?.cacheKey).toBeDefined();
    expect(full?.cacheKey).not.toBe(sparse?.cacheKey);
  });

  test("falls back to patch-only parsing for huge sparse line ranges", () => {
    const file: DiffFileInput = {
      path: "src/large.ts",
      old_path: "src/large.ts",
      status: "modified",
      patch: [
        "diff --git a/src/large.ts b/src/large.ts",
        "--- a/src/large.ts",
        "+++ b/src/large.ts",
        "@@ -1000000,1 +1000000,2 @@",
        " far line",
        "+new far line",
        "",
      ].join("\n"),
      hunks: [
        {
          old_start: 1_000_000,
          old_count: 1,
          new_start: 1_000_000,
          new_count: 2,
          lines: [
            { type: "context", content: "far line", old_num: 1_000_000, new_num: 1_000_000 },
            { type: "add", content: "new far line", new_num: 1_000_001 },
          ],
        },
      ],
    };

    const parsed = parsePierreFileDiff(file, { enableDemandContextExpansion: true });
    expect(parsed?.isPartial).toBe(true);
  });

  test("a blank context line without its leading space keeps later lines in place", () => {
    const path = "src/app.ts";
    const patch = (blank: string) =>
      [
        `diff --git a/${path} b/${path}`,
        `--- a/${path}`,
        `+++ b/${path}`,
        "@@ -1,3 +1,3 @@",
        " first",
        blank,
        "-old",
        "+new",
        "@@ -9,2 +9,3 @@",
        blank,
        "+added",
        " last",
        "",
      ].join("\n");
    for (const file of [
      { path, patch: patch("") },
      { path, patch: patch("").split("+++ b/src/app.ts\n")[1]! },
    ]) {
      const parsed = parsePierreFileDiff(file);
      expect(parsed?.additionLines).toEqual(["first\n", "\n", "new\n", "\n", "added\n", "last\n"]);
      expect(parsed?.deletionLines).toEqual(["first\n", "\n", "old\n", "\n", "last\n"]);
    }
    // The empty string after the last newline is not a context line.
    expect(diffFileWithPatch({ path, patch: patch("") }).patch).toBe(patch(" "));
  });

  test("keeps a blank last hunk line when building sparse context", () => {
    const path = "config/settings.yml";
    const parsed = parsePierreFileDiff(
      {
        path,
        old_path: path,
        status: "modified",
        patch: [
          `diff --git a/${path} b/${path}`,
          `--- a/${path}`,
          `+++ b/${path}`,
          "@@ -5,3 +5,3 @@",
          "-enabled: false",
          "+enabled: true",
          " name: example",
          " ",
          "",
        ].join("\n"),
      },
      { enableDemandContextExpansion: true },
    );

    expect(parsed?.isPartial).toBe(false);
    expect(parsed?.additionLines.slice(4)).toEqual(["enabled: true\n", "name: example\n", "\n"]);
    expect(parsed?.deletionLines.slice(4)).toEqual(["enabled: false\n", "name: example\n", "\n"]);
  });

  test("shorter trailing context in a five-line patch shows the file ends there", () => {
    const patch = "@@ -1,9 +1,9 @@\n a\n b\n c\n d\n e\n-old\n+new\n f\n g\n h\n";
    expect(hasCollapsedContext({ path: "file.txt", patch })).toBe(false);
  });

  test("unnumbered context cannot establish a trailing gap", () => {
    for (const missing of ["old_num", "new_num"]) {
      const file: DiffFileInput = {
        path: "file.txt",
        hunks: [
          {
            old_start: 1,
            new_start: 1,
            old_count: 4,
            new_count: 4,
            lines: [
              { type: "delete", content: "old", old_num: 1 },
              { type: "add", content: "new", new_num: 1 },
              { type: "context", content: "a", old_num: 2, new_num: 2 },
              { type: "context", content: "b", old_num: 3, new_num: 3, [missing]: undefined },
              { type: "context", content: "c", old_num: 4, new_num: 4 },
            ],
          },
        ],
      };
      expect(hasCollapsedContext(file)).toBe(false);
    }
  });

  test("a missing final newline rules out hidden lines after a full context block", () => {
    const patch = "@@ -1,4 +1,4 @@\n-old\n+new\n a\n b\n c\n\\ No newline at end of file\n";
    expect(hasCollapsedContext({ path: "file.txt", patch })).toBe(false);
  });

  test("detects collapsed context and syntax-state gaps from hunks or patch-only inputs", () => {
    const gapFile = makeSparseTemplateGapFile();
    expect(hasCollapsedContext(gapFile)).toBe(true);
    expect(sparseContextMayDistortSyntax(gapFile)).toBe(true);

    // Patch-only input (no structured hunks) still detects gaps and syntax distortion.
    const patchOnlyGap: DiffFileInput = { path: gapFile.path, patch: gapFile.patch };
    expect(hasCollapsedContext(patchOnlyGap)).toBe(true);
    expect(sparseContextMayDistortSyntax(patchOnlyGap)).toBe(true);

    expect(sparseContextMayDistortSyntax(makeFile("src/foo.ts", "-old line\n+new line"))).toBe(
      false,
    );

    // Markdown code fences use triple backticks and are not template-literal gaps.
    const markdownFenceGap: DiffFileInput = {
      path: "README.md",
      patch: [
        "diff --git a/README.md b/README.md",
        "--- a/README.md",
        "+++ b/README.md",
        "@@ -2,3 +2,4 @@",
        " ```ts",
        "-const a = 1;",
        "+const a = 2;",
        " const b = 3;",
        "@@ -20,2 +21,2 @@",
        " ```",
        "-old note",
        "+new note",
        "",
      ].join("\n"),
    };
    expect(hasCollapsedContext(markdownFenceGap)).toBe(true);
    expect(sparseContextMayDistortSyntax(markdownFenceGap)).toBe(false);
  });

  test("distinguishes cache keys when disableSyntaxHighlighting toggles", () => {
    const file = makeFile("src/toggle.ts", "-const a = 1;\n+const a = 2;");
    const highlighted = parsePierreFileDiff(file, { disableSyntaxHighlighting: false });
    const plain = parsePierreFileDiff(file, { disableSyntaxHighlighting: true });
    expect(highlighted?.lang).toBe("typescript");
    expect(plain?.lang).toBe("text");
    expect(highlighted?.cacheKey).toBeDefined();
    expect(plain?.cacheKey).toBeDefined();
    expect(plain?.cacheKey).not.toBe(highlighted?.cacheKey);

    const contents = {
      oldFile: pierreFileContents("src/toggle.ts", "line 1\nconst a = 1;\n", "full-old"),
      newFile: pierreFileContents("src/toggle.ts", "line 1\nconst a = 2;\n", "full-new"),
    };
    const fullHighlighted = parsePierreFileDiffWithContents(file, contents, {
      disableSyntaxHighlighting: false,
    });
    const fullPlain = parsePierreFileDiffWithContents(file, contents, {
      disableSyntaxHighlighting: true,
    });
    expect(fullPlain?.cacheKey).not.toBe(fullHighlighted?.cacheKey);
  });

  test("validateFileContextForPatch accepts matching files and rejects truncated or drifted contents", () => {
    const file = makeFile("src/check.ts", "-old line\n+new line");
    expect(
      validateFileContextForPatch(file, {
        oldText: "line 1\nold line\n",
        newText: "line 1\nnew line\n",
      }),
    ).toBeNull();
    expect(
      validateFileContextForPatch(file, {
        oldText: "line 1\r\nold line\r\n",
        newText: "line 1\r\nnew line\r\n",
      }),
    ).toBeNull();

    // Truncated file
    expect(
      validateFileContextForPatch(file, {
        oldText: "line 1\n",
        newText: "line 1\nnew line\n",
      }),
    ).toContain("Loaded old file has 1 lines");

    // Drifted line content
    expect(
      validateFileContextForPatch(file, {
        oldText: "line 1\nold line\n",
        newText: "line 1\nsomething else\n",
      }),
    ).toContain("does not match the diff at line 2");

    // Added file has empty oldText
    const added: DiffFileInput = {
      path: "src/added.ts",
      status: "added",
      patch: "@@ -0,0 +1,2 @@\n+export const x = 1;\n+export const y = 2;\n",
    };
    expect(
      validateFileContextForPatch(added, {
        oldText: "",
        newText: "export const x = 1;\nexport const y = 2;\n",
      }),
    ).toBeNull();

    // Structured hunks omitting optional old_num/new_num still validate line contents
    const unnumbered: DiffFileInput = {
      path: "src/unnumbered.ts",
      status: "modified",
      hunks: [
        {
          old_start: 1,
          old_count: 3,
          new_start: 1,
          new_count: 3,
          lines: [
            { type: "context", content: "const a = 1;" },
            { type: "delete", content: "const b = 2;" },
            { type: "add", content: "const b = 3;" },
            { type: "context", content: "const c = 4;" },
          ],
        },
      ],
    };
    expect(
      validateFileContextForPatch(unnumbered, {
        oldText: "const a = 1;\nconst b = 2;\nconst c = 4;\n",
        newText: "const a = 1;\nconst b = 3;\nconst c = 4;\n",
      }),
    ).toBeNull();
    expect(
      validateFileContextForPatch(unnumbered, {
        oldText: "const a = 1;\nconst wrong = 9;\nconst c = 4;\n",
        newText: "const a = 1;\nconst b = 3;\nconst c = 4;\n",
      }),
    ).toContain("does not match the diff at line 2");
  });

  test("applyStyleDeclarations sets individual properties including custom properties, !important, and quoted semicolons", () => {
    const calls: Array<[string, string, string]> = [];
    const fakeStyle = {
      setProperty(property: string, value: string, priority = "") {
        calls.push([property, value, priority]);
      },
    } as unknown as CSSStyleDeclaration;

    applyStyleDeclarations(
      fakeStyle,
      '--shiki-light:#24292e; --shiki-dark:#e1e4e8; fill: #fff !important; background-image: url("data:image/svg+xml;utf8,<svg/>"); font-family: "A;B", monospace',
    );
    expect(calls).toEqual([
      ["--shiki-light", "#24292e", ""],
      ["--shiki-dark", "#e1e4e8", ""],
      ["fill", "#fff", "important"],
      ["background-image", 'url("data:image/svg+xml;utf8,<svg/>")', ""],
      ["font-family", '"A;B", monospace', ""],
    ]);
  });

  test("synthesizes patch headers for structured hunks and hunk-only added files", () => {
    const fromHunks = diffFileWithPatch({
      path: "src/foo.go",
      status: "added",
      hunks: [
        {
          old_start: 0,
          old_count: 0,
          new_start: 1,
          new_count: 1,
          lines: [{ type: "add", content: "package main", new_num: 1 }],
        },
      ],
    });
    expect(fromHunks.patch).toContain("new file mode 100644\n");
    expect(parsePierreFileDiff(fromHunks)?.type).toBe("new");
    expect(parsePierreFileDiff(fromHunks)?.lang).toBe("go");

    const hunkOnly = parsePierreFileDiff({
      path: "src/foo.go",
      status: "added",
      patch: "@@ -0,0 +1,2 @@\n+package main\n+const padded = true \t",
    });
    expect(hunkOnly?.type).toBe("new");
    expect(hunkOnly?.additionLines).toContain("const padded = true \t\n");
  });

  test("preserves missing trailing newline markers independently on old and new sides", () => {
    const oldMissing = diffFileWithPatch({
      path: "src/eof.ts",
      status: "modified",
      hunks: [
        {
          old_start: 1,
          old_count: 1,
          new_start: 1,
          new_count: 1,
          lines: [
            { type: "delete", content: "export const a = 1;", old_num: 1, no_newline: true },
            { type: "add", content: "export const a = 1;", new_num: 1, no_newline: false },
          ],
        },
      ],
    });
    expect(oldMissing.patch).toContain(
      "-export const a = 1;\n\\ No newline at end of file\n+export const a = 1;\n",
    );

    const newMissing = diffFileWithPatch({
      path: "src/eof.ts",
      status: "modified",
      hunks: [
        {
          old_start: 1,
          old_count: 1,
          new_start: 1,
          new_count: 1,
          lines: [
            { type: "delete", content: "export const a = 1;", old_num: 1, no_newline: false },
            { type: "add", content: "export const a = 1;", new_num: 1, no_newline: true },
          ],
        },
      ],
    });
    expect(newMissing.patch).toContain(
      "-export const a = 1;\n+export const a = 1;\n\\ No newline at end of file\n",
    );
  });

  test("accepts empty zero-start hunk ranges so later collapsed gaps stay expandable", () => {
    const topInsertWithGap: DiffFileInput = {
      path: "src/top.ts",
      status: "modified",
      patch: [
        "diff --git a/src/top.ts b/src/top.ts",
        "--- a/src/top.ts",
        "+++ b/src/top.ts",
        "@@ -0,0 +1,2 @@",
        "+// header 1",
        "+// header 2",
        "@@ -10,1 +12,1 @@",
        "-const oldVal = 1;",
        "+const newVal = 2;",
        "",
      ].join("\n"),
    };
    expect(hasCollapsedContext(topInsertWithGap)).toBe(true);
    const parsed = parsePierreFileDiff(topInsertWithGap, { enableDemandContextExpansion: true });
    expect(parsed?.isPartial).toBe(false);
    expect(parsed?.hunks[1]?.collapsedBefore).toBeGreaterThan(0);

    const topInsertAdjacent: DiffFileInput = {
      path: "src/top-adjacent.ts",
      status: "modified",
      patch: [
        "diff --git a/src/top-adjacent.ts b/src/top-adjacent.ts",
        "--- a/src/top-adjacent.ts",
        "+++ b/src/top-adjacent.ts",
        "@@ -0,0 +1,1 @@",
        "+// header",
        "@@ -1,1 +2,1 @@",
        "-const a = 1;",
        "+const a = 2;",
        "",
      ].join("\n"),
    };
    expect(hasCollapsedContext(topInsertAdjacent)).toBe(false);
  });

  test("selects .m language heuristics accurately", () => {
    expect(fileLanguage("AppDelegate.m", "@implementation AppDelegate\n@end")).toBe("objective-c");
    expect(fileLanguage("Geometry.m", "(* Area of a circle *)")).toBe("wolfram");
    expect(fileLanguage("plot.m", "% MATLAB script\nx = 1;")).toBe("matlab");
    expect(fileLanguage("Unknown.m", "int x = 1;")).toBe("objective-c");
    expect(fileLanguage("src/main.go", "package main")).toBe("go");
  });

  test("quotes unsafe synthetic paths and falls back cleanly for quoted Git paths", () => {
    expect(patchPath("a/src/normal.ts")).toBe("a/src/normal.ts");
    expect(patchPath("a/src/evil\n--- a/forged")).toBe('"a/src/evil\\n--- a/forged"');
    expect(patchPath("/dev/null")).toBe("/dev/null");

    const sparseQuoted = parsePierreFileDiff(makeGitQuotedPathFile(), {
      enableDemandContextExpansion: true,
    });
    expect(sparseQuoted).toBeDefined();
    expect(sparseQuoted?.isPartial).toBe(false);

    const bodyHeaders = parsePierreFileDiff(
      makeGitQuotedPathFile("--- body deletion\n+++ body addition"),
    );
    expect(bodyHeaders).toBeDefined();
    expect(bodyHeaders?.deletionLines).toContain("-- body deletion\n");
    expect(bodyHeaders?.additionLines).toContain("++ body addition\n");
  });
});

describe("pierre-worker-pool", () => {
  const originalWorker = globalThis.Worker;

  afterEach(() => {
    disposeSharedPierreDiffWorkerPool();
    if (originalWorker === undefined) {
      Reflect.deleteProperty(globalThis, "Worker");
    } else {
      globalThis.Worker = originalWorker;
    }
    Reflect.deleteProperty(globalThis, "__kitUiForceSyntaxHighlight");
  });

  test("returns undefined when Web Workers are unavailable", () => {
    Reflect.deleteProperty(globalThis, "Worker");
    expect(createPierreDiffWorkerPool()).toBeUndefined();
  });

  test("automation check respects explicit force flag", () => {
    expect(syntaxHighlightingDisabledForAutomation(true)).toBe(false);
  });
});

describe("optional peer boundary", () => {
  async function analyzePierreImports(entrypoint: string, extraPlugins: BunPlugin[] = []) {
    const importedPierre: string[] = [];
    const compiledSvelte: string[] = [];
    const result = await Bun.build({
      entrypoints: [entrypoint],
      target: "browser",
      external: [
        "svelte",
        "svelte/*",
        "@lucide/svelte",
        "@lucide/svelte/*",
        "@videojs/html",
        "@videojs/html/*",
        "dompurify",
        "marked",
        "shiki",
        "shiki/*",
        "mermaid",
      ],
      plugins: [
        ...extraPlugins,
        {
          name: "compile-svelte",
          setup(build) {
            build.onResolve({ filter: /\?(raw|inline)$/ }, (args) => ({
              path: args.path,
              external: true,
            }));
            build.onLoad({ filter: /\.svelte$/ }, async (args) => {
              compiledSvelte.push(args.path);
              const source = await readFile(args.path, "utf8");
              const compiled = compile(source, { filename: args.path, generate: "client" });
              return { contents: compiled.js.code, loader: "js" };
            });
          },
        },
        {
          name: "detect-pierre-diffs",
          setup(build) {
            build.onResolve({ filter: /^@pierre\/diffs/ }, (args) => {
              importedPierre.push(args.path);
              return { path: args.path, external: true };
            });
          },
        },
      ],
    });

    return {
      errors: result.logs.filter((log) => log.level === "error"),
      success: result.success,
      compiledSvelteCount: compiledSvelte.length,
      importedPierre,
    };
  }

  test("root library barrel does not import @pierre/diffs", async () => {
    const entry = fileURLToPath(new URL("../../src/lib/index.ts", import.meta.url));
    const result = await analyzePierreImports(entry);

    expect(result.errors).toEqual([]);
    expect(result.success).toBe(true);
    expect(result.compiledSvelteCount).toBeGreaterThan(0);
    expect(result.importedPierre).toEqual([]);
  });

  test("boundary check detects @pierre/diffs when a Svelte component imports it", async () => {
    const rootEntry = fileURLToPath(new URL("../../src/lib/index.ts", import.meta.url));
    const pierreComponent = fileURLToPath(
      new URL("../../src/lib/components/PierreFileDiff.svelte", import.meta.url),
    );
    const virtualEntry = fileURLToPath(
      new URL("../../src/lib/__virtual-pierre-boundary-check__.ts", import.meta.url),
    );
    const result = await analyzePierreImports(virtualEntry, [
      {
        name: "virtual-root-with-pierre",
        setup(build) {
          build.onResolve({ filter: /__virtual-pierre-boundary-check__\.ts$/ }, () => ({
            path: virtualEntry,
          }));
          build.onLoad({ filter: /__virtual-pierre-boundary-check__\.ts$/ }, () => ({
            contents: `export * from ${JSON.stringify(rootEntry)};\nexport { default as PierreFileDiff } from ${JSON.stringify(pierreComponent)};\n`,
            loader: "ts",
          }));
        },
      },
    ]);

    expect(result.errors).toEqual([]);
    expect(result.success).toBe(true);
    expect(result.compiledSvelteCount).toBeGreaterThan(0);
    expect(result.importedPierre).toContain("@pierre/diffs");
  });
});

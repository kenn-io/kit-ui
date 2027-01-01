// Mounts a PierreFileDiff of 600 lines in a scrolling box. Line 10 changes, a
// line is added after line 200, and line 401 of the new file changes. The file
// loads when told to.
import { Virtualizer } from "@pierre/diffs";
import { PierreFileDiff, type PierreFileDiffHandle } from "../../../src/lib/pierre-diff.ts";
import { mountReactive } from "./mount-reactive.svelte.ts";

type Side = "additions" | "deletions";

export interface FoldedDiffSettings {
  viewMode?: "unified" | "split";
  loader?: boolean;
  comments?: [line: number, side?: Side][];
  virtual?: boolean;
  highlight?: boolean;
  /** Wraps lines that are several rows long. */
  wrap?: boolean;
  /** A comment block spans the gaps, so the diff asks for the file by itself. */
  syntaxGap?: boolean;
  /** The file is new or gone. Only the patch says so, without a status. */
  whole?: "added" | "deleted";
  /** Git's own header lines are missing. */
  bare?: boolean;
  /** The first line is new or gone, and line 200 changes. */
  firstLine?: "inserted" | "deleted";
  /** Nothing else changes. */
  lone?: boolean;
}

export interface FoldedDiff {
  loads: number;
  load: () => void;
  fail: () => void;
  /** Every request so far, oldest first. */
  requests: { load: () => void; fail: () => void }[];
  comment: (...lines: number[]) => void;
  nextFile: () => void;
  scrollTo: (line: number, side?: Side) => boolean;
}

function buildFile({ wrap, syntaxGap, whole, bare, firstLine, lone }: FoldedDiffSettings) {
  const tail = wrap ? ` // ${"word ".repeat(30)}` : "";
  const lines = Array.from({ length: 600 }, (_, i) => `const line${i + 1} = 0;${tail}`);
  if (firstLine) return buildFirstLineChange(lines, firstLine, lone);
  const newLines = [...lines];
  newLines[9] = syntaxGap ? "/* after10 = 0;" : "const after10 = 0;";
  newLines[399] = syntaxGap ? "after400 = 0; */" : "const after400 = 0;";
  newLines.splice(200, 0, "const added = 0;");
  const patch = whole
    ? [
        ...(bare
          ? []
          : [
              "diff --git a/lines.ts b/lines.ts",
              whole === "added" ? "new file mode 100644" : "deleted file mode 100644",
            ]),
        ...(whole === "added"
          ? ["--- /dev/null", "+++ b/lines.ts", "@@ -0,0 +1,2 @@"]
          : ["--- a/lines.ts", "+++ /dev/null", "@@ -1,2 +0,0 @@"]),
        ...["const one = 1;", "const two = 2;"].map(
          (line) => (whole === "added" ? "+" : "-") + line,
        ),
        "",
      ]
    : [
        "@@ -10 +10 @@ first",
        `-${lines[9]}`,
        `+${newLines[9]}`,
        "@@ -200,0 +201 @@",
        "+const added = 0;",
        "@@ -400,4 +401,4 @@",
        `-${lines[399]}`,
        `+${newLines[400]}`,
        ...lines.slice(400, 403).map((line) => ` ${line}`),
        "",
      ];
  return {
    patch: patch.join("\n"),
    context: { oldText: lines.join("\n") + "\n", newText: newLines.join("\n") + "\n" },
  };
}

function buildFirstLineChange(
  lines: string[],
  firstLine: "inserted" | "deleted",
  lone: boolean | undefined,
) {
  const after = [...lines];
  if (!lone) after[199] = "const after200 = 0;";
  if (firstLine === "inserted") after.unshift("const first = 0;");
  else after.shift();
  const patch = [
    ...(firstLine === "inserted"
      ? ["@@ -0,0 +1 @@", "+const first = 0;"]
      : ["@@ -1 +0,0 @@", `-${lines[0]}`]),
    ...(lone
      ? []
      : [
          firstLine === "inserted" ? "@@ -200 +201 @@" : "@@ -200 +199 @@",
          `-${lines[199]}`,
          "+const after200 = 0;",
        ]),
    "",
  ];
  return {
    patch: patch.join("\n"),
    context: { oldText: lines.join("\n") + "\n", newText: after.join("\n") + "\n" },
  };
}

const annotate = (comments: [number, Side?][]) =>
  comments.map(([lineNumber, side = "additions"]) => ({
    lineNumber,
    side,
    metadata: { id: `${side}${lineNumber}` },
  }));

export function mountFoldedDiff(settings: FoldedDiffSettings): FoldedDiff {
  const { viewMode = "unified", loader = true, comments = [], virtual = false } = settings;
  const { patch, context } = buildFile(settings);
  const host = document.createElement("div");
  host.id = "folded-diff";
  host.style.cssText = "height:400px;overflow:auto;width:700px";
  document.body.replaceChildren(host);
  const virtualizer = virtual ? new Virtualizer() : undefined;
  virtualizer?.setup(host);

  const { update, component } = mountReactive(PierreFileDiff, host, {
    file: { path: "lines.ts", patch, status: settings.whole ? undefined : "modified" },
    viewMode,
    virtualizer,
    disableSyntaxHighlighting: !settings.highlight,
    wordWrap: settings.wrap ?? false,
    lineAnnotations: annotate(comments),
    renderAnnotation: (annotation) => {
      const note = document.createElement("p");
      note.textContent = `Comment on ${annotation.lineNumber}`;
      return note;
    },
    loadFileContext: loader
      ? () => {
          folded.loads += 1;
          return new Promise<typeof context>((resolve, reject) => {
            folded.load = () => resolve(context);
            folded.fail = () => reject(new Error("offline"));
            folded.requests.push({ load: folded.load, fail: folded.fail });
          });
        }
      : undefined,
  });
  const folded: FoldedDiff = {
    loads: 0,
    load: () => {},
    fail: () => {},
    requests: [],
    comment: (...at) => update({ lineAnnotations: annotate(at.map((line) => [line])) }),
    nextFile: () => update({ file: { path: "next.ts", patch } }),
    scrollTo: (line, side) =>
      (component as PierreFileDiffHandle).scrollToLine(line, side, "instant"),
  };
  return folded;
}

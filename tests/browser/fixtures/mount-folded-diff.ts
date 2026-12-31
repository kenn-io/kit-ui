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
}

export interface FoldedDiff {
  loads: number;
  load: () => void;
  fail: () => void;
  comment: (...lines: number[]) => void;
  nextFile: () => void;
  scrollTo: (line: number, side?: Side) => boolean;
}

const lines = Array.from({ length: 600 }, (_, i) => `const line${i + 1} = 0;`);
const oldText = lines.join("\n") + "\n";
const newLines = [...lines];
newLines[9] = "const after10 = 0;";
newLines[399] = "const after400 = 0;";
newLines.splice(200, 0, "const added = 0;");
const context = { oldText, newText: newLines.join("\n") + "\n" };

const patch = [
  "@@ -10 +10 @@ first",
  "-const line10 = 0;",
  "+const after10 = 0;",
  "@@ -200,0 +201 @@",
  "+const added = 0;",
  "@@ -400,4 +401,4 @@",
  "-const line400 = 0;",
  "+const after400 = 0;",
  ...lines.slice(400, 403).map((line) => ` ${line}`),
  "",
].join("\n");

const annotate = (comments: [number, Side?][]) =>
  comments.map(([lineNumber, side = "additions"]) => ({
    lineNumber,
    side,
    metadata: { id: `${side}${lineNumber}` },
  }));

export function mountFoldedDiff(settings: FoldedDiffSettings): FoldedDiff {
  const { viewMode = "unified", loader = true, comments = [], virtual = false } = settings;
  const host = document.createElement("div");
  host.id = "folded-diff";
  host.style.cssText = "height:400px;overflow:auto;width:700px";
  document.body.replaceChildren(host);
  const virtualizer = virtual ? new Virtualizer() : undefined;
  virtualizer?.setup(host);

  const { update, component } = mountReactive(PierreFileDiff, host, {
    file: { path: "lines.ts", patch },
    viewMode,
    virtualizer,
    disableSyntaxHighlighting: true,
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
          });
        }
      : undefined,
  });
  const folded: FoldedDiff = {
    loads: 0,
    load: () => {},
    fail: () => {},
    comment: (...at) => update({ lineAnnotations: annotate(at.map((line) => [line])) }),
    nextFile: () => update({ file: { path: "next.ts", patch } }),
    scrollTo: (line, side) =>
      (component as PierreFileDiffHandle).scrollToLine(line, side, "instant"),
  };
  return folded;
}

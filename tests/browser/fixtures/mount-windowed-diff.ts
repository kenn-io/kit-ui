// Mounts a PierreFileDiff that draws only the rows near a small scroller, and
// counts how often a rendered row's line index is read.
import { Virtualizer } from "@pierre/diffs";
import { mount } from "svelte";
import { PierreFileDiff } from "../../../src/lib/pierre-diff.ts";

export interface WindowedDiff {
  indexReads: number;
  scrollToLine: (
    line: number,
    side?: "additions" | "deletions",
    behavior?: ScrollBehavior,
  ) => boolean;
  scrollToHunk: (hunkIndex: number, behavior?: ScrollBehavior) => boolean;
}

export function mountWindowedDiff(patch: string, viewMode: "unified" | "split"): WindowedDiff {
  const area = document.createElement("div");
  area.id = "windowed-diff";
  area.style.cssText = "height:200px;overflow:auto";
  const content = document.createElement("div");
  area.append(content);
  document.body.replaceChildren(area);

  const getAttribute = Element.prototype.getAttribute;
  let indexReads = 0;
  Element.prototype.getAttribute = function (name) {
    if (name === "data-line-index") indexReads++;
    return getAttribute.call(this, name);
  };

  const virtualizer = new Virtualizer({ overscrollSize: 0 });
  virtualizer.setup(area, content);
  const instance = mount(PierreFileDiff, {
    target: content,
    props: {
      file: { path: "big.txt", patch },
      viewMode,
      virtualizer,
      workerPool: null,
      disableSyntaxHighlighting: true,
      scrollViewportSelector: "#windowed-diff",
    },
  });
  return {
    get indexReads() {
      return indexReads;
    },
    set indexReads(value: number) {
      indexReads = value;
    },
    scrollToLine: (line, side, behavior) => instance.scrollToLine(line, side, behavior),
    scrollToHunk: (hunkIndex, behavior) => instance.scrollToHunk(hunkIndex, behavior),
  };
}

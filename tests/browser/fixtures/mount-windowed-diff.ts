// Mounts a PierreFileDiff that draws only the rows near a small scroller, and
// counts how often a rendered row's line index is read.
import { Virtualizer } from "@pierre/diffs";
import { mount } from "svelte";
import { PierreFileDiff } from "../../../src/lib/pierre-diff.ts";

export interface WindowedDiff {
  indexReads: number;
}

export function mountWindowedDiff(patch: string, viewMode: "unified" | "split"): WindowedDiff {
  const area = document.createElement("div");
  area.id = "windowed-diff";
  area.style.cssText = "height:200px;overflow:auto";
  const content = document.createElement("div");
  area.append(content);
  document.body.replaceChildren(area);

  const work: WindowedDiff = { indexReads: 0 };
  const getAttribute = Element.prototype.getAttribute;
  Element.prototype.getAttribute = function (name) {
    if (name === "data-line-index") work.indexReads++;
    return getAttribute.call(this, name);
  };

  const virtualizer = new Virtualizer({ overscrollSize: 0 });
  virtualizer.setup(area, content);
  mount(PierreFileDiff, {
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
  return work;
}

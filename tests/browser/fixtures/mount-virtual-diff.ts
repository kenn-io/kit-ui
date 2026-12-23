// Mounts a long PierreFileDiff in a scroller with a shared Virtualizer, as
// Forge's changed files view does.
import { Virtualizer } from "@pierre/diffs";
import { mount } from "svelte";
import { PierreFileDiff } from "../../../src/lib/pierre-diff.ts";

export function mountVirtualDiff(patch: string): void {
  const area = document.createElement("div");
  area.id = "virtual-diff";
  area.style.cssText = "height:600px;overflow:auto";
  const content = document.createElement("div");
  area.append(content);
  document.body.replaceChildren(area);
  const virtualizer = new Virtualizer();
  virtualizer.setup(area, content);
  mount(PierreFileDiff, {
    target: content,
    props: {
      file: { path: "big.txt", patch },
      virtualizer,
      workerPool: null,
      disableSyntaxHighlighting: true,
      scrollViewportSelector: "#virtual-diff",
    },
  });
}

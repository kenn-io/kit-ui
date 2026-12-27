// Mounts a PierreFileDiff whose comments and composer are plain text fields,
// the way an app builds them in `renderAnnotation`.
import type { DiffLineAnnotation } from "@pierre/diffs";
import type { ComponentProps } from "svelte";
import { PierreFileDiff } from "../../../src/lib/pierre-diff.ts";
import { mountReactive } from "./mount-reactive.svelte.ts";

type DiffProps = ComponentProps<typeof PierreFileDiff>;

export interface CommentedDiff {
  update: (next: Partial<DiffProps>) => void;
}

const field = (annotation: DiffLineAnnotation<unknown>): HTMLElement => {
  const { id } = annotation.metadata as { id: string };
  const box = document.createElement("div");
  const input = document.createElement("textarea");
  input.setAttribute("aria-label", id);
  const save = document.createElement("button");
  save.textContent = `Save ${id}`;
  box.style.cssText = "display:flex;justify-content:space-between";
  box.append(input, save);
  return box;
};

export function mountCommentedDiff(props: Partial<DiffProps>, width = 700): CommentedDiff {
  const host = document.createElement("div");
  host.style.width = `${width}px`;
  document.body.replaceChildren(host);
  const { update } = mountReactive(PierreFileDiff, host, {
    file: null,
    renderAnnotation: field,
    ...props,
  });
  return { update };
}

import { FileDiff, VirtualizedFileDiff, type FileDiffRenderProps } from "@pierre/diffs";

export function failNextFullContextRenderOnce(kind: "file" | "virtualized", message: string): void {
  const target = kind === "virtualized" ? VirtualizedFileDiff.prototype : FileDiff.prototype;
  const originalRender = target.render;
  let failed = false;
  target.render = function patchedRender(
    this: FileDiff<unknown> | VirtualizedFileDiff<unknown>,
    props: FileDiffRenderProps<unknown>,
  ) {
    if (!failed && props.oldFile) {
      failed = true;
      target.render = originalRender;
      throw new Error(message);
    }
    return originalRender.call(this, props);
  };
}

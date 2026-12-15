// Mounts ImageDiff with reactive props so image-diff.spec.ts can swap URLs
// without remounting the component. Served by the Vite dev server.
import { mount } from "svelte";
import ImageDiff from "../../../src/lib/components/ImageDiff.svelte";
import type { ImageDiffMode, ImageDiffSide } from "../../../src/lib/components/image-diff.ts";

export function mountImageDiff(
  target: HTMLElement,
  before: ImageDiffSide,
  after: ImageDiffSide,
  mode: ImageDiffMode = "two-up",
) {
  const props = $state({ before, after, mode });
  mount(ImageDiff, { target, props });
  return {
    setBeforeSrc: (src: string) => {
      props.before = { ...props.before, src };
    },
  };
}

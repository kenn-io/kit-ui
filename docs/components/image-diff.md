# ImageDiff

GitHub-style visual diff viewer for comparing a before image against an after
image across four modes: **2-up**, **Swipe**, **Onion skin**, and
**Difference**.

```svelte
<script lang="ts">
  import { ImageDiff, type ImageDiffMode } from "@kenn-io/kit-ui";

  let mode = $state<ImageDiffMode>("swipe");
</script>

<ImageDiff
  before={{ src: beforeURL, alt: "Published dashboard", label: "Published", meta: "42 KB" }}
  after={{ src: afterURL, alt: "New dashboard", label: "New", meta: "44 KB" }}
  bind:mode
/>
```

## Modes

- **2-up**: Side-by-side panels with tinted before/after borders, labels, natural pixel dimensions, and optional `meta`. Stacks to one column in narrow containers.
- **Swipe**: Both images overlaid on a single aligned canvas. Dragging horizontally across the stage or adjusting the range slider clips the before layer on the left and the after layer on the right.
- **Onion skin**: Both images overlaid with a `0%`–`100%` range slider controlling the after image's opacity.
- **Difference**: Both images compare independently on black and white backdrops with `mix-blend-mode: difference` and combine via `mix-blend-mode: lighten`, so identical pixels (opaque or transparent) cancel to black while color and transparency changes—including black, white, and gray pixels over transparent regions—stand out.

When both images report natural dimensions, Swipe, Onion skin, and Difference align both images 1:1 from the top-left corner inside a canvas sized to `max(width) × max(height)`, avoiding stretching when dimensions differ. Changing `before` or `after` clears the previous image while the new one loads so old and new images never mix.

## Props

| Prop               | Type                                     | Default                  | Notes                                                 |
| ------------------ | ---------------------------------------- | ------------------------ | ----------------------------------------------------- |
| `before`           | `ImageDiffSide`                          | —                        | `{ src, alt, label?, meta? }`                         |
| `after`            | `ImageDiffSide`                          | —                        | `{ src, alt, label?, meta? }`                         |
| `mode`             | `ImageDiffMode` (bindable)               | `"two-up"`               | `"two-up" \| "swipe" \| "onion-skin" \| "difference"` |
| `onmodechange`     | `(mode: ImageDiffMode) => void`          | —                        | Called when the user selects a different mode         |
| `beforeLabel`      | `string`                                 | `"Before"`               | Fallback label when `before.label` is omitted         |
| `afterLabel`       | `string`                                 | `"After"`                | Fallback label when `after.label` is omitted          |
| `modeLabels`       | `Partial<Record<ImageDiffMode, string>>` | `{}`                     | Overrides default mode labels                         |
| `modeAriaLabel`    | `string`                                 | `"Diff mode"`            | Accessible label for the mode segmented control       |
| `swipeAriaLabel`   | `string`                                 | `"Swipe position"`       | Accessible label for the Swipe range slider           |
| `opacityAriaLabel` | `string`                                 | `"Onion skin opacity"`   | Accessible label for the Onion skin range slider      |
| `errorLabel`       | `string`                                 | `"Unable to load image"` | Shown when an image fails to load                     |
| `class`            | `string`                                 | `""`                     | Extra CSS class on the root element                   |

## Modal viewing

To open image diffs inside the full-viewport modal viewer (with paging alongside plain images), pass `{ kind: "image-diff", label, before, after, initialMode? }` items to [MediaViewer](media-viewer.md).

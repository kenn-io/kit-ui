# ImagePreview

Image file preview panel: a contain-fit image centered on a checkerboard
backdrop, with click-to-expand into [MediaViewer](media-viewer.md) and a
built-in failure state. Extracted from Forge's diff rich preview
(`.diff-image-preview`).

```svelte
<script lang="ts">
  import { ImagePreview } from "@kenn-io/kit-ui";
</script>

<ImagePreview src={dataURL} alt="screenshot.png" />
```

The image keeps its natural size, never exceeds the panel (`max-width:
min(100%, 960px)`), and is capped at `maxHeight` (default `70vh`). An SVG
that declares only a `viewBox` has no natural size, so it fills the panel up
to the same 960px limit instead of collapsing to nothing. When the source fails to load, the
panel shows `errorLabel` instead of the browser's broken-image glyph. A
`src` change clears the previous image immediately and retries automatically.

When `expandable` (the default), the image is a zoom trigger: clicking it
(or focusing and pressing Enter) opens the image in MediaViewer, with pan
and zoom. Each expandable preview joins the page gallery, so the viewer
pages through the page's other displayed previews, markdown images, and
diagrams. Escape, a backdrop click, or the close button dismiss it. The
trigger name combines `expandLabel` with `alt`
so multiple previews are distinguishable to assistive technology. A magnifier
badge appears on hover/focus as the affordance.

## Props

| Prop           | Type                | Default                         | Notes                                                        |
| -------------- | ------------------- | ------------------------------- | ------------------------------------------------------------ |
| `src`          | `string`            | —                               | Remote, relative, or `data:`/`blob:` URL                     |
| `alt`          | `string`            | —                               | Alt text; also labels the expanded view                      |
| `maxHeight`    | `string`            | `"70vh"`                        | Any CSS length capping image height                          |
| `expandable`   | `boolean`           | `true`                          | Click-to-expand into MediaViewer                             |
| `errorLabel`   | `string`            | `"Unable to load image"`        | Shown when the image fails to load                           |
| `expandLabel`  | `string`            | `"Open image in expanded view"` | Action phrase prepended to `alt`                             |
| `closeLabel`   | `string`            | `"Close expanded image"`        | Accessible name of the viewer's close                        |
| `viewerLabels` | `MediaViewerLabels` | `{}`                            | Other expanded-view strings ([MediaViewer](media-viewer.md)) |

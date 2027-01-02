# MediaViewer

The expanded view for images, videos, Mermaid diagrams, and other static
content. It opens as a full-viewport modal: the panel is 90% of the
viewport width and height, with no pixel cap. The content can be dragged
to pan, zoomed with the wheel, trackpad pinch, two-finger touch pinch
(anchored at the cursor or between the fingers), keyboard (`+`/`=`,
`-`/`_`, `0`), or the zoom and reset buttons. Zoom starts at 0.4× to 8×
and rises past 1:1 CSS pixels for tall or wide screenshots. While
zoomed, arrow keys pan the image; releasing a two-finger pinch near 1×
snaps back to centered 1× so single-finger swipe paging works again.
Videos have no pan or zoom; see [Videos](#videos).

A double tap (or a mouse double-click inside the viewer) zooms in 2.5×
on that point, and a second one resets. iOS Safari reports a double tap's second tap only
as a `dblclick`, so the viewer handles both. At scale 1, a horizontal one-finger swipe pages to
the next or previous item; once zoomed, a swipe pans instead. On touch
devices (`(hover: none), (pointer: coarse)`) the viewer's buttons, the
inline Mermaid controls, and the markdown image expand button are 44px.

With more than one item, the viewer pages between them. The previous and
next buttons and unmodified Left/Right arrow keys (when not zoomed) step
through the list, wrapping at the ends, and a `2 / 5` counter shows the
position. Paging, or a different item taking the current index, resets
pan and zoom and returns focus to the dialog if the focused control
disappears. Escape, a backdrop click, or the close button closes the
viewer, and focus returns to the control that opened it. Images show a
spinner while loading and `errorLabel` if they fail to load.

```svelte
<script lang="ts">
  import { MediaViewer, type MediaViewerItem } from "@kenn-io/kit-ui";

  const items: MediaViewerItem[] = [
    { kind: "image", src: "/a.png", alt: "Before" },
    { kind: "image", src: "/b.png", alt: "After" },
  ];
  let open = $state(false);
  let index = $state(0);
</script>

{#if open}
  <MediaViewer {items} bind:index onclose={() => (open = false)} />
{/if}
```

## Items

```ts
type MediaViewerItem =
  | { kind: "image"; src: string; alt: string }
  | {
      kind: "image-diff";
      before: { src: string; alt: string; label?: string; meta?: string };
      after: { src: string; alt: string; label?: string; meta?: string };
      label: string; // visible caption and accessible name
      initialMode?: "two-up" | "swipe" | "onion-skin" | "difference";
      diffLabels?: ImageDiffLabels;
    }
  | {
      kind: "element";
      element: Element; // deep-cloned into the viewer; the original stays put
      label: string; // accessible name
      class?: string; // extra class on the content wrapper
      background?: string; // panel background behind this item
    }
  | {
      kind: "video";
      src: string; // the inline player's currentSrc; "" when it has none yet
      sources?: { src: string; type?: string }[]; // used when src is ""
      label: string; // accessible name
      currentTime?: number; // start position in seconds
      playing?: boolean; // start playing on display
      muted?: boolean; // start muted
      volume?: number; // start volume, 0 to 1
      onleave?: (state: {
        currentTime: number;
        playing: boolean;
        muted: boolean;
        volume: number;
      }) => void;
    };
```

An image's alt text (and an `image-diff` item's `label`) is also its visible
caption, centered at the top of the panel beside the close button. A long
caption wraps to two lines and then truncates; hovering shows the full text.
Images with blank alt text and element items get no caption, since element
labels such as "Mermaid diagram" are usually generic. The caption is hidden from
assistive tech because the dialog's name and the image's alt already carry the
text.

An `image-diff` item renders [ImageDiff](image-diff.md) inside a scrollable
panel area with no pan/zoom or reset button, so dragging the Swipe handle and
scrolling tall screenshots work without pointer conflict. Up, Down, Page Up, Page
Down, Home, End, and Space scroll it as soon as the viewer opens. The chosen diff mode
persists while paging between `image-diff` items during one open session and
resets when the viewer reopens. Keys `1`–`4` switch between 2-up, Swipe, Onion
skin, and Difference; arrow keys operate focused sliders and mode controls while
paging everywhere else.

Images keep their natural size when it fits and shrink to fit otherwise;
they never upscale. Videos fill the viewer instead (see [Videos](#videos)).
Element content that is an `svg` fills the available
space, keeping its aspect ratio through its `viewBox`.

An element item is deep-cloned each time it is shown, so it suits static
markup such as an SVG diagram. The clone has no event listeners, canvas
pixels, shadow roots, or live form and media state, and it repeats the
original's `id`s while both are in the document.

## Videos

A video item plays in a [VideoPlayer](video-player.md) rather than a
clone, because a cloned player loses its loaded data and position. Use
it in place of the browser's full screen: the video gets the 90%
panel while the page stays visible around it.

A VideoPlayer on the page already joins the page gallery and does the
handover below, so its expand control is all an app needs. Build video
items yourself only for another player, such as a plain `<video>`.

Playback hands over in both directions:

1. When opening, pause the inline player and pass its `currentSrc`,
   `currentTime`, `muted`, `volume`, and whether it was playing. An idle
   player (`preload="none"`) may have no `currentSrc` yet; pass `""` and
   its `sources`, and the viewer's browser picks one it supports. The
   viewer applies `muted` and `volume` at once, seeks to `currentTime`
   once the video's metadata loads, and starts playing if `playing` is
   true. Play or Pause pressed before the metadata loads replaces
   `playing`.
2. Each time the video leaves the viewer, the viewer pauses it and calls
   `onleave` with its position, `muted`, and `volume`. Apply them to the
   inline player, and play it if `state.playing` is true.

`state.playing` is true only when the user closed the viewer (Escape,
the backdrop, or the close button) while the video played. Paging away
pauses it and reports `false`, so the inline player does not start
behind the viewer. Paging back resumes, paused, from where it left,
with the sound the user set there. A
close from outside the viewer, such as `closeMediaViewerGallery()`,
also reports `false`. Each open starts fresh, including when a host
keeps the viewer mounted and closes it by emptying `items`: the next
open uses the items' own `currentTime` and `playing`.

```ts
const playing = !video.paused && !video.ended;
video.pause();
const item: MediaViewerItem = {
  kind: "video",
  src: video.currentSrc,
  label: "Screen recording",
  currentTime: video.currentTime,
  playing,
  muted: video.muted,
  volume: video.volume,
  onleave: (state) => {
    video.muted = state.muted;
    video.volume = state.volume;
    video.currentTime = state.currentTime;
    if (state.playing) void video.play();
  },
};
```

The player takes the video's input:

- A video grows or shrinks to the largest size that fits the viewer and
  keeps its shape, so a small clip fills the panel in one direction. The
  player is exactly the size of the picture, so the controls sit on it.
- There is no pan, zoom, double-tap zoom, or swipe paging on a video, and
  no reset button. A click on the picture plays or pauses it, drags work
  the player's sliders, and neither closes the viewer.
- While focus is in the player, the Left and Right arrow keys seek five
  seconds and do not page. The previous and next buttons still page.
  Escape still closes.
- The player's full-screen button stays, for a user who wants the whole
  screen. Its expand control is hidden, since the viewer is already the
  expanded view.

A video item has no caption, like an element item, and no caption
track.

An empty `items` list renders nothing. An `index` outside the list wraps
into range (`-1` is the last item), so the item, counter, and accessible
name always agree.

## Props

| Prop              | Type                                 | Default                                    | Notes                                              |
| ----------------- | ------------------------------------ | ------------------------------------------ | -------------------------------------------------- |
| `items`           | `MediaViewerItem[]`                  | —                                          | One item hides the paging controls                 |
| `index`           | `number` (bindable)                  | `0`                                        | Item on display                                    |
| `onclose`         | `() => void`                         | —                                          | Remove the viewer here                             |
| `onViewerOpen`    | `() => () => void`                   | push `"kit-media-viewer"` scope            | Suspend app shortcuts while open; returns restore  |
| `closeLabel`      | `string`                             | `"Close expanded view"`                    |                                                    |
| `resetLabel`      | `string`                             | `"Reset view"`                             |                                                    |
| `zoomInLabel`     | `string`                             | `"Zoom in"`                                |                                                    |
| `zoomOutLabel`    | `string`                             | `"Zoom out"`                               |                                                    |
| `previousLabel`   | `string`                             | `"Previous item"`                          |                                                    |
| `nextLabel`       | `string`                             | `"Next item"`                              |                                                    |
| `loadingLabel`    | `string`                             | `"Loading image"`                          | Announced while an image is loading                |
| `errorLabel`      | `string`                             | `"Unable to load image"`                   | Shown when an image fails to load                  |
| `videoErrorLabel` | `string`                             | `"Unable to load video"`                   | Shown when a video fails to load                   |
| `fallbackLabel`   | `string`                             | `"Expanded view"`                          | Accessible name when the item has none (empty alt) |
| `formatCounter`   | `(position, total) => string`        | `` `${position} / ${total}` ``             | Visible counter when paging                        |
| `formatLabel`     | `(label, position, total) => string` | `` `${label} (${position} of ${total})` `` | Accessible name when paging                        |

The dialog's accessible name is the item's alt text or label. When
paging, `formatLabel` builds it from that name and the position, and
`formatCounter` builds the visible `2 / 5` counter. Positions are
1-based. The integrations below take
the same strings as `viewerLabels: MediaViewerLabels`
(`initMarkdownImageViewer`, `initMarkdownMermaidRendering`, and
`ImagePreview`), so an app can localize the whole viewer.

## Page gallery

Everything in kit-ui that expands uses one page-wide gallery
(`utils/media-gallery`): `ImagePreview`, `VideoPlayer`, markdown images
(`initMarkdownImageViewer`), and Mermaid diagrams
(`initMarkdownMermaidRendering`). Expanding any of them opens MediaViewer
on it, with every other eligible item on the page in document order.

An item is eligible when it is currently displayed:

- It is connected and rendered. Items inside a `display: none` or
  `visibility: hidden` subtree (an inactive tab, a collapsed section) are
  skipped. Items scrolled out of view still count.
- It is in the same root and modal layer as the opened item: items
  inside an open `ShadowRoot` collect siblings in that shadow root,
  items inside a dialog (`aria-modal="true"`) page only within that
  dialog, and page content behind an open dialog is excluded.

The set is collected each time the viewer opens, so it reflects the page
as the user sees it at that moment.

Other expandable content can join the gallery:

```ts
import { openMediaViewerGallery, registerMediaViewerItem } from "@kenn-io/kit-ui";

registerMediaViewerItem(figure, () => ({ kind: "element", element: chart, label: "Chart" }));
button.onclick = () => openMediaViewerGallery(figure, { trigger: button });
```

`registerMediaViewerItem(element, item)` marks the on-page element; `item`
is called at open time, so it can describe the element's current
content. `openMediaViewerGallery(origin, options?)` mounts the viewer on
`document.body` (replacing an open one) and resolves to a close function.
`options` takes the label props (including `viewerLoadErrorLabel` and
`openOriginalLabel`), `trigger`, `onViewerOpen`, `onClose`, and
`onError`. The viewer component loads on first use: while it loads,
`trigger` (or `origin`) receives `data-kit-media-loading="true"` and
`aria-busy="true"`. If `origin` is removed or unregistered, or the user
clicks, focuses, types elsewhere, or presses Escape before it loads,
nothing opens. If loading the viewer module fails, a fallback dialog
shows `viewerLoadErrorLabel` with an "Open original" link when the item
has a direct URL. `closeMediaViewerGallery()` closes the open viewer,
and `unregisterMediaViewerItem(element)` removes an entry.

## Markdown images (`initMarkdownImageViewer`)

A post-processor for rendered markdown, the image counterpart of
[Mermaid rendering](mermaid.md). It watches a root for images, wraps each
in a hover expand button, and registers it with the page gallery.

```ts
// app entry
import "@kenn-io/kit-ui/theme.css";
import "@kenn-io/kit-ui/markdown-images.css"; // wrapper + expand button

import { initMarkdownImageViewer } from "@kenn-io/kit-ui";

const controller = initMarkdownImageViewer(document, {
  selector: ".markdown-body img", // default ".kit-markdown img"
});
// → { refresh(): void; disconnect(): void }
```

An image inside `<picture>` wraps the `<picture>` as a whole so its
`<source>` elements keep working. Left and right alignment (`align="left"`,
`align="right"`, or CSS `float`) carries over to the wrapper so text
keeps flowing around aligned images. An image wrapped by a link with no
other content keeps its link; the button sits beside it. Images inside
links with other content are left alone, and images smaller than the
expand button (28px on fine pointers, 44px on touch) omit the button so
small badges keep their normal click or link behavior. Calling
`disconnect()` unwraps enhanced images, removes their buttons, and
unregisters them from the gallery, so starting another controller on the
same root works cleanly. `onViewerOpen`, `viewerLabels`, and
`expandLabel` options match the viewer's. The button's accessible name
is `expandLabel`, plus `: <alt>` when the image has alt text. The
controller is SSR-safe: without a DOM it returns a no-op.

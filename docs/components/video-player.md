# VideoPlayer

A video player with its own control bar: play, mute, volume, the time, a
seek bar, playback speed, an expand control, and full screen. The expand control opens
the video in [MediaViewer](media-viewer.md), which pages through the
page's other images, diagrams, and videos. The browser's built-in
controls can't take an extra button, which is why kit-ui has its own
player.

```svelte
<script lang="ts">
  import { VideoPlayer } from "@kenn-io/kit-ui";
</script>

<VideoPlayer src={url} label="Screen recording of the new sidebar" />
```

The player fills the width of its container and takes the video's
height. Set a width on the container to size it. Pass `width` and
`height` when you know the video's dimensions ahead of time so the
player reserves its aspect ratio before metadata loads and avoids
layout shift.

## Requirements

VideoPlayer is built from [Video.js 10](https://videojs.org) custom
elements, so apps need the `@videojs/html` peer dependency:

```bash
bun add @videojs/html
```

The player imports only the Video.js controls it uses, never a packaged
skin, so apps don't ship the skins' code. Its styles come from its own
stylesheet, so it works under a Content Security Policy without
`'unsafe-inline'` in `style-src`.

## Expanded view

When `expandable` (the default), the player joins the page gallery and
its expand control, beside full screen, opens MediaViewer on it.

- The viewer plays the video from where the inline player was, and plays
  it if the inline player was playing. Mute and volume carry over both
  ways. The inline player pauses.
- When the video leaves the viewer, the inline player takes back its
  position. It resumes only if the user closed the viewer while the video
  played. Paging away pauses the video.
- Opening the viewer from any item pauses every expandable player on the
  page, because each one hands its playback to the viewer.
- If `src` or `sources` change while the viewer is open, the inline
  player keeps the new video at its start when the viewer closes. Only
  mute and volume carry back.
- The expand control hides while the player is in full screen. The viewer
  opens on the page, which full screen covers.

Set `expandable={false}` for a player that should not expand or join the
gallery. MediaViewer's own player is one.

## Controls

- The speed button steps through Video.js's speeds (0.2×, 0.5×, 0.7×, 1×,
  1.2×, 1.5×, 1.7×, 2×) and shows the current one.
- The browser remembers the last speed picked, in local storage under
  `kit-ui:video-playback-rate`. Every player on the site, including the
  expanded view, starts at that speed. Players already on the page keep
  their speed until they are shown again. Where storage is blocked, players
  start at 1×.
- A click on the picture plays or pauses. On a touch screen, a tap shows
  or hides the controls instead.
- The controls fade out during playback when the pointer is idle, and
  stay while one of them has keyboard focus.
- While focus is in the player:
  - Space or K plays and pauses, including when the seek bar or volume slider has focus.
  - M mutes.
  - F toggles full screen.
  - The Left and Right arrow keys seek five seconds.
- A spinner overlays the picture while the video buffers. If the video
  (or every entry in `sources`) fails to load, the controls hide and
  `errorLabel` shows in their place.
- A player narrower than 32rem (512px) uses the narrow layout of
  Video.js's own skin, so every control fits even a small 16:9 player:
  - Play, mute, the seek bar, and the time share one row at the bottom.
  - Speed, expand, and full screen move to the top-right corner.
  - The volume slider hides; the mute button stays.
- A player narrower than 22.5rem (360px) also hides the time. The seek
  bar still shows the position.
- A touch screen hides the volume slider and makes the buttons 36px, the
  size Video.js's skin uses.
- A player shorter than 5.5rem (88px), such as an ultrawide video in a
  narrow column, makes the buttons 24px so the bottom row and the corner
  group both fit. Below a 60px-tall picture they overlap.

The controls sit on the picture, so they are light on a dark scrim in
every theme. To change them, set `--video-control-color`,
`--video-control-muted-color`, `--video-control-scrim`,
`--video-control-hover`, or `--video-background`.

## Props

| Prop              | Type                               | Default                         | Notes                                                                |
| ----------------- | ---------------------------------- | ------------------------------- | -------------------------------------------------------------------- |
| `src`             | `string`                           | —                               | The video URL; or give `sources`                                     |
| `sources`         | `{ src: string; type?: string }[]` | `[]`                            | Sources in preference order; the browser plays the first it supports |
| `label`           | `string`                           | —                               | Accessible name of the video, and of the expanded view               |
| `poster`          | `string`                           | —                               | Image shown before playback                                          |
| `width`           | `number`                           | —                               | Intrinsic video width; pair with `height` to reserve aspect ratio    |
| `height`          | `number`                           | —                               | Intrinsic video height; pair with `width` to reserve aspect ratio    |
| `preload`         | `"none" \| "metadata" \| "auto"`   | `"metadata"`                    | The `<video>` preload hint                                           |
| `duration`        | `number`                           | —                               | Length in seconds to show until the video reports its own            |
| `expandable`      | `boolean`                          | `true`                          | Show the expand control and join the page gallery                    |
| `expandLabel`     | `string`                           | `"Open video in expanded view"` | Accessible name of the expand control                                |
| `controlsLabel`   | `string`                           | `"Video controls"`              | Accessible name of the control bar                                   |
| `errorLabel`      | `string`                           | `"Unable to load video"`        | Shown when the video fails to load                                   |
| `bufferingLabel`  | `string`                           | `"Loading video"`               | Announced while the video buffers                                    |
| `onViewerOpen`    | `() => () => void`                 | —                               | Suspend app keyboard handling while the viewer is open               |
| `viewerLabels`    | `MediaViewerLabels`                | —                               | Expanded-view strings ([MediaViewer](media-viewer.md))               |
| `video`           | `HTMLVideoElement` (bindable)      | —                               | The `<video>` element, for hosts that drive playback                 |
| `videoAttachment` | `Attachment<HTMLVideoElement>`     | —                               | Attached to the `<video>` element                                    |
| `class`           | `string`                           | —                               | Extra class on the player's root                                     |

Changing `src` or `sources` loads the new video, from the start.

A player with `preload="none"` knows nothing about its video until it plays,
so its bar reads `0:00 / 0:00`. A host that has the length from elsewhere can
pass it as `duration`. Only the time text changes: the seek bar stays off until
the video loads. Once the video reports its own length, that length replaces
`duration`, even if the two differ.

Video.js labels its own buttons ("Play", "Mute", "Enter fullscreen") in
English. kit-ui does not localize them yet.

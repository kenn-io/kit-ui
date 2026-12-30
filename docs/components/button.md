# Button

Action button with semantic **tone** × visual-weight **surface** × **size**
variants. Extracted from Forge's `ActionButton`.

```svelte
<script lang="ts">
  import { Button } from "@kenn-io/kit-ui";
</script>

<Button label="Save" tone="info" surface="solid" onclick={save} />
<Button label="Cancel" />
<Button label="Delete" tone="danger" surface="solid" />
```

## Props

| Prop                                                                   | Type                                                         | Default     | Notes                                                                                                   |
| ---------------------------------------------------------------------- | ------------------------------------------------------------ | ----------- | ------------------------------------------------------------------------------------------------------- |
| `tone`                                                                 | `"neutral" \| "success" \| "danger" \| "info" \| "workflow"` | `"neutral"` | Semantic color                                                                                          |
| `surface`                                                              | `"outline" \| "soft" \| "solid"`                             | `"outline"` | Visual weight                                                                                           |
| `size`                                                                 | `"sm" \| "md" \| "lg"`                                       | `"md"`      | `--control-height-sm` / `--control-height` (24px / 28px); `--control-height-lg` (36px) minimum for `lg` |
| `label`                                                                | `string`                                                     | —           | Button text                                                                                             |
| `shortLabel`                                                           | `string`                                                     | —           | Alternate compact label (hidden by default; reveal via CSS at narrow widths)                            |
| `type`                                                                 | `"button" \| "submit" \| "reset"`                            | `"button"`  |                                                                                                         |
| `disabled`                                                             | `boolean`                                                    | `false`     | Ignored while `busy` is set                                                                             |
| `focusableWhenDisabled`                                                | `boolean`                                                    | `false`     | Keep a disabled button focusable and block activation                                                   |
| `busy`                                                                 | `boolean`                                                    | `false`     | Spinner over the dimmed label; ignores clicks (see [Busy state](#busy-state))                           |
| `busyLabel`                                                            | `string`                                                     | —           | Accessible name while busy; falls back to `ariaLabel`, then `label`                                     |
| `title`, `ariaLabel`, `ariaDescribedby`, `ariaExpanded`, `ariaCurrent` |                                                              | —           | Accessibility passthroughs                                                                              |
| `class`                                                                | `string`                                                     | `""`        | Extra classes                                                                                           |
| `onclick`                                                              | `(event: MouseEvent) => void`                                | —           |                                                                                                         |
| `children`                                                             | `Snippet`                                                    | —           | Leading content (icons), or plain text                                                                  |
| `trailing`                                                             | `Snippet`                                                    | —           | Content after the label                                                                                 |

On a button without `label` or `shortLabel`, plain-text children sit on the
same baseline as `label` and shrink with an ellipsis on one line. To let text
children wrap, put them in an element. Children that hold any element, such as
an icon, and children beside a `label` keep their own layout. Put an icon in
children and the text in `label` to keep the text aligned with other buttons:

```svelte
<Button label="Merge request">
  <GitMergeIcon size="14" aria-hidden="true" />
</Button>
<Button>Merge request</Button>
```

Set `focusableWhenDisabled` with `disabled` when keyboard users need to reach
an explanation, such as text referenced by `ariaDescribedby`. The button uses
`aria-disabled`, keeps its disabled appearance, and blocks clicks and the form
submission they trigger, also in server-rendered HTML before the page's code has
loaded. While the button is not busy, clicks do not propagate
to ancestors. A direct `form.requestSubmit()` still submits the form. When
`busy` is set, the busy state takes precedence and clicks propagate.

## Busy state

Set `busy` while the button's action runs:

```svelte
<Button label="Refresh" busy={refreshing} busyLabel="Refreshing" onclick={refresh} />
```

- The button keeps its resting width, height, and position, so neighbors never
  move. The label and any icons stay in place at 35% opacity, and a
  [`Spinner`](spinner.md) sits over them at the button's center (10px for
  `sm`, 12px for `md`, 16px for `lg`) in the button's full text color. The
  spinner is centered in the button's box, so its place does not depend on the
  font, the line height, or a consumer rule that changes the button's
  `display` or padding. The spinner is positioned against the button, so do
  not set `position: static` on a busy button.
- The button keeps its full colors: no disabled dimming, and no hover or press
  feedback.
- `busy` takes precedence over `disabled`. While both are set the button
  renders as busy and stays focusable; when `busy` clears it becomes disabled.
- It sets `aria-busy` and `aria-disabled` and ignores clicks, including the
  form submission a click on a `type="submit"` button triggers. Clicks still
  propagate to ancestors, and a direct `form.requestSubmit()` still submits.
  It stays focusable, so keyboard focus is not lost.
- Its accessible name while busy is `busyLabel`, falling back to `ariaLabel`,
  then `label`.

Prefer `busy` over swapping the label text (which resizes the button). There
is no need to also set `disabled` to block clicks: `busy` already ignores them.

## Rounded ends

A round end removes horizontal room from a label: a corner of radius `r` on a
control of half-height `H` loses `r² (1 − π/4) / H` of width on average (`0px`
for square corners, `~0.25px` on a default `md` button, `~1.4px` on Pebble
`md`, and `~3px` on a 28px pill such as an `AdaptiveActionGrid` with
`itemRadius="pill"`).

- A label touching an end gets that curve loss back as a margin (`+Δ`).
- An edge icon (a direct `<svg>` child) pulls toward the round end by the same
  amount (`−Δ`), clamped so its side gap never gets smaller than its top and
  bottom gap. Pulling by `−Δ` instead of all the way to the full concentric
  circle keeps compact 14px stroke icons optically centered with the label rather
  than crowding the curve, and preserves the button's total width on
  icon + label buttons. Set `--kit-button-icon-size` if an icon differs from
  14px and hits the concentric floor (such as on `size="lg"`).

Square-cornered and low-radius themes are virtually unchanged. `FilterDropdown`,
`SelectDropdown`, `SegmentedControl`, and `MenuTrigger` apply the same curve
compensation when given a pill or large `--kit-control-radius`.

Give `--kit-control-radius` in `px`, using a large value such as `999px` for a
pill. WebKitGTK 2.52 miscomputes `rem` and `em` radii in the corner-ratio inset,
which makes the control wider than a `px` pill.

| Property                    | Default                                   | Notes                                        |
| --------------------------- | ----------------------------------------- | -------------------------------------------- |
| `--kit-button-radius`       | `--kit-control-radius`, else theme radius | Shared radius for both ends                  |
| `--kit-button-radius-start` | `--kit-button-radius`                     | Radius of the inline-start corners           |
| `--kit-button-radius-end`   | `--kit-button-radius`                     | Radius of the inline-end corners             |
| `--kit-button-icon-size`    | `14px`                                    | Edge icon size used for the concentric floor |

A split button sets the radius of its flat side to 0, so that side keeps
plain padding:

```css
.split-main {
  --kit-button-radius-end: 0px;
}
.split-menu {
  --kit-button-radius-start: 0px;
}
```

Overriding `border-radius` directly still changes the shape, but the
insets keep following the theme radius.

## Variant guide

Every tone × surface combination is styled (the base falls back to the
neutral-outline look, so nothing ever renders with browser-default chrome).
The intended pairings:

| Combination                                 | Use for                                                                          |
| ------------------------------------------- | -------------------------------------------------------------------------------- |
| `info` + `solid`                            | Primary submit / save                                                            |
| `neutral` + `outline`                       | Cancel / secondary (default)                                                     |
| `neutral` + `soft`                          | Low-emphasis secondary                                                           |
| `neutral` + `solid`                         | Strong monochrome emphasis (inverse surface)                                     |
| `success` + `solid`                         | Merge / confirm                                                                  |
| `success` + `soft`                          | Approve                                                                          |
| `danger` + `outline`                        | Close (neutral at rest; red tint + ink on hover, the shared 9/30/72 band recipe) |
| `danger` + `soft`                           | Request changes / low-emphasis destructive                                       |
| `danger` + `solid`                          | Destructive confirm                                                              |
| `info` / `success` / `workflow` + `outline` | Accent ink on the surface, tint on hover                                         |
| `workflow` + `soft` / `solid`               | Purple emphasis (approve workflows)                                              |

Solid surfaces use `var(--bg-surface)` as ink, so dark mode gets dark text on
the brighter dark-theme accents instead of low-contrast white.

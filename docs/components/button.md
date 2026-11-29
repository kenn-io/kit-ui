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

| Prop                                                    | Type                                                         | Default     | Notes                                                                        |
| ------------------------------------------------------- | ------------------------------------------------------------ | ----------- | ---------------------------------------------------------------------------- |
| `tone`                                                  | `"neutral" \| "success" \| "danger" \| "info" \| "workflow"` | `"neutral"` | Semantic color                                                               |
| `surface`                                               | `"outline" \| "soft" \| "solid"`                             | `"outline"` | Visual weight                                                                |
| `size`                                                  | `"sm" \| "md" \| "lg"`                                       | `"md"`      | 24px / 28px controls; 36px-minimum `lg` control                              |
| `label`                                                 | `string`                                                     | —           | Button text                                                                  |
| `shortLabel`                                            | `string`                                                     | —           | Alternate compact label (hidden by default; reveal via CSS at narrow widths) |
| `type`                                                  | `"button" \| "submit" \| "reset"`                            | `"button"`  |                                                                              |
| `disabled`                                              | `boolean`                                                    | `false`     |                                                                              |
| `busy`                                                  | `boolean`                                                    | `false`     | Spinner over the faded label; ignores clicks (see [Busy state](#busy-state)) |
| `busyLabel`                                             | `string`                                                     | —           | Accessible name while busy; falls back to `ariaLabel`, then `label`          |
| `title`, `ariaLabel`, `ariaDescribedby`, `ariaExpanded` |                                                              | —           | Accessibility passthroughs                                                   |
| `class`                                                 | `string`                                                     | `""`        | Extra classes                                                                |
| `onclick`                                               | `(event: MouseEvent) => void`                                | —           |                                                                              |
| `children`                                              | `Snippet`                                                    | —           | Leading content (icons)                                                      |
| `trailing`                                              | `Snippet`                                                    | —           | Content after the label                                                      |

## Busy state

Set `busy` while the button's action runs:

```svelte
<Button label="Refresh" busy={refreshing} busyLabel="Refreshing" onclick={refresh} />
```

- The button keeps its resting width, height, and position, so neighbors never
  move. The label and any icons stay in place at 10% opacity, and a
  [`Spinner`](spinner.md) sits at the button's center (10px for `sm`, 12px for
  `md`, 16px for `lg`) in the button's text color.
- The button keeps its full colors: no disabled dimming, and no hover or press
  feedback.
- It sets `aria-busy` and `aria-disabled` and ignores clicks, including the
  form submission of a `type="submit"` button. It stays focusable, so keyboard
  focus is not lost.
- Its accessible name while busy is `busyLabel`, falling back to `ariaLabel`,
  then `label`.

Prefer `busy` over swapping the label text (which resizes the button) or
setting `disabled` (which dims the spinner along with the button).

## Rounded ends

A round end takes horizontal room away from a label and pushes an icon
off-center. Button corrects each end by how round it is, as a weight of
`(r / half-height)²`. That weight is 0 for square corners, about 0.5 for
Pebble's `--radius-sm`, and 1 for a pill such as an `AdaptiveActionGrid`
with `itemRadius="pill"`.

- A label at an end gets back the curve's average lost width,
  `r² (1 − π/4) / half-height` (about 3px on a 28px pill).
- An icon (a direct `<svg>` child) at an end moves in until its gap to the
  edge matches its gap above and below, which centers it in the round end.
  The math assumes a 14px icon. Set `--kit-button-icon-size` for other sizes.

Square-cornered themes look the same as before. The icon-to-label `gap` is
unchanged.

| Property                    | Default                                   | Notes                                     |
| --------------------------- | ----------------------------------------- | ----------------------------------------- |
| `--kit-button-radius-start` | `--kit-control-radius`, else theme radius | Radius of the inline-start corners        |
| `--kit-button-radius-end`   | `--kit-button-radius-start`               | Radius of the inline-end corners          |
| `--kit-button-icon-size`    | `14px`                                    | Edge icon size the centering math assumes |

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

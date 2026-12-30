# Theming

kit-ui components read only CSS custom properties — there is no Tailwind and no
JS theme object. Import the tokens once at your app entry:

```ts
import "@kenn-io/kit-ui/theme.css";
```

## Dark mode

`theme.css` defines a light palette on `:root` and a dark palette on
`:root.dark`. Toggle by adding/removing the `dark` class on `<html>`:

```ts
document.documentElement.classList.toggle("dark", prefersDark);
```

## Tokens

| Group       | Variables                                                                                                                                                                                                                                  |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Backgrounds | `--bg-primary`, `--bg-surface`, `--bg-surface-hover`, `--bg-inset`                                                                                                                                                                         |
| Borders     | `--border-default`, `--border-muted`                                                                                                                                                                                                       |
| Text        | `--text-primary`, `--text-secondary`, `--text-muted`                                                                                                                                                                                       |
| Accents     | `--accent-blue`, `--accent-amber`, `--accent-purple`, `--accent-green`, `--accent-red`, `--accent-teal`, `--accent-orange`, `--accent-note`                                                                                                |
| Status      | `--status-waiting` (StatusDot "your turn" bubble)                                                                                                                                                                                          |
| Shadows     | `--shadow-sm`, `--shadow-md`, `--shadow-lg`, `--overlay-bg`                                                                                                                                                                                |
| Cards       | `--card-border` (the default Card edge: midway between `--border-muted` and `--border-default` in light, `--border-muted` in dark)                                                                                                         |
| Popovers    | `--bg-popover`, `--border-popover` (popover fill and edge; lighter in dark), `--bg-modal` (Modal fill, plain in dark), `--border-modal` (Modal edges when an app sets it), `--text-muted-popover` (dark: their own muted ink)              |
| Controls    | `--border-control` (text field and calendar today edge; stronger in dark popovers), `--border-choice` (checkbox and radio edge)                                                                                                            |
| Layout      | `--control-height`, `--row-pad-block`, `--edge-divider`, … (see Layout roles)                                                                                                                                                              |
| Spacing     | `--space-1` … `--space-8` (see Spacing)                                                                                                                                                                                                    |
| Radii       | `--radius-sm` (4px), `--radius-md` (6px), `--radius-lg` (8px)                                                                                                                                                                              |
| Fonts       | `--font-sans`, `--font-mono`                                                                                                                                                                                                               |
| Font sizes  | `--font-size-2xs` … `--font-size-2xl` (rem — see Typography), `--font-size-root`                                                                                                                                                           |
| Chrome      | `--header-height` (44px), `--nav-item-height` (34px), `--nav-subitem-height` (26px), `--status-bar-height` (24px), `--split-handle-size` (1px, read-only in apps)                                                                          |
| Selection   | `--selected-strong-bg`, `--selected-strong-edge`, `--selected-strong-weight`, `--selected-bg`, `--selected-edge`, `--selected-list-bg`, `--selected-nav-ring` (see Selected state)                                                         |
| Scrollbars  | `--scrollbar-size`, `--scrollbar-track-size`, `--scrollbar-inset`, `--scrollbar-min-thumb`, `--scrollbar-radius`, `--scrollbar-thumb`, `--scrollbar-thumb-hover`, `--scrollbar-thumb-active`, `--scrollbar-track` (see Overlay scrollbars) |

Semantic accent usage: blue = info/primary, green = success, red = danger,
amber = warning, orange = a warning that is not a failure (StatusDot
`unclean`), purple = merged/workflow, teal = workspace. `--accent-orange`
defaults to a mix of the theme's amber and red; set it to pin a color.
`--accent-note` colors Markdown `[!NOTE]` alerts and defaults to
`--accent-blue`. Set it to a blue if your theme's `--accent-blue` is another
color. High contrast ignores it and uses its own `--accent-blue`.

Disabled controls read `--disabled-ink` and `--disabled-edge`. A disabled
solid button keeps a faint fill and edge in its tone at full opacity, with
`--disabled-ink` label text.

One deliberate exception to "tokens only": pure `#000`/`#fff` **inside
`color-mix()`** are permitted as shade math (darken-on-hover, derive an ink
from an accent) — they are arithmetic constants, not palette entries, and the
`raw-color` checker rule allows them. Standalone hex palette colors are still
off-limits outside `theme.css`.

## Selected state

One idiom marks the chosen option of a choice group: a raised pill. The
`--selected-strong-*` tokens draw it. SegmentedControl (including
DateRangePicker's mode tabs) and TopBar tabs use them, and apps reuse them for their own choice
groups (chart toggles, sort pickers) so selection looks the same
everywhere. In light the pill is the white surface lifted off the grey track
by a hairline and a soft shadow. In dark it is a lighter fill with a faint
edge, because the plain dark surface barely differs from the dark track.
Selected text is primary ink at `--selected-strong-weight`. Themes that set
`--shadow-raised` keep their own edge on the pill.

The quieter `--selected-bg` / `--selected-edge` pair marks a chosen control
without lifting it, and `--selected-list-bg` fills the current row of a
navigation list (the SettingsLayout nav and AppSidebar). It is unset by
default, so each component falls back to its own fill: SettingsLayout to
`--bg-inset` in light and `--bg-surface-hover` in dark, and AppSidebar to the
hover fill, so a sidebar-level `--bg-surface-hover` override reaches it.
Default dark sets it to `#1d1f28`, and sets
`--selected-nav-ring: 1px` to ring AppSidebar's current rows in
`--border-default`, resolved on the row. Default dark sets `--bg-sidebar`
and `--shadow-sidebar` so the sidebar sits on the page without a shadow; they
fall back to `--bg-surface` and `--shadow-raised`.

## Overlay scrollbars

`theme.css` defines the shared overlay scrollbar tokens used by `ScrollBox`,
`Table`, `VirtualTable`, scrollable dialogs, drawers, sidebars, dropdowns, and
any custom container using `overlayScrollbars`:

| Token                      | Default (light)                                              | Purpose                                             |
| -------------------------- | ------------------------------------------------------------ | --------------------------------------------------- |
| `--scrollbar-size`         | `6px`                                                        | Visible thumb thickness                             |
| `--scrollbar-track-size`   | `10px`                                                       | Hit-target thickness of the floating track          |
| `--scrollbar-inset`        | `2px`                                                        | Gap between the thumb and the container's edge      |
| `--scrollbar-min-thumb`    | `28px`                                                       | Minimum thumb length for very long scrollable areas |
| `--scrollbar-radius`       | `9999px` (`0px` in `terminal` and `zine`)                    | Thumb corner radius                                 |
| `--scrollbar-thumb`        | `color-mix(in srgb, var(--text-muted) 42%, transparent)`     | Resting thumb fill                                  |
| `--scrollbar-thumb-hover`  | `color-mix(in srgb, var(--text-muted) 68%, transparent)`     | Hovered thumb fill                                  |
| `--scrollbar-thumb-active` | `color-mix(in srgb, var(--text-secondary) 82%, transparent)` | Active/dragged thumb fill                           |
| `--scrollbar-track`        | `transparent`                                                | Track background                                    |

Overlay-scrolled viewports suppress native scrollbars (`scrollbar-width: none`,
`scrollbar-color: auto`, and `::-webkit-scrollbar { display: none }`) so
scrolling consumes 0px of layout width and never conflicts with theme
`scrollbar-color` rules. High-contrast mode raises thumb contrast automatically,
and `prefers-reduced-motion: reduce` disables fade transitions.

## Icons

theme.css draws every lucide icon with the same 1.2px line at any rendered
size, including a size set in CSS. The stroke does not scale with the icon
(`vector-effect: non-scaling-stroke` on the icon's shapes), so there is no
list of supported sizes.

**`strokeWidth` has no effect in the default theme.** Whatever a call site
passes, the icon draws the 1.2px line. The one exception is
`strokeWidth={0}`, which marks a filled icon: it stays unstroked.

The overflow icons (`ellipsis`, `ellipsis-vertical`) take a 1.6px stroke, so
their dots match the weight of the glyphs beside them. A dot's diameter is
the icon size / 12 plus 1.6px.

The rules sit at the lowest specificity. An identity theme's `--icon-stroke`
wins and is measured in lucide's 24-unit box, so under an identity theme the
line scales with the icon. An app rule also wins; to set a stroke in viewBox
units, it must turn the fixed line off on the shapes as well:

```css
.my-icon svg.lucide {
  stroke-width: 2;
}
.my-icon svg.lucide > * {
  vector-effect: none;
}
```

Size icons by context: 12px in chips, pills, and dense rows; 14px in
toolbars, menus, and icon buttons; 16px in the top bar; 24px for empty
states.

## Typography

One semantic scale for every form factor. Tokens are **rem** ("px-thinking,
rem-shipping": designed at px sizes, divided by 16) so text follows the user's
browser font-size preference in addition to zoom — the pattern used by Linear,
Primer, MUI, and Atlassian. The same tokens are redefined for **handheld touch
devices** (`(hover: none) and (pointer: coarse)` — pointer type, not viewport
width, per Adobe Spectrum's platform-scale reasoning), so **components never
write their own type media queries** and narrowing a desktop window never
resizes text:

| Token             | Desktop          | Touch            |
| ----------------- | ---------------- | ---------------- |
| `--font-size-2xs` | 0.625rem / 10px  | 0.75rem / 12px   |
| `--font-size-xs`  | 0.6875rem / 11px | 0.875rem / 14px  |
| `--font-size-sm`  | 0.75rem / 12px   | 0.9375rem / 15px |
| `--font-size-md`  | 0.8125rem / 13px | 1rem / 16px      |
| `--font-size-lg`  | 0.875rem / 14px  | 1.0625rem / 17px |
| `--font-size-xl`  | 1.125rem / 18px  | 1.25rem / 20px   |
| `--font-size-2xl` | 1.5rem / 24px    | 1.75rem / 28px   |

The touch bump follows platform convention (Apple HIG: 13pt desktop body vs
17pt mobile; Material body 16sp), and `md` reaching 16px stops iOS Safari from
auto-zooming focused inputs. Per-token jumps are ≈1.2×, far inside the 2.5×
WCAG resize-text ceiling for swapped type. To force the touch scale outside a
real touch device (tests, demos, device emulation), add the `kit-type-touch`
class to `<html>`.

**Rules for consuming apps:**

- **Never pin the root**: no `html { font-size: 13px }` (or any px). Leave the
  root at 100% and put `font-size: var(--font-size-root)` on `body`.
  `kit-ui-check` flags pinned roots (`pinned-root-font-size`).
- px is still right for borders, radii, and most fixed chrome — the rem rule
  is for text.

**Migrating from an older two-scale system** (`--font-size-mobile-*`
is retired; `kit-ui-check` flags it as `legacy-mobile-type`): delete the
media-query swap and use the standard token —

| Old (inside `@media (max-width: 640px)`) | New (no media query) |
| ---------------------------------------- | -------------------- |
| `--font-size-mobile-xs`                  | `--font-size-xs`     |
| `--font-size-mobile-sm`                  | `--font-size-sm`     |
| `--font-size-mobile-body`                | `--font-size-md`     |
| `--font-size-mobile-title`               | `--font-size-xl`     |
| `--font-size-mobile-metric` / `-display` | `--font-size-2xl`    |

## Spacing

A small ladder for flex/grid gaps and padding. The values match the spacing
already used by consumer apps:

| Token       | Value | Token       | Value |
| ----------- | ----- | ----------- | ----- |
| `--space-1` | 2px   | `--space-5` | 12px  |
| `--space-2` | 4px   | `--space-6` | 16px  |
| `--space-3` | 6px   | `--space-7` | 24px  |
| `--space-4` | 8px   | `--space-8` | 32px  |

Deliberately **px**, not rem: text scales with the user's font-size preference,
but gaps and chrome shouldn't inflate with it (the same reasoning as borders
and radii). `kit-ui-check` flags `gap` values off the ladder
(`nonstandard-spacing`); 0/1px hairlines are exempt.

## Layout roles

Components read their sizes, padding, and edges through role tokens, the way
they read colors, so a row, a card, and a control match in every view that
draws one. An app sets its density once on `:root` instead of styling each
table, sheet, or dialog.

| Token                 | Default                                    | Used for                                                              |
| --------------------- | ------------------------------------------ | --------------------------------------------------------------------- |
| `--control-height`    | `max(28px, 1.75rem)`                       | Buttons, fields, selects, date triggers, and CopyButton in table rows |
| `--control-height-sm` | `max(24px, 1.5rem)`                        | The `sm` size of those controls, and FilterDropdown                   |
| `--control-height-lg` | `max(36px, 2.25rem)`                       | The `lg` minimum (form fields)                                        |
| `--card-pad-block`    | 12px                                       | Card, SettingsSection header, and Modal footer block inset            |
| `--card-pad-inline`   | 16px                                       | Their inline inset, and the Modal header and body                     |
| `--card-pad-compact`  | 8px 12px                                   | A `padding="sm"` Card                                                 |
| `--row-pad-block`     | 6px                                        | A table cell's block padding, and a StructuredList row's              |
| `--row-pad-inline`    | 10px                                       | A table cell's inline padding                                         |
| `--row-min-height`    | `--control-height` + 2 × `--row-pad-block` | A StructuredList row, worked out in the row                           |
| `--row-gap`           | 8px                                        | Between controls in a row, Card parts, a Modal footer                 |
| `--field-gap`         | 4px                                        | Between a FormField's label and its control                           |
| `--section-gap`       | 16px                                       | Between sections of a page or sheet                                   |
| `--group-gap`         | 24px                                       | Between groups of sections                                            |

A table cell reads `--row-text-offset` to drop its text onto the row's
controls; it defaults to half of `--control-height` minus one line, worked out
in the cell (see [Table](components/table.md#rows-with-controls)).

Control heights grow with the reader's text size, so a label stays inside its
control at a larger font, and never drop below today's px.

Edges take one strength per role. kit-ui leaves the roles unset: each
component falls back to an existing border token where it reads the role, so
a border token set on any ancestor (a popover, a dialog, a wrapper) still
reaches it. An app sets a role to pick another source; CSS of its own that
reads a role should give the same fallback.

| Token            | Default                                                            | Used for                                                                                                        |
| ---------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| `--edge-box`     | `--card-border`                                                    | A Card's outline and a SettingsSection's                                                                        |
| `--edge-divider` | `--border-muted`                                                   | Rules between rows and sections                                                                                 |
| `--edge-field`   | `--border-control`, or `--border-choice` for checkboxes and radios | Text fields, selects, typeaheads, date triggers, checkboxes, radios, and a ColorInput's well                    |
| `--edge-control` | `--border-default`                                                 | Buttons, outline icon buttons, menu triggers, FilterDropdown triggers, and borderless SegmentedControl segments |

A component whose edge differed before the roles keeps its old color as its own
fallback: SettingsSection and the ColorInput well fall back to `--border-default`,
and FilterDropdown to `--border-muted` (`--border-default` on hover).

## Interaction conventions

Three tokens keep interactive states uniform across the library (added in
the gyp8 normalization pass):

| Token                | Value                          | Used for                                 |
| -------------------- | ------------------------------ | ---------------------------------------- |
| `--focus-ring`       | `2px solid var(--accent-blue)` | THE keyboard focus indicator             |
| `--transition-fast`  | `0.12s`                        | hover/press color+background transitions |
| `--opacity-disabled` | `0.5`                          | disabled controls                        |

### Control context

Three inherited properties let a compound layout align mixed kit controls.
They are context inputs, not root theme tokens. A container sets them on the
item wrapper, and supported controls use their normal metrics when the
property is absent.

| Property                  | Role                                                 |
| ------------------------- | ---------------------------------------------------- |
| `--kit-control-height`    | Shared default control height                        |
| `--kit-control-font-size` | Shared default label size                            |
| `--kit-control-radius`    | Shared corner radius for the control's resting frame |

Give `--kit-control-radius` in `px`, using a large value such as `999px` for a
pill. WebKitGTK 2.52 miscomputes `rem` and `em` radii in the corner-ratio inset.

`AdaptiveActionGrid` owns these values for its children. `Button`,
`IconButton`, `SegmentedControl`, `FilterDropdown`, and `SelectDropdown` read
the properties. Explicit `Button` and `IconButton` size variants keep their
own height and type metrics. A consumer-defined compound layout may set the
same properties on a narrow wrapper, but apps should not define them on
`:root` because they are local control-group geometry.

### Identity tokens

A second tier of tokens carries the _feel_ of an identity rather than its
palette — themes retune these together (see Pluggable themes below). Tokens
whose call sites all share one value are declared on `:root` in `theme.css`;
the rest are **fallback-only**: never declared by the default pair, read as
`var(--token, <site default>)` so the default theme stays pixel-identical
and each call site keeps its own tuned default until a theme opts in.

| Token                                          | Default                                                                            | Used for                                                                                                                                                                                                                                                                                                                              |
| ---------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--border-width`                               | `1px` (declared)                                                                   | full-box control/surface borders (single-edge dividers stay 1px)                                                                                                                                                                                                                                                                      |
| `--press-transform`                            | `translateY(1px)` (declared)                                                       | `:active` on controls carrying `kit-control-states`                                                                                                                                                                                                                                                                                   |
| `--font-weight-medium/semibold/bold`           | `500/600/700` (declared)                                                           | every library font-weight                                                                                                                                                                                                                                                                                                             |
| `--transition-ease`                            | `ease` (fallback)                                                                  | hover/press easing everywhere `--transition-fast` is used                                                                                                                                                                                                                                                                             |
| `--transition-medium`                          | per site (fallback)                                                                | longer motion: DetailDrawer slide-in (`0.18s`)                                                                                                                                                                                                                                                                                        |
| `--letter-spacing-label`                       | per site (fallback)                                                                | uppercase label/eyebrow tracking                                                                                                                                                                                                                                                                                                      |
| `--label-transform`                            | `uppercase` (fallback)                                                             | label/eyebrow letter case (Chip, Card eyebrow, section and group labels); `none` renders sentence case                                                                                                                                                                                                                                |
| `--color-label-fill` / `--color-label-ink-mix` | `100%` (fallback)                                                                  | ColorLabel solid vs tinted pill (see [ColorLabel](components/color-label.md#theming))                                                                                                                                                                                                                                                 |
| `--line-height-prose`                          | `1.6` (fallback)                                                                   | comment/markdown body leading                                                                                                                                                                                                                                                                                                         |
| `--icon-stroke`                                | `2` (fallback)                                                                     | lucide `stroke-width`, applied by a `themes.css` rule under `[data-kit-theme]` only; the default pair picks the stroke per icon size instead (see Icons)                                                                                                                                                                              |
| `--radius-dot`                                 | `50%` (fallback)                                                                   | the small indicator dots (StatusDot, Chip/FilterDropdown dots, Timeline dots) and the Toggle knob — square pixels in the print/teletype identities                                                                                                                                                                                    |
| `--radius-toggle`                              | `999px` (fallback)                                                                 | the Toggle track — pill by default, square in terminal/zine, 2px in graphite                                                                                                                                                                                                                                                          |
| `--overlay-filter`                             | `none` (fallback)                                                                  | `backdrop-filter` on Modal / drawer / lightbox / palette scrims                                                                                                                                                                                                                                                                       |
| `--edge-highlight`                             | `transparent` (declared)                                                           | top-edge highlight inside a theme's own `--shadow-raised` and `--shadow-panel`; declared because an unset reference there would void the whole composite; no component reads it directly, so set it in both modes                                                                                                                     |
| `--shadow-raised`                              | `none` (fallback; the active SegmentedControl segment falls back to `--shadow-sm`) | controls that stand up: Button and ProviderButton, IconButton, CopyButton, FilterDropdown and SelectDropdown triggers, MenuTrigger, the Typeahead trigger, the active SegmentedControl segment (except borderless), a scrolled sticky Table header, AppSidebar                                                                        |
| `--shadow-raised-solid`                        | `--shadow-raised` (fallback)                                                       | solid Buttons in place of `--shadow-raised`, such as a softer top highlight that does not read as a bright line on a saturated fill; pressed or open, they still take `--shadow-sunken`                                                                                                                                               |
| `--bg-raised`                                  | `--bg-inset` (fallback)                                                            | resting fill of raised controls that otherwise fill with `--bg-inset`: neutral and danger outline Buttons, neutral soft Buttons, the SSO ProviderButton, FilterDropdown, SelectDropdown and Typeahead triggers, MenuTrigger, and AdaptiveActionGrid icon buttons; pressed or open controls keep `--bg-inset`                          |
| `--bg-card-raised`                             | `--bg-surface` (fallback)                                                          | raised Card fill in default dark uses `--bg-table-header`; Quiet dark uses `#212226`; other themes keep the surface fill                                                                                                                                                                                                              |
| `--shadow-sunken`                              | `none` (fallback)                                                                  | fields and pressed or open controls: TextInput and SearchInput, MentionTextarea (except embedded), the open Typeahead input, the SegmentedControl track (except borderless), pressed buttons and triggers, toggled IconButtons (`aria-pressed`), and open Button, IconButton, FilterDropdown, SelectDropdown and MenuTrigger triggers |
| `--shadow-panel`                               | per site (fallback)                                                                | panels: Card `raised` and MetricCard (`--shadow-sm`; MetricCard only at `level="raised"`, its default), the Table scroll wrapper (`none`)                                                                                                                                                                                             |
| `--bg-table-header`                            | `--bg-inset` (fallback)                                                            | TableHeaderCell background, such as a lit gradient                                                                                                                                                                                                                                                                                    |

**Focus**: every interactive element shows
`outline: var(--focus-ring)` on `:focus-visible` (offset 1px outside, or
−2px inset where the element sits flush inside a group). The 1px-outside
default is a single **global rule in theme.css** —
`:where([class^="kit-"], [class*=" kit-"]):focus-visible` — so components
don't declare it themselves; the `:where()` keeps it at zero class
specificity, meaning any scoped component rule (an inset offset, a
delegated `:focus-within` wrapper) overrides it regardless of stylesheet
order. Two consequences of the selector: the `kit-` class prefix is
reserved by the library, and a consumer element carrying a `kit-*` class
inherits the ring — that's the intended contract, not a leak. It must be a
real `outline`, never a `box-shadow` ring — the high-contrast theme
globally widens outlines
(`:root.high-contrast :focus-visible { outline-width: 3px }`) and
box-shadows would miss that. Text-entry fields are the one exception:
their _wrapper_ signals focus with an `--accent-blue` border via
`:focus-within` (TextInput, FindBar) since a ring around a chromeless inner
input reads as double chrome.

**Control states**: add `.kit-control-states` to a native button or other
native control whose layout and resting appearance belong to the consuming
component. The class applies `--press-transform` while active and
`--opacity-disabled` plus a disabled cursor for both native `disabled` and
`aria-disabled="true"`. It deliberately does not reset browser chrome or set a
transition. The consuming component keeps its native element, scoped styles,
actions, bindings, geometry, hover treatment, and transition properties.

```svelte
<button class="project-row kit-control-states" type="button" role="menuitem" onclick={moveProject}>
  Move to project
</button>
```

Use `Button` for ordinary actions. Prefer a purpose-built kit-ui component such
as `TableHeaderCell`, `SegmentedControl`, or `MenuItem` when the interaction
pattern already has one. `kit-ui-check` flags literal disabled opacity and
custom active transforms rather than rejecting native buttons.

**Popover chrome**: every transient floating surface (dropdown menus,
typeahead lists, filter panels, the range-picker panel, tooltips, toasts,
FindBar) uses the same card, shipped as the **`.kit-popover-card`** class
in theme.css: `border: 1px solid var(--border-popover); border-radius:
var(--radius-md); box-shadow: var(--shadow-lg); background:
var(--bg-popover)`. Reuse the class for custom popovers — `kit-ui-check`
flags a hand-written copy of the recipe (`hand-rolled-popover-card`).

In dark, the card also redefines `--bg-surface-hover` for everything inside
it: 8% of `--text-primary` over `--bg-popover`. The page's hover fill is
darker than the popover surface, so without this a hovered row would read as
a dent. `--selected-bg` and `--selected-list-bg` follow the same fill.
`--bg-inset` is unchanged, so a well inside a popover is still darker than
the popover. Content in a custom popover gets this from the class; do not
hard-code a hover color there.

The dark card redefines `--text-muted` too, to `--text-muted-popover`: the
theme's muted ink mixed 25% toward `--text-primary`. Muted ink is tuned for
the page surface, and on a hovered row in the lighter popover it fell to
3.7:1. With the mix, muted text has about the contrast it has on the page
while a row rests, and at least 4.5:1 on the hover fill. A theme that wants
a different muted ink in popovers sets `--text-muted-popover` in its
`:root.dark` block.

An unchecked checkbox or radio is nothing but its outline, so its edge has a
token of its own. `--border-choice` mixes `--text-primary` 58% over
`--bg-surface`, or over `--bg-popover` in the dark card. That is at least 3:1 in
every built-in theme on a card, the page, an inset area and a hovered row. In
zine and in high contrast, outside the dark card, it is `--border-control`,
which is well above 3:1 there. A theme can set it in its `:root` block. A theme or popover that sets
`--border-control` to change these edges must now set `--border-choice` too.

The dark card redefines `--border-control` as well, the edge of a text field
and the calendar's today ring: `--text-primary` mixed
50% over `--bg-popover`. The
default border sits at about 1.1:1 on the popover and its hover fill, under
the 3:1 a control's edge needs; the mix clears 3:1 on the popover and comes
within 0.1 of it on the hover fill.

Outside high contrast, the dark card also redefines `--border-muted` and
`--border-default`, to `--border-muted-popover` and
`--border-default-popover`: the theme's borders mixed 20% and 25% toward
`--text-primary`. The page's borders sit at about 1.1:1 on the popover, so
dividers and the edges of pills and keys vanished; the mixes give at least
1.7:1 and 2.2:1. A theme sets either in its `:root.dark` block to change it.

The Modal panel keeps its own radius, takes `--border-popover`, and gets
the same muted ink, but fills with `--bg-modal`: the popover fill in light,
and the plain surface in dark. A dialog dims the page, so the scrim already
sets it apart and the lighter fill glares against it. Popovers keep the
lighter fill, since they sit over a page that is not dimmed. The panel's
dark hover fill steps up from `--bg-modal`. An app that sets
`--border-modal` gives the panel's frame, its header band's edge, the base
of a toned band's edge, and the footer rule that edge instead. For example,
`:root.dark:not(.high-contrast) { --border-modal: var(--card-border); }`
gives a dark dialog the default card edge, so its frame matches the cards
on the page while popovers keep their lighter edge, and leaves high
contrast's strong edges alone. Left unset, they follow `--border-popover`
wherever it is set.

**Stacking**: three z tokens in theme.css order the layers —
`--z-popover` (1000, trigger-anchored fixed popovers), `--z-overlay`
(1000, full-screen overlays and the flash stack; popovers opened from
inside an overlay are later siblings in its stacking context, so equal z
suffices), `--z-tooltip` (1100, above everything). Use the tokens rather
than raw numbers so an app that must slot its own chrome between layers
can retune them in one place; `AppSidebar` and its narrow bar sit one below
`--z-overlay`, so overlays stay above them after a retune.

**Escape layering**: Escape closes one layer per press. Popovers
(`dismissable`) and overlays (`escapeLayer`) share one stack, and Escape goes
only to the layer opened last: a dropdown inside a modal closes before the
modal, and a modal opened over a drawer or a dropdown closes before them. A
search field that clears itself claims the key with `preventDefault` first,
and the stack leaves that press alone. [Escape](escape.md) has the full rule
for apps, including drafts, saves, and selected rows.

Chrome and positioning are separate contracts. _Trigger-anchored_ popovers
(SelectDropdown, Typeahead, FilterDropdown, DateRangePicker, Tooltip)
additionally position with `position: fixed` via `floatingPopoverStyle` —
repositioning on scroll, resize, and their own content resizing — so they
can never be clipped by an overflow-hidden ancestor. Two surfaces share the
chrome but not the anchoring: **FindBar**'s floating variant positions
itself absolutely inside a `position: relative` container (insets/stacking
customized via its `--kit-find-bar-*` custom properties — no app-side
positioning wrapper), while its pinned default is normal-flow container
chrome and carries no popover card at all; **FlashBanner** is a
viewport-centered fixed stack.
(Caveat as always: a transformed/filtered ancestor re-parents fixed
descendants.)

**Disabled**: controls set `opacity: var(--opacity-disabled)`. Two
deliberate exceptions: Calendar's disabled day _cells_ stay lighter (0.35 —
a month of them at 0.5 is heavy) and RefreshControl's busy button stays at
0.75 so the spinner remains visible.

## Semantic tones (`data-kit-tone`)

The tone system — the mapping from `info | success | warning | danger` to
an accent color, plus the tinted-band recipe built on it — lives **once**
in theme.css as a public contract. An element opts in with
`data-kit-tone="…"`:

```html
<div data-kit-tone="danger">…</div>
```

The attribute resolves `--kit-tone` to the matching `--accent-*`, and three
recipe tokens derive the standard toned surface from it (declared on the
same selector because `var()` inside a custom property resolves where the
property is declared — see the comment in theme.css):

| Token                | Recipe                           | Role                     |
| -------------------- | -------------------------------- | ------------------------ |
| `--kit-tone-band-bg` | 9% tone into `--bg-surface`      | tinted band background   |
| `--kit-tone-border`  | 30% tone into `--border-default` | band / segment border    |
| `--kit-tone-ink`     | 72% tone into `--text-primary`   | AA-safe text on the band |

Modal's header band, FlashBanner's toned banners, and SegmentedControl's
toned segments all read these tokens, so the ratios cannot drift per
component. Components with a genuinely different tint (SegmentedControl's
12%-toward-transparent active fill, the dismiss-hover mixes) express it as
a local `color-mix(… var(--kit-tone) …)` — different recipe, same map.
Consumer markup may use `data-kit-tone` + the tokens directly; both the
attribute name and the three tokens are stable API. Custom properties
inherit, so a toned container's descendants see the resolved values.

Two other shared rules live alongside it in theme.css: `.kit-sr-only`
(visually hidden, screen-reader visible) and the `kit-spin` keyframes
(every rotating indicator).

## Breakpoints

CSS custom properties can't parameterize media queries, so the shared
breakpoints live in code (`src/lib/breakpoints.ts`) and by convention in CSS.
These come from established consumer layouts and are the **only** widths that should
appear in `@media` rules (`kit-ui-check` enforces this):

| Name      | Width   | Meaning                                      |
| --------- | ------- | -------------------------------------------- |
| `compact` | ≤ 640px | phones — single-column layout                |
| `medium`  | ≤ 760px | small tablets — split panels collapse        |
| `wide`    | ≤ 900px | narrow desktop — secondary sidebars collapse |

Width breakpoints are **layout-only**. Type never changes with viewport
width — the scale is keyed to coarse pointers (see Typography above), so a
narrowed desktop window reflows but keeps desktop type.

Non-width queries: `MEDIA.touch` (`(hover: none), (pointer: coarse)`) for
touch affordances, `MEDIA.reducedMotion` to guard animation.

In CSS, write the value inline with the standard pixel counts (for layout —
type sizes need no media queries at all, see Typography above):

```css
@media (max-width: 640px) {
  .toolbar {
    flex-direction: column;
  }
}
```

In JS/Svelte, use `MediaQuery` from svelte/reactivity with the exported
strings:

```svelte
<script lang="ts">
  import { MediaQuery } from "svelte/reactivity";
  import { MEDIA } from "@kenn-io/kit-ui";

  const compact = new MediaQuery(MEDIA.compact);
</script>

{#if compact.current}<MobileNav />{:else}<Sidebar />{/if}
```

On touch devices, keep hit targets ≥ 32px; the type scale resizes itself on
coarse-pointer devices (not at any width), and `KbdBadge` hides itself on
coarse pointers.

## Overriding

kit-ui's base tokens sit in CSS cascade layers, declared at the top of
`theme.css` (and `brand.css`):

```css
@layer kit.tokens, kit.app, kit.host;
```

- `kit.tokens` holds the base light, dark and touch-type tokens.
- `kit.app` is where an app retunes those base tokens.
- `kit.host` holds a host page's theme ([Host theme](#host-theme)).

A later layer beats an earlier one whatever the selectors, and an unlayered
rule beats every layer. Named themes (`themes.css`), high contrast, and
component styles stay unlayered, so they keep their usual order.

Retune the base palette in `kit.app`, so a host's theme can still replace it:

```css
@layer kit.app {
  :root:not(.dark) {
    --accent-blue: #0a66c2; /* rebrand the primary accent */
  }
}
```

Scope each retuned token to its mode. Selector specificity no longer orders
your rule against kit-ui's, so a token set on plain `:root` applies in dark
mode too, over kit-ui's dark value. If your CSS can load before `theme.css`,
repeat the `@layer kit.tokens, kit.app, kit.host;` statement at its top: the
first file to name a layer fixes the order.

An unlayered override wins over every layer, including a host's theme. Use
one for a value the app must keep in every theme, or to retheme a subtree:

```css
.sidebar {
  --bg-surface: var(--bg-inset); /* retheme one region */
}
```

Some components additionally expose component-scoped knobs (all optional, with
defaults): the Typeahead reads `--typeahead-min-width`, `--typeahead-max-width`,
`--typeahead-control-height`, `--typeahead-control-padding`, and
`--typeahead-control-font-size`. Set them inline or from a parent style:

```svelte
<Typeahead --typeahead-max-width="420px" ... />
```

## App responsibilities

The library ships no global resets. Your app should provide its own base styles
(box-sizing, body font/color/background) — see `src/demo/demo.css` for the
minimal set the gallery uses:

```css
body {
  font-family: var(--font-sans);
  font-size: var(--font-size-root);
  color: var(--text-primary);
  background: var(--bg-primary);
}
```

## High contrast

`theme.css` also ships `:root.high-contrast` (and `:root.dark.high-contrast`)
overrides, adapted from agentsview: the neutral text/border tokens — and
`--accent-blue`, which colors links, focus rings, and filled accents — are
strengthened to clear WCAG AA, and `:focus-visible` outlines get thicker
(3px, offset 2px). The other accents and `--status-waiting` are
semantic/identity colors and are left unchanged so meaning is preserved.
Toggle by adding the `high-contrast` class to `<html>`; it stacks with
`dark`. The theme store below manages both classes for you.

## Pluggable themes

Beyond overriding individual tokens, whole alternate identities plug in via a
`data-kit-theme` attribute on `<html>`. A theme is **not** a palette swap: it
retunes shape (`--radius-*`), elevation character (`--shadow-*`), border
presence (`--border-*` and `--border-width`), hover feel
(`--bg-surface-hover`), motion (`--transition-fast/medium` speed **and**
`--transition-ease` character), press physics (`--press-transform`), focus
treatment (`--focus-ring`), typographic voice (`--font-sans`, the
`--font-weight-*` ladder, `--letter-spacing-label`, `--label-transform`,
`--line-height-prose`),
icon line weight (`--icon-stroke`), and overlay frosting (`--overlay-filter`)
together, and ships both a light and a dark variant so the dark-mode toggle
keeps working under any theme.

The built-in pack lives in the opt-in `themes.css` (the default light/dark
pair in `theme.css` is untouched by it):

```ts
import "@kenn-io/kit-ui/theme.css";
import "@kenn-io/kit-ui/themes.css"; // opt-in

import { KIT_THEMES, getThemeName, setThemeName } from "@kenn-io/kit-ui";

setThemeName("gallery"); // sets data-kit-theme="gallery" on <html>
setThemeName(null); // back to the default pair
```

`KIT_THEMES` exports metadata (`name`, `label`, `description`, and for the
workspace family `swatches`) for building a picker, and
[ThemePicker](components/theme-picker.md) is that picker ready-made. The
built-in themes:

| Name           | Identity                                                                                                                                                                                                                                                                                      |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `control-room` | Mission console: dense cool steel, signal cyan, 0.08s feedback, machined radii, DIN lettering (Bahnschrift / Avenir Next)                                                                                                                                                                     |
| `terminal`     | Quiet teletype: mono type, zero radius, flat borders-only elevation, `steps(1)` no-tween state changes, no press travel, phosphor mint dark / ink-on-paper light                                                                                                                              |
| `zine`         | Risograph poster: 2px ink borders, hard offset shadows, presses shove the card into its shadow (`translate(2px, 2px)`), poster weights (600/700/800), square corners, plain Helvetica                                                                                                         |
| `pebble`       | Soft clay: 10–20px radii, near-invisible borders, large diffuse shadows, halo focus, ease-out-expo squish press, frosted overlays, rounded face                                                                                                                                               |
| `gallery`      | Exhibition catalogue: old-style serif UI (Iowan / Palatino), paper neutrals, hairline 1.5 icon strokes, book leading, ink navy                                                                                                                                                                |
| `arctic`       | Glacier light: airy, near-borderless, tonal depth, generous radii, long decelerating glide, heavy overlay frost, geometric type (Avenir / Century Gothic)                                                                                                                                     |
| `ember`        | Last light: warm peach neutrals, burnt-orange primary, sun-tinted shadows, humanist type (Seravek / Trebuchet), pointer-tracking warm glow on buttons                                                                                                                                         |
| `graphite`     | Machined steel: 0.5px hairline borders, tight 2–4px radii, linear 0.06s response, no press travel, safety orange; deliberately keeps the base Inter                                                                                                                                           |
| `quiet`        | Calm workspace: platform system type, neutral surfaces layered inset < page < surface, one blue accent, sentence-case labels (`--label-transform: none`), depth tokens on (raised controls, sunken fields, ringed panels, lit table headers), AA muted text on every surface, no canvas decor |
| `slate`        | Workspace family: dim, not dark. A cool mist by day and a mid blue-gray by night, steel-blue accent                                                                                                                                                                                           |
| `manila`       | Workspace family: ledger paper. Warm paper by day and warm charcoal by night, ink-blue accent; the lowest-glare pair                                                                                                                                                                          |
| `evergreen`    | Workspace family: the map and the forest. Parchment by day and deep woods by night, a luminous teal accent, gold warnings                                                                                                                                                                     |

### The workspace family

`quiet`, `slate`, `manila`, and `evergreen` are one structure with four
palettes. They share quiet's system type, sentence-case labels, and depth
tokens, and differ only in color, so an app can let people choose among them
without its layout, type, or control shapes moving. They are exported as
`KIT_WORKSPACE_THEMES`, which is what `ThemePicker` offers by default.

Every palette in the family keeps the same promises, checked in
`tests/browser/quiet-theme.spec.ts`: surfaces layer inset < page < surface in
both modes, muted text clears WCAG AA on every surface, and the action color
clears AA both as link ink and under a solid button's label.

An app that restyles one of them should key shared overrides, such as its
own font stack, on `:root[data-kit-theme]` rather than on one name, so the
override holds whichever palette is chosen.

### Canvas decor

The workspace family paints no decor; its ground stays flat.

Each theme also paints the **app canvas** — the body, where `--bg-primary`
shows through — with an identity-specific ground: an engineering grid
(control-room), CRT scanlines plus a faint phosphor text bloom
(terminal dark), speckled recycled paper / a halftone dot matrix (zine),
matte clay grain (pebble), laid paper (gallery), ice sheen and auroras
(arctic), a dawn wash and ember horizon glow (ember), and brushed steel
(graphite). Raster textures are generated assets in `src/lib/textures/`
(WebP, ~650KB total across 7 files, tileable; dark modes get dedicated
dark-baked variants because washing a light texture toward a dark ground
crushes its grain), with light modes washed by a gradient layer so their
strength is tuned
in CSS. This works in any app that follows the base-styles convention of
`background: var(--bg-primary)` on `body` — the decor rules outrank that
shorthand on specificity. Raised surfaces (`--bg-surface`) stay flat:
the texture is the desk, not the paper you write on.

Themes additionally tint text selection (`::selection`) and scrollbars
(`scrollbar-color`) from their accent. High contrast strips all canvas
decor and text shadows.

### Pointer-tracking hover (ember)

Ember's buttons carry a tactile hover: a warm radial glow that follows the
cursor. The mechanics are split the same way as everything else here —
**Button publishes, the theme paints**. `Button.svelte` writes the
pointer's element-relative position to `--kit-pointer-x/y` on `pointermove`
(a no-op visually unless a theme reads them), and `themes.css` paints a
`radial-gradient(… at var(--kit-pointer-x) var(--kit-pointer-y))` on the
button's `::after` — only opacity and a slight scale ever animate, with
ember physics on the timing: a 0.18s ignite in, a 0.45s cool-off out. The
rules live under `@media (hover: hover)` (keyboard focus keeps the ring,
touch never sees a stale hotspot), reduced motion drops the transition, and
high contrast strips the overlay entirely. A custom theme can reuse the same two variables to
paint its own pointer-reactive treatment without touching components.

### Web fonts (`fonts.css`)

The theme voices above lean on platform-native faces (Avenir, Seravek,
Iowan…), which only exist on some OSes. The opt-in `fonts.css` bundles open
(SIL OFL) equivalents — latin subsets, ~290KB total, `font-display: optional` —
and each theme stack lists its bundled face ahead of the native stand-ins:

```ts
import "@kenn-io/kit-ui/fonts.css"; // opt-in, order-independent
```

| Family (bundled) | Feeds                                                                                      |
| ---------------- | ------------------------------------------------------------------------------------------ |
| Inter            | the base `--font-sans` (theme.css is untouched — this just makes its first choice resolve) |
| JetBrains Mono   | the base `--font-mono` and the `terminal` theme                                            |
| Barlow           | `control-room` (DIN lettering)                                                             |
| Arimo            | `zine` (metric-compatible Helvetica fallback)                                              |
| Nunito           | `pebble` (rounded)                                                                         |
| Lora             | `gallery` (old-style serif)                                                                |
| Figtree          | `arctic` (geometric)                                                                       |
| Cabin            | `ember` (humanist)                                                                         |

Italics are synthesized and non-latin scripts fall through to the platform
fallbacks in each stack. Licenses: `src/lib/fonts/OFL.txt`. Apps with their
own font pipeline can skip the file and self-host any of these families.

To keep text from painting in a fallback face before a font arrives, embed
the faces in the app's render-blocking stylesheet and hold the first paint
until they load. With Vite or SvelteKit, inline the font files as data URLs:

```js
build: {
  assetsInlineLimit: (file) => (file.endsWith(".woff2") ? true : undefined),
},
```

Then inline
[`hold-first-paint.js`](https://github.com/kenn-io/actions/blob/main/first-paint/hold-first-paint.js)
in each page's `<head>`, directly after `<meta charset>` and before any
stylesheet; a `script-src` Content Security Policy needs its hash. Embedding
puts every face `fonts.css` declares into that stylesheet (about 390KB as
base64), so an app that offers no theme pack can declare only Inter and
JetBrains Mono from `@kenn-io/kit-ui/fonts/*` instead. The demo
gallery does both (`vite.config.ts`), and CI runs the kenn-io/actions
`first-paint` check against its build.

### Authoring a custom theme

`setThemeName` accepts any string, so apps can define their own themes with
two CSS blocks (after importing `theme.css`):

```css
/* mode-independent structure + the light palette */
:root[data-kit-theme="acme"] {
  --kit-theme-name: acme;
  --radius-sm: 2px; /* ... shape, motion, focus, type */
  --bg-primary: #f4f6f4; /* ... full light palette */
}

/* the dark palette */
:root.dark[data-kit-theme="acme"] {
  --bg-primary: #101410; /* ... */
}
```

The marker must match the theme name, or a host page that embeds the app
can't select the theme.

Two cascade rules to respect (see the comment atop `themes.css`):

- The theme's light block outranks the base dark palette, so the dark block
  **must re-override every mode-dependent token** the light block sets
  (backgrounds, text, borders, accents, shadows, `--overlay-bg`,
  `--status-waiting`). Mode-independent tokens (radii, fonts, motion, focus
  style) are declared once in the light block.
- Never declare `color-scheme`; `theme.css` owns it. And keep high contrast
  winning: `themes.css` re-asserts the `high-contrast` values above any
  `data-kit-theme` — a custom theme file should copy those two blocks (or
  simply be imported before `themes.css`).

Depth is optional. The nine depth tokens (`--edge-highlight`,
`--shadow-raised`, `--shadow-raised-solid`, `--shadow-sunken`, `--shadow-panel`,
`--table-outline`, `--bg-table-header`, `--bg-raised`, `--bg-card-raised`) have
no effect until a theme sets them, so components keep today's look. The default
dark palette applies when `data-kit-theme` is absent or names an unknown saved
theme. It sets `--bg-table-header`, `--bg-raised`, and `--bg-card-raised`, plus
the sidebar and selection tokens in Selected state. Quiet dark fills raised Cards
with `#212226`. Other themes keep the surface fill for raised Cards,
even when they set `--bg-raised` for controls.
`--table-outline` draws a Table's edge, for themes whose `--shadow-panel` has
no ring. A theme that sets them can declare the composites
once in its light block, because each `var()` inside them resolves against the
root's current palette:

```css
:root[data-kit-theme="acme"] {
  --edge-highlight: #ffffff;
  --shadow-raised: inset 0 1px var(--edge-highlight), var(--shadow-sm);
  --shadow-raised-solid:
    inset 0 1px color-mix(in srgb, var(--edge-highlight) 25%, transparent), var(--shadow-sm);
  --shadow-sunken: inset var(--shadow-sm);
  --shadow-panel: 0 0 0 1px var(--border-muted), var(--shadow-raised);
  --bg-table-header: linear-gradient(var(--bg-surface), var(--bg-inset));
}

:root.dark[data-kit-theme="acme"] {
  --edge-highlight: rgba(255, 255, 255, 0.06);
  --bg-raised: var(--bg-surface-hover);
}
```

Solid Buttons take `--shadow-raised-solid`, or `--shadow-raised` when it is
unset. A bright highlight that suits a pale control reads as a hard line on a
saturated fill, so the example softens it to a quarter there.

Set `--bg-raised` where the inset well is darker than the page, as in most dark
palettes. Raised controls that would fill with `--bg-inset` then fill lighter
than the surface they sit on, instead of reading as wells. Fields, pressed or
open controls and other sunken surfaces keep `--bg-inset`.

Solid buttons render `--bg-surface` as their text color, so keep light-mode
accents deep enough for near-white text (≥ 4.5:1) and dark-mode accents
bright enough for near-black text — the same discipline as the defaults.

## Theme store

A tiny runes store that persists the appearance preference and keeps the
`<html>` classes in sync — no component needed:

```ts
import {
  initTheme,
  getThemeMode,
  setThemeMode, // "light" | "dark" | "system"
  isDark, // resolved appearance (system → OS)
  getHighContrast,
  setHighContrast,
  getThemeName,
  setThemeName, // pluggable theme (data-kit-theme), or null for default
  KIT_WORKSPACE_THEMES, // the four-palette family ThemePicker offers
} from "@kenn-io/kit-ui";

initTheme(); // once, at app startup (SSR-safe; no-op on the server)

setThemeMode("system"); // follow the OS, live via matchMedia
setHighContrast(true); // adds the high-contrast class
```

The mode persists to `localStorage` under `"kit-ui-theme"` (override with
`initTheme({ storageKey })`; high contrast persists under
`` `${storageKey}-high-contrast` `` and the theme name under
`` `${storageKey}-name` ``). Another tab's change to these keys updates
this tab. Pass `initTheme({ storage: "session" })` to keep them per tab,
so no other tab changes this one. In `system` mode a
`prefers-color-scheme` listener tracks OS changes until the mode is set
explicitly. The getters are reactive (`$state`-backed), so they can drive
templates directly. Storage-blocked contexts (private mode, sandboxed
iframes) degrade gracefully — the choice holds for the session in memory.

### Before the first paint

`initTheme` runs with the app's scripts, so a saved dark theme can open on a
light screen until they load. If the app builds with Vite, add this plugin:

```ts
// vite.config.ts
import { themeFirstPaint } from "@kenn-io/kit-ui/vite";

export default defineConfig({
  plugins: [svelte(), themeFirstPaint()],
});
```

It adds a small script file to the page's `<head>` that sets the saved mode,
high contrast, and theme name on `<html>` before the page is drawn. If the
host sets `__KIT_UI_HOST_THEME__`, it uses that name when no name is saved, or
when the host also offers a live choice through `__KIT_UI_HOST_THEME_CHOICE__`.

If you pass `storageKey` or `storage` to `initTheme`, pass the same values to
`themeFirstPaint`. A Content Security Policy must allow the script's origin in
`script-src`: `'self'` when the app serves its own files. It needs no hash. The
plugin runs only in builds, so the dev server can still show the light screen.

### Host theme

A host page that embeds an app can set the app's theme without changing how
the app looks on its own. The host defines two globals before the app's
scripts run:

```ts
globalThis.__KIT_UI_HOST_THEME__ = "quiet"; // fallback
globalThis.__KIT_UI_HOST_THEME_CHOICE__ = {
  // live choice
  subscribe(run) {
    run(currentTheme); // a theme name, a KitHostTheme, or null
    return onThemeChange(run); // returns an unsubscribe function
  },
};
```

Both are optional. `subscribe(run)` calls `run` at once, then on each change.
A theme counts as loaded only when the page's CSS sets `--kit-theme-name` on
`<html>` to that theme's name, so a custom theme needs a matching marker to be
selected.

The live choice can also define a theme the app does not ship, in kit-ui's
tokens (`KitHostTheme`):

```ts
run({
  name: "harbor", // letters, digits, - and _
  tokens: {
    light: { "--bg-primary": "#e9eef2", "--text-primary": "#17191c" },
    dark: { "--bg-primary": "#1a2128", "--text-primary": "#eef1f4" },
  },
});
```

If the page's CSS marks a theme of that name, the app's own theme applies and
the tokens are ignored. Otherwise the store adopts a stylesheet that sets the
tokens in the `kit.host` layer under `data-kit-theme` set to that name. Each
mode's map applies only in that mode. The host tokens beat kit-ui's base
tokens and the app's `kit.app` retuning, and lose to unlayered rules: high
contrast and the app's unlayered overrides still win. A token the host leaves
out keeps kit-ui's value. The store sets each value through the CSSOM and
drops `--kit-theme-name` and names that are not custom properties, so a value
cannot add rules or forge a theme marker. If the app's theme of that name
loads later, the store drops the host's sheet.
The browser must support adopted stylesheets; without them a `KitHostTheme`
falls back like an unloaded name.

The store picks the theme in this order:

- A live choice whose marker matches wins.
- Otherwise a live `KitHostTheme` applies in its own tokens.
- When the live choice is `null` or its theme isn't loaded, the fallback wins
  if the host set one; otherwise the app's saved theme applies.
- With only the fallback global and no live subscription, the app's saved
  theme wins and the fallback applies only when the app has none.

The host's theme never overwrites the app's saved choice in storage. The store
checks the live choice again when it changes, when mode or contrast changes,
when `<head>` changes, and when a stylesheet finishes loading. It doesn't poll,
so an edit inside an
adopted stylesheet takes effect on the next of those checks.

The store sets the result as `data-kit-theme` on `<html>` and keeps it through
mode and high-contrast changes. `getThemeName()` reports only the app's own
choice, and `getHostThemeName()` reads the fallback. The app must import the
theme's CSS (`themes.css` for the built-in pack) for the name to change
anything.

A host that lets people choose the theme owns that choice for every app it
shows. An app with its own `ThemePicker` should hide it when
`globalThis.__KIT_UI_HOST_THEME_CHOICE__` supplies a subscription or
`getHostThemeName()` returns a name, so one window never offers two pickers
that disagree.

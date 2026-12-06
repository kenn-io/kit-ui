# ThemePicker

Cards for choosing a [named theme](../theming.md#pluggable-themes). Each card
previews the theme's ground, surface, text, and action color in the current
mode, above its name. By default the picker offers the
[workspace family](../theming.md#the-workspace-family) and writes the choice
to the [theme store](../theming.md#theme-store), which persists it.

```svelte
<script lang="ts">
  import "@kenn-io/kit-ui/theme.css";
  import "@kenn-io/kit-ui/themes.css";
  import { initTheme, ThemePicker } from "@kenn-io/kit-ui";
  initTheme(); // once, at app startup
</script>

<ThemePicker />
```

The picker chooses the theme only. Light, dark, or system stays with
[ThemeToggle](theme-toggle.md); the two compose, since every theme has both
modes.

## Props

| Prop           | Type                             | Default                | Notes                                                                                        |
| -------------- | -------------------------------- | ---------------------- | -------------------------------------------------------------------------------------------- |
| `themes`       | `readonly KitThemeInfo[]`        | `KIT_WORKSPACE_THEMES` | The named themes on offer. A theme without `swatches` shows its label alone                  |
| `defaultTheme` | `ThemePickerDefault \| null`     | `KIT_DEFAULT_THEME`    | The choice that clears the named theme, listed first; `null` leaves it out                   |
| `value`        | `string \| null`                 | —                      | The chosen name, `null` for the default. Pass it when something other than the store owns it |
| `onchange`     | `(name: string \| null) => void` | —                      | Called with the new choice                                                                   |
| `ariaLabel`    | `string`                         | `"Theme"`              | Accessible name for the radio group                                                          |
| `class`        | `string`                         | `""`                   |                                                                                              |

## Styling

Set `--kit-theme-picker-selected-fill` to change the selected card background.

## Notes

- **An app with its own default look** passes `defaultTheme` with that
  look's label and colors, since `KIT_DEFAULT_THEME` describes kit-ui's
  default pair. An app whose base is one of the named themes, such as
  `quiet`, passes `defaultTheme={null}` and treats that name as the default.
- **A custom theme** joins the list as a `KitThemeInfo`; give it `swatches`
  with the four colors for each mode so its card previews it.
- **When a host owns the theme**, pass `value` and `onchange`. The picker
  then never touches the store: it shows `value` as chosen and reports each
  choice, and the host applies it. A host that declines a request, or
  answers later, keeps its `value`, and the picker stays on it.
- **Inside a host that sets a [host theme](../theming.md#host-theme)**, hide
  the app's own picker while `getHostThemeName()` returns a name.
- The cards are native radio inputs in a `radiogroup`, so arrow keys move
  the choice and Tab lands on the chosen card.

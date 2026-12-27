import type { Component } from "svelte";
import type { ButtonSize, ButtonSurface, ButtonTone } from "./button.js";
import type { IconButtonSize, IconButtonSurface, IconButtonTone } from "./icon-button.js";
export type ActionPresentation = "text" | "symbol";
export type ActionBarAlign = "end" | "start" | "between";
export type ActionIcon = Component<{
    size?: number;
    "aria-hidden"?: "true";
}>;
export interface ActionTextProps {
    presentation: "text";
    /** Concise verb-noun label (keep to 1–3 words). */
    label: string;
    /** Compact fallback label on narrow viewports. */
    shortLabel?: string;
    /** Optional leading icon rendered before the label. */
    icon?: ActionIcon;
    tone?: ButtonTone;
    surface?: ButtonSurface;
    size?: ButtonSize;
    type?: "button" | "submit" | "reset";
    busy?: boolean;
    busyLabel?: string;
    disabled?: boolean;
    focusableWhenDisabled?: boolean;
    title?: string;
    ariaLabel?: string;
    ariaExpanded?: boolean;
    class?: string;
    onclick?: ((event: MouseEvent) => void) | undefined;
}
export interface ActionSymbolProps {
    presentation: "symbol";
    /** Required icon rendered inside IconButton. */
    icon: ActionIcon;
    /** Required accessible name wired to IconButton's ariaLabel and default title. */
    label: string;
    title?: string;
    tone?: IconButtonTone;
    surface?: IconButtonSurface;
    size?: IconButtonSize;
    type?: "button" | "submit" | "reset";
    disabled?: boolean;
    ariaDisabled?: boolean;
    ariaExpanded?: boolean;
    ariaHaspopup?: "menu" | "listbox" | "dialog" | "grid" | "tree" | boolean;
    ariaControls?: string;
    ariaKeyshortcuts?: string;
    ariaPressed?: boolean;
    class?: string;
    onclick?: ((event: MouseEvent) => void) | undefined;
}
export type ActionProps = ActionTextProps | ActionSymbolProps;

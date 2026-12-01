import type { HTMLAttributes, HTMLButtonAttributes } from "svelte/elements";

export interface TabItem {
  id: string;
  label: string;
  disabled?: boolean;
  /** Muted count after the label, e.g. the number of changed files. */
  count?: number | string;
}

export type TabsActivation = "automatic" | "manual";

/** `underline` (default) draws padded tabs with an accent bar under the
 * selected one. `bare` keeps the behavior and drops the look, for tabs the
 * consumer styles itself, such as a compact browser-style strip. */
export type TabsVariant = "underline" | "bare";

/** Attributes Tabs sets on each tab button itself; consumers cannot
 * override them. `data-tab-id` is owned too. */
type TabOwnedAttribute =
  | "type"
  | "role"
  | "id"
  | "tabindex"
  | "disabled"
  | "aria-selected"
  | "aria-controls"
  | "aria-label"
  | "children";

/** Extra attributes and handlers for one tab button. `class` is added to
 * the tab's own classes, and `onclick` runs after Tabs selects the tab.
 * `preventDefault` in `onkeydown` skips Tabs' arrow-key handling, and an
 * `inert` or `hidden` tab is skipped like a disabled one. */
export type TabAttributes = Omit<HTMLButtonAttributes, TabOwnedAttribute>;

/** Extra attributes and handlers for the scrolling tab list. `class` is
 * added to the list's own classes; `onkeydown` and `onfocusout` run after
 * Tabs' own keyboard and focus handling. */
export type TabListAttributes = Omit<
  HTMLAttributes<HTMLDivElement>,
  "role" | "aria-label" | "aria-orientation" | "tabindex" | "children"
>;

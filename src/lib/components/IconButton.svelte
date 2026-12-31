<script module lang="ts">
  import type { IconButtonSize, IconButtonSurface, IconButtonTone } from "./icon-button.js";

  export type { IconButtonSize, IconButtonSurface, IconButtonTone };
</script>

<script lang="ts">
  import type { Snippet } from "svelte";
  import type { Attachment } from "svelte/attachments";

  interface Props {
    /** Accessible name — required, an icon carries no text of its own. */
    ariaLabel: string;
    /** Hover tooltip; defaults to the aria-label. */
    title?: string;
    /** sm = 24px, md = 28px square. */
    size?: IconButtonSize;
    /** Accent applied on hover (and to the pressed state). */
    tone?: IconButtonTone;
    /** Outline row actions; ghost is suited to toolbars. */
    surface?: IconButtonSurface;
    disabled?: boolean;
    /** Keep the button focusable while exposing and enforcing an unavailable state. */
    ariaDisabled?: boolean;
    /** For menu/popover triggers. */
    ariaExpanded?: boolean;
    /** For menu/popover triggers: the kind of popup (e.g. "menu", "dialog",
     * true). */
    ariaHaspopup?: "menu" | "listbox" | "dialog" | "grid" | "tree" | boolean;
    /** id of the element this button controls (pairs with ariaExpanded). */
    ariaControls?: string;
    /** The keyboard shortcut that also runs this action, in `aria-keyshortcuts`
     * form such as `Meta+B`. */
    ariaKeyshortcuts?: string;
    /** For toggle buttons — `true` renders the pressed (inset) look. */
    ariaPressed?: boolean;
    type?: "button" | "submit" | "reset";
    onclick?: ((event: MouseEvent) => void) | undefined;
    /** The icon (size 14 works well at both button sizes). */
    children: Snippet;
    class?: string;
    /** `{@attach}` on IconButton reaches its button, so a MenuTrigger or
     * Typeahead `attachment` can wire it as a popup trigger. */
    [attachment: symbol]: Attachment<HTMLButtonElement>;
  }

  let {
    ariaLabel,
    title = undefined,
    size = "md",
    tone = "neutral",
    surface = "ghost",
    disabled = false,
    ariaDisabled = false,
    ariaExpanded = undefined,
    ariaHaspopup = undefined,
    ariaControls = undefined,
    ariaKeyshortcuts = undefined,
    ariaPressed = undefined,
    type = "button",
    onclick = undefined,
    children,
    class: className = "",
    ...attachments
  }: Props = $props();

  // Until the page's code runs, nothing can stop the click on an unavailable
  // button that stays focusable, so the server sends one that does nothing.
  const inertOnServer = $derived(typeof window === "undefined" && ariaDisabled);

  // Runs in the capture phase, so no listener on this button or on a parent
  // sees the click of an unavailable button.
  function guardClick(event: MouseEvent) {
    if (!ariaDisabled) return;
    event.preventDefault();
    event.stopPropagation();
  }
</script>

<button
  {...attachments}
  type={inertOnServer ? "button" : type}
  class={[
    "kit-icon-button",
    "kit-control-states",
    `kit-icon-button--${size}`,
    `kit-icon-button--${tone}`,
    `kit-icon-button--${surface}`,
    className,
  ]}
  {disabled}
  title={title ?? ariaLabel}
  aria-label={ariaLabel}
  aria-expanded={ariaExpanded}
  aria-haspopup={ariaHaspopup}
  aria-controls={ariaControls}
  aria-keyshortcuts={ariaKeyshortcuts}
  aria-pressed={ariaPressed}
  aria-disabled={ariaDisabled || undefined}
  onclickcapture={guardClick}
  {onclick}
>
  {@render children()}
</button>

<style>
  .kit-icon-button {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    padding: 0;
    border: 0;
    background: transparent;
    box-shadow: var(--shadow-raised, none);
    border-radius: var(--kit-control-radius, var(--radius-sm));
    color: var(--text-muted);
    cursor: pointer;
    transition:
      background var(--transition-fast) var(--transition-ease, ease),
      color var(--transition-fast) var(--transition-ease, ease),
      box-shadow var(--transition-fast) var(--transition-ease, ease);
  }

  .kit-icon-button--outline {
    box-sizing: border-box;
    border: var(--border-width, 1px) solid var(--edge-control, var(--border-default));
    /* The edge replaces the raised depth at rest. */
    box-shadow: none;
    color: var(--text-secondary);
  }

  .kit-icon-button--sm {
    width: var(--control-height-sm);
    height: var(--control-height-sm);
  }

  .kit-icon-button--md {
    width: var(--kit-control-height, var(--control-height));
    height: var(--kit-control-height, var(--control-height));
  }

  .kit-icon-button:hover:not(:disabled):not([aria-disabled="true"]) {
    background: var(--bg-surface-hover);
    color: var(--text-primary);
  }

  .kit-icon-button:where(
    [aria-pressed="true"],
    [aria-expanded="true"],
    :active:not(:disabled):not([aria-disabled="true"])
  ) {
    box-shadow: var(--shadow-sunken, none);
  }

  .kit-icon-button[aria-pressed="true"] {
    background: var(--bg-inset);
    color: var(--text-primary);
  }

  .kit-icon-button:disabled,
  .kit-icon-button[aria-disabled="true"] {
    opacity: var(--opacity-disabled);
    cursor: default;
  }

  .kit-icon-button--success:hover:not(:disabled):not([aria-disabled="true"]) {
    color: var(--accent-green);
    background: color-mix(in srgb, var(--accent-green) 10%, transparent);
  }

  .kit-icon-button--danger:hover:not(:disabled):not([aria-disabled="true"]) {
    color: var(--accent-red);
    background: color-mix(in srgb, var(--accent-red) 10%, transparent);
  }

  .kit-icon-button--info:hover:not(:disabled):not([aria-disabled="true"]) {
    color: var(--accent-blue);
    background: color-mix(in srgb, var(--accent-blue) 10%, transparent);
  }

  .kit-icon-button--workflow:hover:not(:disabled):not([aria-disabled="true"]) {
    color: var(--accent-purple);
    background: color-mix(in srgb, var(--accent-purple) 10%, transparent);
  }

  .kit-icon-button--success[aria-pressed="true"] {
    color: var(--accent-green);
  }

  .kit-icon-button--danger[aria-pressed="true"] {
    color: var(--accent-red);
  }

  .kit-icon-button--info[aria-pressed="true"] {
    color: var(--accent-blue);
  }

  .kit-icon-button--workflow[aria-pressed="true"] {
    color: var(--accent-purple);
  }

  /* Keep the 24px/28px visual chrome compact in dense toolbars and rows while
   * expanding the tap target to 44px on touch/coarse-pointer devices. */
  @media (hover: none), (pointer: coarse) {
    .kit-icon-button::before {
      content: "";
      position: absolute;
      top: 50%;
      left: 50%;
      width: max(var(--kit-icon-button-touch-target, 44px), 100%);
      height: max(var(--kit-icon-button-touch-target, 44px), 100%);
      transform: translate(-50%, -50%);
    }
  }

  :global(.kit-type-touch) .kit-icon-button::before {
    content: "";
    position: absolute;
    top: 50%;
    left: 50%;
    width: max(var(--kit-icon-button-touch-target, 44px), 100%);
    height: max(var(--kit-icon-button-touch-target, 44px), 100%);
    transform: translate(-50%, -50%);
  }
</style>

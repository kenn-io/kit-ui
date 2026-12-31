<script module lang="ts">
  import type {
    ActionIcon,
    ActionPresentation,
    ActionProps,
    ActionSymbolProps,
    ActionTextProps,
  } from "./action.js";

  export type { ActionIcon, ActionPresentation, ActionProps, ActionSymbolProps, ActionTextProps };
</script>

<script lang="ts">
  import Button from "./Button.svelte";
  import IconButton from "./IconButton.svelte";

  // Keep props non-destructured so TypeScript preserves discriminated union narrowing.
  let props: ActionProps = $props();

  const textIconSize = $derived(
    props.presentation === "text" && props.size === "sm"
      ? 13
      : props.presentation === "text" && props.size === "lg"
        ? 16
        : 14,
  );
</script>

{#if props.presentation === "symbol"}
  {@const SymbolIcon = props.icon}
  <IconButton
    ariaLabel={props.label}
    title={props.title}
    size={props.size ?? "md"}
    tone={props.tone ?? "neutral"}
    surface={props.surface ?? "ghost"}
    type={props.type ?? "button"}
    disabled={props.disabled ?? false}
    ariaDisabled={props.ariaDisabled ?? false}
    ariaExpanded={props.ariaExpanded}
    ariaHaspopup={props.ariaHaspopup}
    ariaControls={props.ariaControls}
    ariaKeyshortcuts={props.ariaKeyshortcuts}
    ariaPressed={props.ariaPressed}
    class={props.class}
    onclick={props.onclick}
  >
    <SymbolIcon size={14} aria-hidden="true" />
  </IconButton>
{:else if props.icon}
  {@const LeadingIcon = props.icon}
  <Button
    label={props.label}
    shortLabel={props.shortLabel}
    tone={props.tone ?? "neutral"}
    surface={props.surface ?? "outline"}
    size={props.size ?? "md"}
    type={props.type ?? "button"}
    busy={props.busy ?? false}
    busyLabel={props.busyLabel}
    disabled={props.disabled ?? false}
    focusableWhenDisabled={props.focusableWhenDisabled ?? false}
    title={props.title}
    ariaLabel={props.ariaLabel}
    ariaExpanded={props.ariaExpanded}
    class={props.class}
    onclick={props.onclick}
  >
    <LeadingIcon size={textIconSize} aria-hidden="true" />
  </Button>
{:else}
  <Button
    label={props.label}
    shortLabel={props.shortLabel}
    tone={props.tone ?? "neutral"}
    surface={props.surface ?? "outline"}
    size={props.size ?? "md"}
    type={props.type ?? "button"}
    busy={props.busy ?? false}
    busyLabel={props.busyLabel}
    disabled={props.disabled ?? false}
    focusableWhenDisabled={props.focusableWhenDisabled ?? false}
    title={props.title}
    ariaLabel={props.ariaLabel}
    ariaExpanded={props.ariaExpanded}
    class={props.class}
    onclick={props.onclick}
  />
{/if}

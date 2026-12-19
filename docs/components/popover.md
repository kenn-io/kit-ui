# Popover

Click-anchored floating `.kit-popover-card` panel positioned via
`floatingPopoverStyle`, dismissed on outside `mousedown` or `Escape` (returning
focus to the trigger), with scroll fade and overlay scrollbars when content
exceeds available viewport height.

```svelte
<Popover bind:open ariaLabel="Display options">
  {#snippet trigger({ open, toggle })}
    <Action presentation="text" label="Display" ariaExpanded={open} onclick={toggle} />
  {/snippet}
  {#snippet children({ close })}
    <VStack gap="row">
      <Toggle bind:checked={compact} label="Compact rows" />
      <Action
        presentation="text"
        label="Done"
        size="sm"
        surface="solid"
        tone="info"
        onclick={close}
      />
    </VStack>
  {/snippet}
</Popover>
```

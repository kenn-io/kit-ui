# Action & ActionBar

`Action` pairs one intent with two explicit visual presentations (`"text"` and
`"symbol"`). `ActionBar` arranges actions into locked `status`, `secondary`,
and `primary` slots with wrapping and token spacing.

## Action

- `presentation="text"` renders a [Button](button.md) with a concise `label`
  (keep to 1–3 words) and an optional leading `icon`.
- `presentation="symbol"` renders an [IconButton](icon-button.md) with a
  required `icon` and required `label` wired to `ariaLabel` and `title`.

```svelte
<Action presentation="text" label="Add rule" icon={Plus} surface="solid" tone="info" />
<Action presentation="symbol" icon={Minus} label="Remove rule" tone="danger" surface="outline" />
```

## ActionBar

Replaces ad-hoc dialog and card footer flex rows. `ActionBar` accepts named
`status`, `secondary`, and `primary` snippets (no open `children`) and supports
`align` values `"end"` (default), `"start"`, and `"between"`.

```svelte
<ActionBar align="end">
  {#snippet status()}Saved 2m ago{/snippet}
  {#snippet secondary()}<Action presentation="text" label="Cancel" />{/snippet}
  {#snippet primary()}<Action
      presentation="text"
      label="Save"
      surface="solid"
      tone="info"
    />{/snippet}
</ActionBar>
```

# SectionHeading

Standard in-page section heading (`h2` or `h3`) using one typography scale,
optional tabular item `count`, and an `actions` snippet that keeps a consistent
minimum row height with or without trailing controls.

```svelte
<SectionHeading title="Members" count={4}>
  {#snippet actions()}
    <Action presentation="text" label="Add" icon={Plus} size="sm" />
  {/snippet}
</SectionHeading>
```

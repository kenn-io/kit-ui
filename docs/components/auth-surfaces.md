# Auth Surfaces

`PageFrame`, `FormField`, and `Notice` share the visual structure used by
application-owned account pages and hosted authentication screens. They only
render data and forward callbacks. Authentication, routing, permissions,
validation policy, and submission stay in the consuming application.

```svelte
<script lang="ts">
  import { FormField, Notice, PageFrame, type FieldState } from "@kenn-io/kit-ui";

  let email: FieldState = $state({
    id: "email",
    label: "Work email",
    value: "",
  });
</script>

<PageFrame title="Continue to Kenn">
  <Notice tone="info" message="Use your work account." />
  <FormField field={email} type="email" oninput={(value) => (email = { ...email, value })} />
</PageFrame>
```

## PageFrame

`PageFrame` accepts `title`, optional `description`, brand text or a logo URL,
and `children` and `footer` snippets. It owns only the centered page and card
layout without adding a page landmark. Its heading relationship gets a unique
default ID, while `headingId` remains available as an explicit override. Without
a logo, its visual mark is derived from the first character of `brandName`
without changing its authored case.

## FormField

`FormField` accepts either a shared `FieldState` object (defaulting to the `lg`
36px auth form input size) or plain scalar props (`label`, optional `id`,
bindable `value`, `error`, `disabled`, defaulting to the dense `md` input size
with an auto-generated `id`). Optional `hint` text (for format, limit, or
consequence facts) and `error` messages wire into `aria-describedby`
automatically. Pass `size` (`"sm" | "md" | "lg"`) to override either default.

```svelte
<FormField
  label="Branch"
  bind:value={branch}
  hint="Lowercase letters, digits, and slashes."
  error={branchError}
/>
```

An `action` snippet puts a control that acts on the whole field, such as "Add
argument", at the end of the label's line. A `children` snippet replaces the
text input with the field's own controls, stacked `--row-gap` apart; the
wrapper then becomes a `group` named by the label and described by the error,
and the first control should take `field.id` so the label points at it.

```svelte
<FormField field={args}>
  {#snippet action()}
    <Button size="sm" label="Add argument" onclick={addArgument} />
  {/snippet}
  {#each values as value, index (index)}
    <TextInput id={index === 0 ? args.id : undefined} {value} block ariaLabel="Argument" />
  {/each}
</FormField>
```

```ts
export interface FieldState {
  id: string;
  label: string;
  value: string;
  error?: string;
  disabled?: boolean;
}
```

## Notice

`Notice` takes a tone: `info`, `success`, `warning`, or `error` for status,
plus `note`, `tip`, and `important` for documentation callouts. It shows a plain
tone label so meaning does not depend on color; `toneLabel` can localize that
text.

The body is `message` (plain text) or the `children` snippet for rich content
such as links, code, and lists. `children` wins when both are passed. An `icon`
snippet replaces the tone dot; it is decorative, because the tone label carries
the meaning.

By default a notice is live: error notices use an alert role and other tones a
status role, so assistive tech announces them when they appear. A callout that
is part of the page content should pass `live={false}`, which renders it as a
`note` without `aria-live`.

```svelte
<Notice tone="tip" live={false} title="Faster reviews">
  {#snippet icon()}<LightbulbIcon />{/snippet}
  Run <code>bun run check</code> before pushing.
</Notice>
```

A card shows the tone label. An inline notice without an icon shows the label
above the message beside the dot. With an icon, the label is visually hidden but
available to screen readers. Choose an icon that conveys the notice's tone as a
visual cue. A title appears above the message in either variant.

```svelte
<Notice variant="inline" tone="error" message="Couldn't load credentials.">
  {#snippet icon()}<CircleAlertIcon />{/snippet}
</Notice>
```

| Prop          | Type            | Default   | Notes                                                             |
| ------------- | --------------- | --------- | ----------------------------------------------------------------- |
| `tone`        | `NoticeTone`    | `"info"`  | `info \| success \| warning \| error \| note \| tip \| important` |
| `variant`     | `NoticeVariant` | `"card"`  | `card` or `inline`                                                |
| `toneLabel`   | `string`        | tone name | Tone label; visually hidden inline with an icon                   |
| `title`       | `string`        | —         |                                                                   |
| `message`     | `string`        | —         | Plain-text body                                                   |
| `children`    | `Snippet`       | —         | Rich body; wins over `message`                                    |
| `icon`        | `Snippet`       | —         | Replaces the tone dot                                             |
| `live`        | `boolean`       | `true`    | `false` renders a static `note` callout                           |
| `actionLabel` | `string`        | —         | Shown with `onaction`                                             |
| `onaction`    | `() => void`    | —         |                                                                   |
| `class`       | `string`        | `""`      |                                                                   |

Markdown renders GitHub alert blockquotes (`> [!NOTE]`) with GitHub's icons
and the theme's closest colors. Its Note is blue and its Tip is green, while
Notice's `note` is gray and its `tip` is teal. See
[CodeBlock + Markdown](code-block.md#alerts).

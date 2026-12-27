# ConfirmDialog

Locked confirmation modal built on [Modal](modal.md) and
[ActionBar](action.md). Renders when `open` is true, locks backdrop and Cancel
dismissal while `busy`, and pairs a neutral Cancel action with a toned confirm
action.

```svelte
<ConfirmDialog
  open={confirmOpen}
  title="Revoke token"
  message="Requests using this token will fail immediately."
  confirmLabel="Revoke"
  tone="danger"
  onConfirm={revoke}
  onCancel={() => (confirmOpen = false)}
/>
```

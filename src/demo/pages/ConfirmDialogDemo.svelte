<script lang="ts">
  import { Button, ConfirmDialog, SegmentedControl } from "../../lib/index.js";
  import DemoSection from "../DemoSection.svelte";

  let revokeOpen = $state(false);
  let revoking = $state(false);
  let revokeError = $state<string>();
  let attempts = $state(0);

  let discardOpen = $state(false);
  let mergeOpen = $state(false);
  let method = $state("");
  let outcome = $state("None");

  // Stands in for a request: it runs until one of the buttons below ends it.
  function finishRevoke(failure?: string): void {
    revoking = false;
    revokeError = failure;
    if (failure) return;
    revokeOpen = false;
    outcome = "Token revoked";
  }
</script>

<DemoSection
  title="With a request"
  description="While the action runs, Escape, the backdrop and Cancel leave the dialog open. A failure shows in the dialog."
  code={`<ConfirmDialog
  open={revokeOpen}
  title="Revoke token?"
  message="Requests that use this token fail immediately."
  hint="Other tokens keep working."
  confirmLabel="Revoke token"
  busyLabel="Revoking token"
  busy={revoking}
  error={revokeError}
  onconfirm={revoke}
  oncancel={() => (revokeOpen = false)}
/>`}
>
  <Button
    label="Revoke token"
    onclick={() => {
      revokeError = undefined;
      revokeOpen = true;
    }}
  />
  <ConfirmDialog
    open={revokeOpen}
    title="Revoke token?"
    message="Requests that use this token fail immediately."
    hint="Other tokens keep working."
    confirmLabel="Revoke token"
    busyLabel="Revoking token"
    busy={revoking}
    error={revokeError}
    onconfirm={() => {
      attempts += 1;
      revokeError = undefined;
      revoking = true;
    }}
    oncancel={() => (revokeOpen = false)}
  >
    <div class="confirm-demo__request">
      <Button
        size="sm"
        label="Let it fail"
        disabled={!revoking}
        onclick={() => finishRevoke("The server did not answer.")}
      />
      <Button size="sm" label="Let it finish" disabled={!revoking} onclick={() => finishRevoke()} />
    </div>
  </ConfirmDialog>
  <p data-testid="confirm-attempts">Requests: {attempts}</p>
</DemoSection>

<DemoSection
  title="Discarding text"
  description="Name both answers. Escape gives the safe one, so only the discard button throws text away."
  code={`<ConfirmDialog
  open={discardOpen}
  title="Discard your comment?"
  confirmLabel="Discard"
  cancelLabel="Keep editing"
  onconfirm={discard}
  oncancel={() => (discardOpen = false)}
/>`}
>
  <Button label="Discard comment" onclick={() => (discardOpen = true)} />
  <ConfirmDialog
    open={discardOpen}
    title="Discard your comment?"
    confirmLabel="Discard"
    cancelLabel="Keep editing"
    onconfirm={() => {
      discardOpen = false;
      outcome = "Discarded";
    }}
    oncancel={() => {
      discardOpen = false;
      outcome = "Kept";
    }}
  />
</DemoSection>

<DemoSection
  title="With a choice"
  description="Put choices in the body, and hold the confirm button until they are complete."
  code={`<ConfirmDialog tone="info" confirmDisabled={!method} …>
  <SegmentedControl options={methods} value={method} onchange={(next) => (method = next)} />
</ConfirmDialog>`}
>
  <Button label="Merge pull request" onclick={() => (mergeOpen = true)} />
  <ConfirmDialog
    open={mergeOpen}
    title="Merge pull request?"
    tone="info"
    confirmLabel="Merge"
    confirmDisabled={!method}
    onconfirm={() => {
      mergeOpen = false;
      outcome = `Merged with ${method}`;
    }}
    oncancel={() => (mergeOpen = false)}
  >
    <SegmentedControl
      ariaLabel="Merge method"
      options={[
        { value: "squash", label: "Squash" },
        { value: "rebase", label: "Rebase" },
      ]}
      value={method}
      onchange={(next) => (method = next)}
    />
  </ConfirmDialog>
  <p data-testid="confirm-outcome">Last answer: {outcome}</p>
</DemoSection>

<style>
  .confirm-demo__request {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3);
  }
</style>

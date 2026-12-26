<script lang="ts">
  import { Action, ConfirmDialog, HStack, VStack } from "../../lib/index.js";
  import DemoSection from "../DemoSection.svelte";

  let dangerOpen = $state(false);
  let infoOpen = $state(false);
  let outcome = $state("Idle");
</script>

<DemoSection
  title="Confirmation dialogs"
  description="Locked confirmation dialog built on Modal and ActionBar."
  code={`<ConfirmDialog
  open={dangerOpen}
  title="Revoke token"
  message="Requests using this token will fail immediately."
  confirmLabel="Revoke"
  tone="danger"
  onConfirm={confirmRevoke}
  onCancel={() => (dangerOpen = false)}
/>`}
>
  <VStack gap="row">
    <HStack gap="row">
      <Action
        presentation="text"
        label="Revoke token"
        tone="danger"
        surface="outline"
        onclick={() => (dangerOpen = true)}
      />
      <Action
        presentation="text"
        label="Archive project"
        tone="info"
        surface="outline"
        onclick={() => (infoOpen = true)}
      />
    </HStack>
    <span class="confirm-demo__readout" data-testid="confirm-dialog-outcome">
      Outcome: {outcome}
    </span>
  </VStack>

  <ConfirmDialog
    open={dangerOpen}
    title="Revoke token"
    message="Requests using this token will fail immediately."
    confirmLabel="Revoke"
    tone="danger"
    onConfirm={() => {
      outcome = "Revoked";
      dangerOpen = false;
    }}
    onCancel={() => {
      outcome = "Cancelled";
      dangerOpen = false;
    }}
  />

  <ConfirmDialog
    open={infoOpen}
    title="Archive project"
    message="Archived projects become read-only."
    confirmLabel="Archive"
    tone="info"
    onConfirm={() => {
      outcome = "Archived";
      infoOpen = false;
    }}
    onCancel={() => {
      outcome = "Cancelled";
      infoOpen = false;
    }}
  />
</DemoSection>

<style>
  .confirm-demo__readout {
    color: var(--text-muted);
    font-size: var(--font-size-xs);
    font-family: var(--font-mono);
  }
</style>

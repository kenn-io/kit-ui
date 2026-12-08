<script lang="ts">
  import { CopyCommand } from "../../lib/index.js";
  import DemoSection from "../DemoSection.svelte";

  const longCommand = "git fetch --long-option abcdefghijklmnopqrstuvwxyzabcdefghijklmn";
  const fourLineCommand =
    "git fetch origin --prune --tags --force --verbose --update-head-ok --refetch --no-recurse-submodules";
</script>

<DemoSection
  title="Command"
  description="Click the box, or Tab to it and press Enter, to copy the command."
  code={'<CopyCommand command="git status" />'}
>
  <CopyCommand command="git status" />
</DemoSection>

<DemoSection
  title="Steps"
  description="Each row copies one command, so pasting never runs the next step early. A copied row keeps a check until its command changes or a later copy of it fails."
  code={'<CopyCommand command={["git status", "git add .", "git commit"]} />'}
>
  <CopyCommand command={["git status", "git add .", "git commit"]} />
</DemoSection>

<DemoSection
  title="Wrapping"
  description="Long commands wrap at spaces with a hanging indent. A word longer than the box breaks anywhere."
  code={"<CopyCommand command={longCommand} />"}
>
  <div style="max-width: 380px">
    <CopyCommand command={longCommand} />
  </div>
</DemoSection>

<DemoSection title="Four lines" code={"<CopyCommand command={fourLineCommand} />"}>
  <div style="max-width: 300px">
    <CopyCommand command={fourLineCommand} />
  </div>
</DemoSection>

<DemoSection
  title="No wrap"
  description="Keep each command on one line and scroll sideways."
  code={"<CopyCommand command={longCommand} wrap={false} />"}
>
  <div style="max-width: 380px">
    <CopyCommand command={longCommand} wrap={false} />
  </div>
</DemoSection>

<DemoSection
  title="Localized"
  description="Customize the screen reader announcements."
  code={'<CopyCommand command="git status" copiedLabel="Copiado" failedLabel="No se pudo copiar" />'}
>
  <CopyCommand command="git status" copiedLabel="Copiado" failedLabel="No se pudo copiar" />
</DemoSection>

<DemoSection title="Text size" code={'<CopyCommand command="roborev review" />'}>
  <div class="text-sizes">
    <div data-testid="small-command" class="text-sizes__row" style="font-size: var(--font-size-sm)">
      <span class="text-sizes__label">Small text</span>
      <CopyCommand command="roborev review" />
    </div>
    <div data-testid="body-command" class="text-sizes__row" style="font-size: var(--font-size-md)">
      <span class="text-sizes__label">Body text</span>
      <CopyCommand command="roborev review" />
    </div>
  </div>
</DemoSection>

<DemoSection title="Muted parent" code={'<CopyCommand command="git status" />'}>
  <div
    data-testid="muted-command"
    style="display: flex; align-items: center; gap: var(--space-2); color: var(--text-muted)"
  >
    <span>Terminal</span>
    <CopyCommand command="git status" />
  </div>
</DemoSection>

<style>
  .text-sizes {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    min-width: 0;
  }

  .text-sizes__row {
    display: flex;
    align-items: baseline;
    gap: var(--space-2);
    min-width: 0;
  }

  .text-sizes__label {
    color: var(--text-muted);
  }

  @media (max-width: 640px) {
    .text-sizes__row {
      flex-direction: column;
      align-items: flex-start;
      gap: var(--space-1);
    }
  }
</style>

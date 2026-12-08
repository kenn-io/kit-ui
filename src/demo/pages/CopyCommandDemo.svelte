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
      <span class="text-sizes__label" style="font-size: var(--font-size-sm)">Small text</span>
      <CopyCommand command="roborev review" />
    </div>
    <div data-testid="body-command" class="text-sizes__row" style="font-size: var(--font-size-md)">
      <span class="text-sizes__label" style="font-size: var(--font-size-md)">Body text</span>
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
  /* Each labelled row is its own grid item whose columns are a subgrid of
   * the outer grid, so both commands start at the same x on wide screens.
   * Each row and its label set the size the label names; the command
   * inherits the row's size. */
  .text-sizes {
    display: grid;
    grid-template-columns: max-content minmax(0, auto);
    column-gap: var(--space-2);
    row-gap: var(--space-4);
    min-width: 0;
  }

  .text-sizes__row {
    display: grid;
    grid-column: 1 / -1;
    grid-template-columns: subgrid;
    align-items: baseline;
    justify-items: start;
    min-width: 0;
  }

  .text-sizes__label {
    color: var(--text-muted);
  }

  /* Narrow: one column, so each label sits directly above its command.
   * The gap inside a pair (space-1) is a quarter of the gap between
   * pairs (space-4), keeping each label attached to its own command. */
  @media (max-width: 640px) {
    .text-sizes {
      grid-template-columns: minmax(0, 1fr);
    }

    .text-sizes__row {
      row-gap: var(--space-1);
    }
  }
</style>

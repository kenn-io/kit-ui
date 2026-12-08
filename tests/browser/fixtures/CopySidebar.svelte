<script lang="ts">
  import CopyCommand from "../../../src/lib/components/CopyCommand.svelte";
  import CopyValue from "../../../src/lib/components/CopyValue.svelte";

  const unbroken = "0123456789abcdef".repeat(8);
</script>

<div style="display: flex; gap: 16px">
  <aside
    data-testid="sidebar"
    style="flex: none; width: 240px; padding: 8px; box-sizing: border-box; display: flex; flex-direction: column; gap: 8px"
  >
    <p style="margin: 0">
      Commit <CopyValue value={unbroken} label="commit" />
      <span data-testid="after-value">next</span>
    </p>
    <div style="display: flex; gap: 8px; align-items: center">
      <span>Hash</span>
      <CopyValue value={unbroken} label="hash" wrap />
      <span data-testid="after-wrapped">next</span>
    </div>
    <div style="display: flex; gap: 8px; align-items: center">
      <span>Run</span>
      <CopyCommand command={`git checkout ${unbroken}`} />
      <span data-testid="after-command">next</span>
    </div>
    <CopyCommand command={unbroken} />
    <CopyCommand command={unbroken} width="fill" wrap={false} />
    <div style="display: grid; gap: 8px">
      <CopyCommand command={unbroken} />
      <CopyValue value={unbroken} label="grid value" />
      <CopyValue value={unbroken} label="grid wrapped" wrap />
    </div>
    <dl style="display: grid; grid-template-columns: auto 1fr; gap: 4px 8px; margin: 0">
      <dt>Commit</dt>
      <dd style="margin: 0"><CopyValue value={unbroken} label="term value" /></dd>
      <dt>Run</dt>
      <dd style="margin: 0"><CopyCommand command={unbroken} /></dd>
    </dl>
  </aside>
  <main data-testid="main" style="flex: 1; min-width: 0">Main content</main>
</div>

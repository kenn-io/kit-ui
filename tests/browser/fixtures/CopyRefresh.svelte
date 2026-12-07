<script lang="ts">
  import CopyCommand from "../../../src/lib/components/CopyCommand.svelte";
  import CopyValue from "../../../src/lib/components/CopyValue.svelte";

  // Parents often pass a field of a record they replace on every fetch.
  let record = $state.raw({ cmd: "git status", hash: "abc123" });
  let steps = $state.raw([{ cmd: "make build" }, { cmd: "make test" }]);
</script>

<button onclick={() => (record = { ...record })}>Refresh</button>
<button
  onclick={() =>
    (record = { ...record, cmd: record.cmd === "git status" ? "git log" : "git status" })}
  >Toggle</button
>
<CopyCommand command={record.cmd} />
<CopyValue value={record.hash} label="hash" />
<CopyCommand
  command={steps.map((step) => step.cmd)}
  oncopy={() => (steps = steps.map((step) => ({ ...step })))}
/>

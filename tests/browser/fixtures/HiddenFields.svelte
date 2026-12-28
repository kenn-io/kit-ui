<script lang="ts">
  import Card from "../../../src/lib/components/Card.svelte";
  import FitStages from "../../../src/lib/components/FitStages.svelte";

  // Forms whose fields sit where a component keeps content that is not shown.
  let sent = $state("");

  function send(event: SubmitEvent): void {
    event.preventDefault();
    const data = new FormData(event.currentTarget as HTMLFormElement);
    sent = [...data].map(([name, value]) => `${name}=${String(value)}`).join("&") || "nothing";
  }
</script>

{#snippet wide()}
  <input name="q" required aria-label="Search" style="width: 200px" />
  <button>Search all issues</button>
{/snippet}
{#snippet narrow()}
  <input name="q" required aria-label="Search" style="width: 80px" />
  <button>Go</button>
{/snippet}

<form aria-label="Stages" onsubmit={send}>
  <FitStages stages={[wide, narrow]} />
</form>
<form aria-label="Card" onsubmit={send}>
  <Card title="Renamed" layout="inline">
    Old name to new name
    {#snippet footer()}<input name="reason" required aria-label="Reason" />{/snippet}
  </Card>
  <button>Save</button>
</form>
<output data-testid="sent">{sent}</output>

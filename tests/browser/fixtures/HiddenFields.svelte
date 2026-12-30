<script lang="ts">
  import Card from "../../../src/lib/components/Card.svelte";
  import FitStages from "../../../src/lib/components/FitStages.svelte";

  // Forms whose fields sit where a component keeps content that is not shown.
  let sent = $state("");
  let width = $state("600px");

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
{/snippet}

{#snippet sizes()}
  <label><input type="radio" name="size" value="s" checked />Small</label>
  <label><input type="radio" name="size" value="l" />Large</label>
{/snippet}

<button onclick={() => (width = "120px")}>Narrow</button>
<form aria-label="Stages" onsubmit={send}>
  <div style:width>
    <FitStages stages={[wide, narrow]} />
  </div>
  <button>Apply</button>
</form>
<form aria-label="Sizes" onsubmit={send}>
  <FitStages stages={[sizes]} />
  <button>Order</button>
</form>
<form aria-label="Card" onsubmit={send}>
  <Card title="Renamed" layout="inline">
    Old name to new name
    {#snippet footer()}<input name="reason" required aria-label="Reason" />{/snippet}
  </Card>
  <button>Save</button>
</form>
<output data-testid="sent">{sent}</output>

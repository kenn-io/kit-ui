<script lang="ts">
  import { Drafts } from "../../../src/lib/utils/drafts.svelte.js";

  // Sends the text on screen again when the app is back online, after another
  // editor changed the draft. It reads the draft too, so it runs once more when
  // the refusal shows the new one.
  const drafts = new Drafts("refused-send");
  drafts.set("a", "Shown text");
  let online = $state(false);
  let sends = 0;
  let count = $state("");

  $effect(() => {
    if (!online || !drafts.get("a")) return;
    sends += 1;
    // The bug that this looks for is an endless loop.
    if (sends < 20) void drafts.send("a", () => {}, "Shown text");
  });
</script>

<button
  onclick={() => {
    new Drafts("refused-send").set("a", "Text from another editor");
    online = true;
  }}
>
  Go online
</button>
<button onclick={() => (count = `Sends: ${sends}`)}>Count</button>
<p>{drafts.get("a")}</p>
<p>{count}</p>

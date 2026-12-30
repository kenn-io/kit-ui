<script lang="ts">
  import { Drafts } from "../../../src/lib/utils/drafts.svelte.js";

  // One editor, beside another one on the page with a store of its own.
  const drafts = new Drafts("two-editors");
  const other = new Drafts("two-editors");
  drafts.set("a", "First");
  let item = $state("a");
  const text = $derived(drafts.get(item) ?? "");
</script>

<button onclick={() => other.discard("a")}>Other clears</button>
<button onclick={() => other.set("a", "Second")}>Other writes</button>
<button onclick={() => (item = item === "a" ? "b" : "a")}>Switch</button>
<button onclick={() => drafts.send(item, () => {}, text)}>Send</button>
<output>{text || "Empty"}</output>

<!-- A long Markdown document's rich diff, as in Forge's file preview. -->
<script lang="ts">
  import { MarkdownDiff } from "@kenn-io/kit-ui";
  import { pseudo, words } from "../data.js";

  let { blocks = 400 }: { blocks?: number } = $props();

  // Every fifth paragraph changed, so the two sides need aligning throughout.
  const source = $derived.by(() => {
    const before: string[] = [];
    const after: string[] = [];
    for (let i = 0; i < blocks; i += 1) {
      const text = i % 4 === 0 ? `- ${words(6, i)}\n- ${words(7, i)}` : words(30, i);
      before.push(text);
      after.push(pseudo(i) < 0.2 ? `${words(3, i + 7)} ${text}` : text);
    }
    return { before: before.join("\n\n"), after: after.join("\n\n") };
  });
</script>

<MarkdownDiff {source} />

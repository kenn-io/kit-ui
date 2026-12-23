<!-- An agent's reply streaming into Markdown: prose, lists and code fences. -->
<script lang="ts">
  import { Markdown } from "@kenn-io/kit-ui";
  import { words } from "../data.js";

  let { length = 30000 }: { length?: number } = $props();

  function reply(): string {
    let text = "";
    for (let i = 0; text.length < length; i += 1) {
      text += `## ${words(4, i)}\n\n${words(60, i)}\n\n- ${words(8, i + 1)}\n- ${words(9, i + 2)}\n\n`;
      text += `\`\`\`ts\n${Array.from(
        { length: 12 },
        (_, line) => `export const value${line} = compute("${words(3, i * 20 + line)}", ${line});`,
      ).join("\n")}\n\`\`\`\n\n`;
    }
    return text;
  }
  const start = $derived(reply());
  let streamed = $state("");

  export function stream(i: number): void {
    streamed += ` ${words(3, i)}`;
  }
</script>

<Markdown source={start + streamed} />

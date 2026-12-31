import { flushSync } from "svelte";
import { whileVisible } from "../../../src/lib/utils/while-visible.js";

export function observeStarts() {
  let filter = $state("all");
  const starts: string[] = [];
  const dispose = $effect.root(() => {
    $effect(() =>
      whileVisible(() => {
        starts.push(filter);
        return () => {};
      }),
    );
  });
  flushSync();
  filter = "open";
  flushSync();
  dispose();
  return starts;
}

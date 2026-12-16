import { flushSync } from "svelte";
import { Drafts } from "../../../src/lib/utils/drafts.svelte";

export async function observeMove(): Promise<boolean[][]> {
  const drafts = new Drafts("move-reactivity");
  const states: boolean[][] = [];
  const stop = $effect.root(() => {
    $effect(() => {
      states.push([drafts.sending("a"), drafts.sending("b")]);
    });
  });
  flushSync();
  drafts.set("a", "text");
  let finish!: () => void;
  const send = drafts.send(
    "a",
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  flushSync();
  drafts.move("a", "b");
  flushSync();
  finish();
  await send;
  flushSync();
  stop();
  return states;
}

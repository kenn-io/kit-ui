import { expect, test } from "@playwright/test";
import type { LongList } from "./fixtures/check-long-list.js";
import { gotoPage } from "./helpers.js";

// Every order of three actions on a long list, in the real components. A list
// must never take away rows it has drawn, lose the highlighted row, or stop
// loading while the reader is at its end.

const lists: LongList[] = ["palette", "typeahead", "typeahead with custom values"];
for (const list of lists) {
  for (const first of [
    [0, 1],
    [2, 3],
    [4, 5],
  ]) {
    test(`a long ${list} keeps its rules in every state, part ${first[0]! / 2 + 1}`, async ({
      page,
    }) => {
      await gotoPage(page, "typeahead");
      const broken = await page.evaluate(
        async ([list, first]) => {
          const { checkLongList } = await import("/tests/browser/fixtures/check-long-list.ts");
          return checkLongList(list, first);
        },
        [list, first] as const,
      );
      expect(broken).toEqual([]);
    });
  }
}

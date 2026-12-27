import { expect, test, type Page } from "@playwright/test";
import type { MentionOption } from "../../src/lib/components/mention.js";
import { gotoPage } from "./helpers.js";

declare global {
  interface Window {
    __mention?: {
      /** Keys that reached the app, and each text it was given. */
      keys: string[];
      texts: string[];
      /** Answers every search that is waiting. */
      answer: (options: MentionOption[]) => void;
      /** Passes a new search function, as an app that re-renders does. */
      rerender: () => void;
    };
  }
}

const people = (...names: string[]): MentionOption[] =>
  names.map((name) => ({ id: name, insert: name, label: name }));

/** Mounts an empty "@" field whose searches wait for `answer`. */
async function mountField(page: Page): Promise<void> {
  await gotoPage(page, "mention-textarea");
  await page.evaluate(async () => {
    const [{ mountReactive }, { default: MentionTextarea }] = await Promise.all([
      import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
      import("/src/lib/components/MentionTextarea.svelte"),
    ]);
    const host = document.createElement("div");
    document.body.replaceChildren(host);
    let waiting: ((options: MentionOption[]) => void)[] = [];
    const newSearch = () => () =>
      new Promise<MentionOption[]>((resolve) => void waiting.push(resolve));
    const keys: string[] = [];
    const texts: string[] = [];
    const { update } = mountReactive(MentionTextarea, host, {
      value: "",
      trigger: "@",
      ariaLabel: "Message",
      search: newSearch(),
      onkeydown: (event) => void keys.push(event.key),
      oninput: (text) => void texts.push(text),
    });
    window.__mention = {
      keys,
      texts,
      answer(options) {
        const settle = waiting;
        waiting = [];
        for (const resolve of settle) resolve(options);
      },
      rerender: () => update({ search: newSearch() }),
    };
  });
  await field(page).focus();
}

const field = (page: Page) => page.getByRole("textbox", { name: "Message" });
const status = (page: Page) => page.locator(".kit-mention__status");
const active = (page: Page) => page.locator('[role="option"][aria-selected="true"]');
const answer = (page: Page, options: MentionOption[]) =>
  page.evaluate((found) => window.__mention!.answer(found), options);
const appKeys = (page: Page) => page.evaluate(() => window.__mention!.keys);

test("Enter and Tab wait while the menu is searching", async ({ page }) => {
  await mountField(page);
  await page.keyboard.type("Check @al");
  await expect(status(page)).toHaveText("Searching…");
  await page.evaluate(() => void (window.__mention!.keys.length = 0));
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  expect(await appKeys(page)).toEqual([]);
  await expect(field(page)).toBeFocused();
  await expect(field(page)).toHaveValue("Check @al");

  // A send shortcut and, once nothing matched, plain Enter are the app's.
  await page.keyboard.press("Control+Enter");
  expect(await appKeys(page)).toEqual(["Control", "Enter"]);
  await answer(page, []);
  await expect(status(page)).toHaveText("No matches");
  await page.keyboard.press("Enter");
  expect(await appKeys(page)).toEqual(["Control", "Enter", "Enter"]);
});

test("undo takes back a picked mention and then the text before it", async ({ page }) => {
  await mountField(page);
  await page.keyboard.type("Ask @al");
  await answer(page, people("alice"));
  await expect(active(page)).toContainText("@alice");
  await page.keyboard.press("Enter");
  await expect(field(page)).toHaveValue("Ask @alice ");
  expect(await page.evaluate(() => window.__mention!.texts.slice(-2))).toEqual([
    "Ask @al",
    "Ask @alice ",
  ]);
  await page.keyboard.type("now");
  await expect(field(page)).toHaveValue("Ask @alice now");

  await page.keyboard.press("ControlOrMeta+z");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(field(page)).toHaveValue("Ask @al");
  // The browser decides how it groups the typed text into steps.
  for (let step = 0; step < 4; step += 1) await page.keyboard.press("ControlOrMeta+z");
  await expect(field(page)).toHaveValue("");
});

test("an app that re-renders keeps the highlighted option", async ({ page }) => {
  await mountField(page);
  await page.keyboard.type("@");
  await answer(page, people("alice", "bob", "carol"));
  await page.keyboard.press("ArrowDown");
  await expect(active(page)).toContainText("@bob");

  await page.evaluate(() => window.__mention!.rerender());
  await expect(status(page)).toHaveText("Searching…");
  await answer(page, people("alan", "alice", "bob", "carol"));
  await expect(active(page)).toContainText("@bob");

  // Another query starts over from its first result.
  await page.keyboard.type("a");
  await answer(page, people("alice", "bob"));
  await expect(active(page)).toContainText("@alice");
});

import { expect, test, type Page } from "@playwright/test";
import { gotoPage, reloadPage } from "./helpers.js";

const box = (page: Page) => page.locator("#drafts-demo-message");
const send = (page: Page) => page.getByRole("button", { name: "Send" });
const status = (page: Page) => page.getByTestId("drafts-status");
const notice = (page: Page) => page.getByRole("alert");
const pick = (page: Page, item: string) =>
  page.getByRole("radiogroup", { name: "Item" }).getByRole("radio", { name: item }).click();
const failNext = (page: Page) => page.getByLabel("Fail next send").check();

test("each item keeps its text through switching and a reload", async ({ page }) => {
  await gotoPage(page, "drafts");
  await box(page).fill("alpha");
  await pick(page, "Item B");
  await expect(box(page)).toHaveValue("");
  await box(page).fill("beta");
  await pick(page, "Item A");
  await expect(box(page)).toHaveValue("alpha");

  await reloadPage(page);
  await expect(box(page)).toHaveValue("alpha");
  await pick(page, "Item B");
  await expect(box(page)).toHaveValue("beta");
  await send(page).click();
  await expect(status(page)).toHaveText("Sent");
  await reloadPage(page);
  await pick(page, "Item B");
  await expect(box(page)).toHaveValue("");
  await expect(send(page)).toBeDisabled();
});

test("a failed send returns the text, keeps it through a reload, and the notice goes on typing", async ({
  page,
}) => {
  await gotoPage(page, "drafts");
  await failNext(page);
  await box(page).fill("keep me");
  await send(page).click();
  await expect(notice(page)).toBeVisible();
  await expect(box(page)).toHaveValue("keep me");

  await box(page).fill("keep me, edited");
  await expect(notice(page)).toHaveCount(0);
  await reloadPage(page);
  await expect(box(page)).toHaveValue("keep me, edited");
});

test("text typed during a failed send follows the restored text", async ({ page }) => {
  await gotoPage(page, "drafts");
  await failNext(page);
  await box(page).fill("first");
  await send(page).click();
  await expect(status(page)).toHaveText("Sending…");
  await box(page).fill("second");
  await expect(notice(page)).toBeVisible();
  await expect(box(page)).toHaveValue("first\nsecond");
});

test("text typed in another tab shows up on this tab's next read", async ({ page, context }) => {
  await gotoPage(page, "drafts");
  const other = await context.newPage();
  await gotoPage(other, "drafts");

  await box(other).fill("from the other tab");
  await expect(box(page)).toHaveValue("from the other tab");

  await box(page).fill("from this tab");
  await expect(box(other)).toHaveValue("from this tab");
});

test("an opener-created page copies session drafts and keeps later edits separate", async ({
  page,
}) => {
  await gotoPage(page, "drafts");
  const draft = (tab: Page, text?: string) =>
    tab.evaluate(async (value) => {
      const { Drafts } = await import("/src/lib/utils/drafts.svelte.ts");
      const drafts = new Drafts("session-test", { storage: "session" });
      if (value !== undefined) drafts.set("item", value);
      return drafts.get("item");
    }, text);
  await draft(page, "copied");
  const popupPromise = page.waitForEvent("popup");
  await page.evaluate(() => window.open(location.href));
  const other = await popupPromise;
  await other.waitForLoadState();
  expect(await draft(other)).toBe("copied");
  await draft(other, "other edit");
  await draft(page, "original edit");
  expect(await draft(page)).toBe("original edit");
  expect(await draft(other)).toBe("other edit");
});

test("sending reacts when a pending send moves", async ({ page }) => {
  await gotoPage(page, "drafts");
  const states = await page.evaluate(async () => {
    const { observeMove } = await import("/tests/browser/fixtures/drafts-reactivity.svelte.ts");
    return observeMove();
  });
  expect(states).toEqual([
    [false, false],
    [true, false],
    [false, true],
    [false, false],
  ]);
});

test("a refused send in an effect shows the new draft and does not repeat", async ({ page }) => {
  await gotoPage(page, "drafts");
  await page.evaluate(async () => {
    const [{ mountReactive }, { default: Fixture }] = await Promise.all([
      import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
      import("/tests/browser/fixtures/RefusedSend.svelte"),
    ]);
    document.body.replaceChildren();
    mountReactive(Fixture, document.body, {});
  });
  await expect(page.getByText("Shown text")).toBeVisible();
  await page.getByRole("button", { name: "Go online" }).click();
  await expect(page.getByText("Text from another editor")).toBeVisible();
  await page.getByRole("button", { name: "Count" }).click();
  await expect(page.getByText("Sends: 2", { exact: true })).toBeVisible();
});

test("each refused send shows what is stored, also after the text changed twice", async ({
  page,
}) => {
  await gotoPage(page, "drafts");
  await page.evaluate(async () => {
    const [{ mountReactive }, { default: Fixture }] = await Promise.all([
      import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
      import("/tests/browser/fixtures/TwoEditors.svelte"),
    ]);
    document.body.replaceChildren();
    mountReactive(Fixture, document.body, {});
  });
  const press = (name: string) => page.getByRole("button", { name }).click();
  const shown = page.getByRole("status");
  await expect(shown).toHaveText("First");
  await press("Other clears");
  await press("Send");
  await expect(shown).toHaveText("Empty");

  await press("Switch");
  await press("Other writes");
  await press("Switch");
  await expect(shown).toHaveText("Second");
  await press("Other clears");
  await press("Send");
  await expect(shown).toHaveText("Empty");
});

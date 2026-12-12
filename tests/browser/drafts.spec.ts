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
  await page.evaluate(async () => {
    const { Drafts } = await import("/src/lib/utils/drafts.svelte.ts");
    new Drafts("session-test", { storage: "session" }).set("item", "copied");
  });
  const popupPromise = page.waitForEvent("popup");
  await page.evaluate(() => window.open(location.href));
  const other = await popupPromise;
  await other.waitForLoadState();
  const read = (tab: Page) =>
    tab.evaluate(async () => {
      const { Drafts } = await import("/src/lib/utils/drafts.svelte.ts");
      return new Drafts("session-test", { storage: "session" }).get("item");
    });
  expect(await read(other)).toBe("copied");
  await other.evaluate(async () => {
    const { Drafts } = await import("/src/lib/utils/drafts.svelte.ts");
    new Drafts("session-test", { storage: "session" }).set("item", "other edit");
  });
  await page.evaluate(async () => {
    const { Drafts } = await import("/src/lib/utils/drafts.svelte.ts");
    new Drafts("session-test", { storage: "session" }).set("item", "original edit");
  });
  await Promise.all([page.reload(), other.reload()]);
  expect(await read(page)).toBe("original edit");
  expect(await read(other)).toBe("other edit");
  await other.evaluate(async () => {
    const { Drafts } = await import("/src/lib/utils/drafts.svelte.ts");
    const drafts = new Drafts("session-test", { storage: "session" });
    await drafts.send("item", () => Promise.reject(new Error("failed"))).catch(() => {});
  });
  await other.reload();
  expect(await read(other)).toBe("other edit");
  expect(await read(page)).toBe("original edit");
});

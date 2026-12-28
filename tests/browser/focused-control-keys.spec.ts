import { expect, test, type Page } from "@playwright/test";
import { gotoPage } from "./helpers.js";

// Which element gets a key: the focused control, the component around it, or
// the app.

declare global {
  interface Window {
    __log?: string[];
  }
}

const log = (page: Page) => page.evaluate(() => window.__log);

test("Enter and Space press a focused button and link, not the app's shortcut", async ({
  page,
}) => {
  await gotoPage(page, "command-palette");
  await page.evaluate(async () => {
    const { appShortcuts } = await import("/src/lib/utils/shortcuts.ts");
    const log: string[] = (window.__log = []);
    appShortcuts.register("enter", () => void log.push("open row"));
    appShortcuts.register("space", () => void log.push("select row"));
    document.body.insertAdjacentHTML(
      "afterbegin",
      '<button type="button" id="own-button">Save</button><a id="own-link" href="#saved">Saved</a><p id="own-text" tabindex="-1">Row</p>',
    );
    document.querySelector<HTMLElement>("#own-button")!.onclick = () => void log.push("button");
    document.querySelector<HTMLElement>("#own-link")!.onclick = (event) => {
      event.preventDefault();
      log.push("link");
    };
  });
  await page.locator("#own-button").focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Space");
  await page.locator("#own-link").focus();
  await page.keyboard.press("Enter");
  expect(await log(page)).toEqual(["button", "button", "link"]);

  await page.locator("#own-text").focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Space");
  expect((await log(page))!.slice(3)).toEqual(["open row", "select row"]);
});

test("a control inside a shadow root keeps its keys", async ({ page }) => {
  await gotoPage(page, "command-palette");
  await page.evaluate(async () => {
    const { appShortcuts } = await import("/src/lib/utils/shortcuts.ts");
    const log: string[] = (window.__log = []);
    appShortcuts.register("enter", () => void log.push("open row"));
    appShortcuts.register("j", () => void log.push("next row"));
    const host = document.createElement("div");
    document.body.prepend(host);
    host.attachShadow({ mode: "open" }).innerHTML =
      '<button type="button">Add comment</button><input aria-label="Comment">';
    host.shadowRoot!.querySelector("button")!.onclick = () => void log.push("button");
  });
  await page.getByRole("button", { name: "Add comment" }).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("j");
  await page.getByRole("textbox", { name: "Comment" }).focus();
  await page.keyboard.press("j");
  await expect(page.getByRole("textbox", { name: "Comment" })).toHaveValue("j");
  expect(await log(page)).toEqual(["button", "next row"]);
});

test("the diff shortcuts work after a click on Viewed", async ({ page }) => {
  await gotoPage(page, "diff-viewer");
  const demo = page.getByTestId("diff-viewer-demo");
  await demo.getByRole("checkbox", { name: "Viewed" }).first().click();
  await expect(demo.locator("[data-kit-diff-progress]")).toHaveText("1 / 8 viewed");
  await page.keyboard.press("]");
  await expect(demo.locator('[data-kit-diff-active-file="src/scheduler.ts"]')).toBeVisible();
});

/** Mounts a component in an app that handles keydowns around and before it. */
async function mountIn(page: Page, name: "FindBar" | "SplitResizeHandle"): Promise<void> {
  await gotoPage(page, "command-palette");
  await page.evaluate(async (name) => {
    const { mountReactive } = await import("/tests/browser/fixtures/mount-reactive.svelte.ts");
    const host = document.createElement("div");
    document.body.replaceChildren(host);
    const log: string[] = (window.__log = []);
    const add = (entry: string) => () => void log.push(entry);
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") log.push("page Escape");
    });
    host.addEventListener(
      "keydown",
      (event) => {
        if (event.key !== "Enter" || !event.ctrlKey) return;
        event.preventDefault();
        log.push("app save");
      },
      true,
    );
    if (name === "FindBar") {
      const { default: FindBar } = await import("/src/lib/components/FindBar.svelte");
      mountReactive(FindBar, host, {
        query: "word",
        matchCount: 3,
        currentIndex: 0,
        onnext: add("next"),
        onclose: add("close"),
      });
    } else {
      const { default: Handle } = await import("/src/lib/components/SplitResizeHandle.svelte");
      mountReactive(Handle, host, {
        ariaLabel: "Resize",
        ariaValueMin: 0,
        ariaValueMax: 10,
        ariaValueNow: 5,
        onActivate: add("activate"),
      });
    }
  }, name);
}

test("Escape closes FindBar from its buttons and stops there", async ({ page }) => {
  await mountIn(page, "FindBar");
  await page.getByRole("button", { name: "Next match" }).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await page.getByRole("textbox", { name: "Search query" }).focus();
  await page.keyboard.press("Escape");
  expect(await log(page)).toEqual(["next", "close", "close"]);
});

test("Escape closes FindBar and leaves the dialog around it open", async ({ page }) => {
  await mountIn(page, "FindBar");
  await page.evaluate(() => {
    const dialog = document.createElement("dialog");
    dialog.append(...document.body.children);
    document.body.append(dialog);
    dialog.showModal();
  });
  for (const control of [
    page.getByRole("button", { name: "Next match" }),
    page.getByRole("textbox", { name: "Search query" }),
  ]) {
    await control.focus();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeVisible();
  }
  expect(await log(page)).toEqual(["close", "close"]);
});

test("FindBar leaves an Enter the app has handled", async ({ page }) => {
  await mountIn(page, "FindBar");
  await page.getByRole("textbox", { name: "Search query" }).focus();
  await page.keyboard.press("Control+Enter");
  await page.keyboard.press("Enter");
  expect(await log(page)).toEqual(["app save", "next"]);
});

test("SplitResizeHandle leaves an Enter the app has handled", async ({ page }) => {
  await mountIn(page, "SplitResizeHandle");
  await page.getByRole("separator", { name: "Resize" }).focus();
  await page.keyboard.press("Control+Enter");
  await page.keyboard.press("Enter");
  expect(await log(page)).toEqual(["app save", "activate"]);
});

test("an open menu leaves a letter the app has handled", async ({ page }) => {
  await gotoPage(page, "menu");
  await page.locator(".kit-menu").getByRole("button").first().click();
  const items = page.getByRole("menuitem");
  await expect(items.first()).toBeFocused();
  const names = await items.allTextContents();
  const letter = names.at(-1)!.trim()[0]!.toLowerCase();
  expect(names[0]!.trim()[0]!.toLowerCase()).not.toBe(letter);

  await page.evaluate((key) => {
    document.addEventListener(
      "keydown",
      (event) => {
        if (event.key === key) event.preventDefault();
      },
      { capture: true, once: true },
    );
  }, letter);
  await page.keyboard.press(letter);
  await expect(items.first()).toBeFocused();
  await page.keyboard.press(letter);
  await expect(items.first()).not.toBeFocused();
});

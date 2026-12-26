import { expect, test } from "bun:test";
import { EventEmitter } from "node:events";
import type { Page } from "@playwright/test";
import { gotoPage, reloadPage } from "../browser/helpers.js";

type Attempt =
  | "loaded"
  | "blank"
  | "network-change"
  | "late-network-change"
  | "module-error"
  | Error;

// Model only the Playwright boundary used while loading or reloading the gallery.
function galleryPage(attempts: Attempt[], initialUrl?: string, deferErrorPage = false) {
  const events = new EventEmitter();
  const urls: string[] = [];
  const mainFrame = {};
  const commitErrorPage = () => events.emit("framenavigated", mainFrame);
  let currentUrl = initialUrl;
  let rendered = false;
  let pendingLateAbort = false;

  const runAttempt = (url: string) => {
    urls.push(url);
    const result = attempts[urls.length - 1];
    rendered = result === "loaded";
    pendingLateAbort = result === "late-network-change";
    if (result === "network-change" || result === "module-error") {
      events.emit("requestfailed", {
        failure: () => ({
          errorText: result === "network-change" ? "net::ERR_NETWORK_CHANGED" : "net::ERR_FAILED",
        }),
      });
    }
    if (result instanceof Error) {
      if (result.message.includes("net::ERR_NETWORK_CHANGED") && !deferErrorPage) {
        queueMicrotask(commitErrorPage);
      }
      throw result;
    }
    currentUrl = url;
  };

  const page = Object.assign(events, {
    mainFrame: () => mainFrame,
    async goto(url: string) {
      runAttempt(url);
    },
    async reload() {
      // A failed first navigation can leave Chromium on about:blank.
      if (!currentUrl) throw new Error("No page to reload");
      runAttempt(currentUrl);
    },
    locator() {
      return {
        waitFor() {
          if (pendingLateAbort) {
            pendingLateAbort = false;
            return new Promise<void>((_, reject) => {
              queueMicrotask(() => {
                events.emit("requestfailed", {
                  failure: () => ({ errorText: "net::ERR_NETWORK_CHANGED" }),
                });
                queueMicrotask(() => reject(new Error("Execution context was destroyed")));
              });
            });
          }
          if (!rendered) return Promise.reject(new Error("Gallery did not render"));
          return Promise.resolve();
        },
      };
    },
  });
  return { page: page as unknown as Page, events, urls, commitErrorPage };
}

test("gallery navigation loads once when requests succeed", async () => {
  const { page, events, urls } = galleryPage(["loaded"]);
  await gotoPage(page, "command-palette");
  expect(urls).toEqual(["/#command-palette"]);
  expect(events.listenerCount("requestfailed")).toBe(0);
});

test("gallery navigation recovers modules aborted by a network change", async () => {
  const { page, events, urls } = galleryPage(["network-change", "loaded"]);
  await gotoPage(page, "command-palette");
  expect(urls).toEqual(["/#command-palette", "/#command-palette"]);
  expect(events.listenerCount("requestfailed")).toBe(0);
});

test("gallery navigation recovers a document aborted by a network change", async () => {
  const { page, urls } = galleryPage([
    new Error("page.goto: net::ERR_NETWORK_CHANGED at http://example.com/"),
    "loaded",
  ]);
  await gotoPage(page, "command-palette");
  expect(urls).toHaveLength(2);
});

test("gallery navigation leaves other navigation errors visible", async () => {
  const failure = new Error("page.goto: net::ERR_CONNECTION_REFUSED");
  const { page, events, urls } = galleryPage([failure, "loaded"]);
  await expect(gotoPage(page, "command-palette")).rejects.toBe(failure);
  expect(urls).toHaveLength(1);
  expect(events.listenerCount("requestfailed")).toBe(0);
});

test("gallery navigation leaves rendering failures visible", async () => {
  const { page, events, urls } = galleryPage(["blank", "loaded"]);
  await expect(gotoPage(page, "command-palette")).rejects.toThrow("Gallery did not render");
  expect(urls).toHaveLength(1);
  expect(events.listenerCount("requestfailed")).toBe(0);
});

test("gallery navigation leaves other module failures visible", async () => {
  const { page, events, urls } = galleryPage(["module-error", "loaded"]);
  await expect(gotoPage(page, "command-palette")).rejects.toThrow("Gallery did not render");
  expect(urls).toHaveLength(1);
  expect(events.listenerCount("requestfailed")).toBe(0);
});

test("gallery navigation recovers a multi-wave burst of network changes", async () => {
  const { page, events, urls } = galleryPage(["network-change", "network-change", "loaded"]);
  await gotoPage(page, "command-palette");
  expect(urls).toEqual(["/#command-palette", "/#command-palette", "/#command-palette"]);
  expect(events.listenerCount("requestfailed")).toBe(0);
});

test("gallery navigation bounds network-change retries", async () => {
  const { page, events, urls } = galleryPage([
    "network-change",
    "network-change",
    "network-change",
    "network-change",
    "loaded",
  ]);
  await expect(gotoPage(page, "command-palette")).rejects.toThrow("Gallery did not render");
  expect(urls).toHaveLength(4);
  expect(events.listenerCount("requestfailed")).toBe(0);
});

test("gallery reload recovers modules aborted by a network change", async () => {
  const { page, events, urls } = galleryPage(["network-change", "loaded"], "/#theme-picker");
  await reloadPage(page);
  expect(urls).toEqual(["/#theme-picker", "/#theme-picker"]);
  expect(events.listenerCount("requestfailed")).toBe(0);
});

test("gallery reload recovers a document aborted by a network change", async () => {
  const { page, events, urls } = galleryPage(
    [new Error("page.reload: net::ERR_NETWORK_CHANGED at http://example.com/"), "loaded"],
    "/#table",
  );
  await reloadPage(page);
  expect(urls).toEqual(["/#table", "/#table"]);
  expect(events.listenerCount("requestfailed")).toBe(0);
});

test("gallery reload recovers a late network change arriving while waiting to render", async () => {
  const { page, events, urls } = galleryPage(["late-network-change", "loaded"], "/#theme-picker");
  await reloadPage(page);
  expect(urls).toEqual(["/#theme-picker", "/#theme-picker"]);
  expect(events.listenerCount("requestfailed")).toBe(0);
});

test("gallery reload leaves other errors and rendering failures visible", async () => {
  const failure = new Error("page.reload: net::ERR_CONNECTION_REFUSED");
  const {
    page: failingPage,
    events: failingEvents,
    urls: failingUrls,
  } = galleryPage([failure, "loaded"], "/#table");
  await expect(reloadPage(failingPage)).rejects.toBe(failure);
  expect(failingUrls).toHaveLength(1);
  expect(failingEvents.listenerCount("requestfailed")).toBe(0);

  const {
    page: blankPage,
    events: blankEvents,
    urls: blankUrls,
  } = galleryPage(["blank", "loaded"], "/#table");
  await expect(reloadPage(blankPage)).rejects.toThrow("Gallery did not render");
  expect(blankUrls).toHaveLength(1);
  expect(blankEvents.listenerCount("requestfailed")).toBe(0);
});

test("gallery reload bounds network-change retries", async () => {
  const { page, events, urls } = galleryPage(
    ["network-change", "network-change", "network-change", "network-change", "loaded"],
    "/#table",
  );
  await expect(reloadPage(page)).rejects.toThrow("Gallery did not render");
  expect(urls).toHaveLength(4);
  expect(events.listenerCount("requestfailed")).toBe(0);
});

for (const reload of [false, true]) {
  test(`gallery ${reload ? "reload" : "navigation"} waits for the failed document before recovering`, async () => {
    const { page, events, urls, commitErrorPage } = galleryPage(
      [new Error("net::ERR_NETWORK_CHANGED"), "loaded"],
      reload ? "/#mermaid" : undefined,
      true,
    );
    const loading = reload ? reloadPage(page) : gotoPage(page, "mermaid");
    // Allow the rejected navigation to reach the recovery code.
    await Promise.resolve();
    expect(urls).toHaveLength(1);
    events.emit("framenavigated", {}); // A subframe cannot settle the document.
    await Promise.resolve();
    expect(urls).toHaveLength(1);
    commitErrorPage();
    await loading;
    expect(urls).toEqual(["/#mermaid", "/#mermaid"]);
    expect(events.listenerCount("framenavigated")).toBe(0);
    expect(events.listenerCount("requestfailed")).toBe(0);
  });
}

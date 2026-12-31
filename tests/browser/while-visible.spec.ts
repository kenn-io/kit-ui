import { expect, test, type Page } from "@playwright/test";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

// Playwright keeps every tab visible, even when another tab has focus.
async function setTabHidden(page: Page, hidden: boolean) {
  await page.evaluate((value) => {
    Object.defineProperty(document, "hidden", { configurable: true, value });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
}

test("hidden tabs release their streams so more tabs can load", async ({ context, baseURL }) => {
  let streams = 0;
  const server = createServer((req, res) => {
    if (req.url !== "/events") {
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end("<!doctype html>");
      return;
    }
    streams++;
    res.on("close", () => streams--);
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    res.write(": connected\n\n");
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  async function openTab(hidden = false) {
    const page = await context.newPage();
    await page.goto(origin);
    if (hidden) await setTabHidden(page, true);
    const tab = await page.evaluateHandle(async (url) => {
      const { whileVisible } = (await import(
        url
      )) as typeof import("/src/lib/utils/while-visible.ts");
      let starts = 0;
      const start = () => {
        starts++;
        const source = new EventSource("/events");
        return () => source.close();
      };
      const dispose = whileVisible(start);
      return { dispose, starts: () => starts };
    }, new URL("/src/lib/utils/while-visible.ts", baseURL).href);
    expect(await tab.evaluate((t) => t.starts())).toBe(hidden ? 0 : 1);
    return { page, tab };
  }

  try {
    const first = await openTab();
    for (let i = 0; i < 6; i++) {
      const { page } = i === 0 ? first : await openTab();
      await expect.poll(() => streams).toBe(1);
      await setTabHidden(page, true);
      await expect.poll(() => streams).toBe(0);
    }
    await openTab(true);
    await openTab();
    await expect.poll(() => streams).toBe(1);

    await setTabHidden(first.page, false);
    await expect.poll(() => streams).toBe(2);
    await first.tab.evaluate((t) => t.dispose());
    await expect.poll(() => streams).toBe(1);
    await setTabHidden(first.page, true);
    await setTabHidden(first.page, false);
    expect(await first.tab.evaluate((t) => t.starts())).toBe(2);
  } finally {
    server.close();
    server.closeAllConnections();
  }
});

test("state read only when starting work does not restart the effect", async ({ page }) => {
  await page.goto("/#while-visible");
  const starts = await page.evaluate(async () => {
    const { observeStarts } = await import("/tests/browser/fixtures/while-visible.svelte.ts");
    return observeStarts();
  });
  expect(starts).toEqual(["all"]);
});

test("disposing during startup stops the work exactly once", async ({ page }) => {
  await page.goto("/#while-visible");
  await setTabHidden(page, true);
  const tab = await page.evaluateHandle(async () => {
    const { whileVisible } = await import("/src/lib/utils/while-visible.ts");
    let stops = 0;
    const dispose = whileVisible(() => {
      dispose();
      return () => stops++;
    });
    return { dispose, stops: () => stops };
  });
  await setTabHidden(page, false);
  expect(await tab.evaluate((t) => t.stops())).toBe(1);
  await tab.evaluate((t) => t.dispose());
  expect(await tab.evaluate((t) => t.stops())).toBe(1);
});

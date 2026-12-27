import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "@playwright/test";
import type { Component } from "svelte";
import type * as SvelteServer from "svelte/server";
import { createServer } from "vite-plus";
import { gotoPage } from "./helpers.js";

// A server-rendered form that somebody uses before the page's code has loaded.

declare global {
  interface Window {
    __hydrated?: { reports: [string, unknown][]; submits: number };
  }
}

let html: string;

// Playwright wants the first argument destructured, even with no fixture in it.
// eslint-disable-next-line no-empty-pattern
test.beforeAll(async ({}, testInfo) => {
  const vite = await createServer({
    root: fileURLToPath(new URL("../..", import.meta.url)),
    // Apart from the cache of the dev server that serves the page.
    cacheDir: testInfo.outputPath("vite"),
    // `hmr` stays on: Svelte's markup differs without it, and the page has it.
    server: { middlewareMode: true, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
    appType: "custom",
    logLevel: "error",
  });
  try {
    const { render } = (await vite.ssrLoadModule("svelte/server")) as typeof SvelteServer;
    const fixture = await vite.ssrLoadModule("/tests/browser/fixtures/HydratedForm.svelte");
    html = render(fixture["default"] as Component).body;
  } finally {
    await vite.close();
  }
});

/** Shows the server's HTML, with no code attached to it yet. */
async function showServerPage(page: Page): Promise<string[]> {
  const warnings: string[] = [];
  page.on("console", (message) => {
    if (/hydration/i.test(message.text())) warnings.push(message.text());
  });
  await gotoPage(page, "button");
  await page.evaluate((html) => {
    const host = document.createElement("div");
    host.id = "server-page";
    host.innerHTML = html;
    document.body.replaceChildren(host);
    const seen = (window.__hydrated = { reports: [] as [string, unknown][], submits: 0 });
    host.addEventListener("submit", (event) => {
      event.preventDefault();
      seen.submits += 1;
    });
  }, html);
  return warnings;
}

const hydrate = (page: Page) =>
  page.evaluate(async () => {
    const [{ hydrate, flushSync }, { default: Form }] = await Promise.all([
      import("/node_modules/.vite/deps/svelte.js"),
      import("/tests/browser/fixtures/HydratedForm.svelte"),
    ]);
    hydrate(Form, {
      target: document.getElementById("server-page")!,
      props: {
        report: (name: string, value: unknown) =>
          void window.__hydrated!.reports.push([name, value]),
      },
    });
    flushSync();
  });

const state = async (page: Page) =>
  JSON.parse((await page.getByTestId("state").textContent())!) as Record<string, unknown>;
const seen = (page: Page) => page.evaluate(() => window.__hydrated!);
const box = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });

test("values entered before hydration stay and reach the app", async ({ page }) => {
  const warnings = await showServerPage(page);
  await box(page, "Name").fill("Grace");
  await page.getByRole("searchbox", { name: "Search" }).fill("hopper");
  await page.getByLabel("Express").check();
  await page.getByLabel("Open color picker").fill("#0072b2");
  await page.getByRole("spinbutton", { name: "Quantity" }).fill("40");

  await hydrate(page);
  await expect
    .poll(() => state(page))
    .toEqual({
      name: "Grace",
      search: "hopper",
      quantity: 40,
      shipping: "express",
      color: "#0072b2",
    });
  await expect(box(page, "Name")).toHaveValue("Grace");
  await expect(page.getByLabel("Express")).toBeChecked();
  await expect(page.getByLabel("Open color picker")).toHaveValue("#0072b2");
  await expect(page.getByRole("spinbutton", { name: "Quantity" })).toHaveValue("40");

  // The number is committed on leaving the field, as after any other edit.
  await box(page, "Name").focus();
  expect((await seen(page)).reports).toEqual([
    ["name", "Grace"],
    ["shipping", "express"],
    ["quantity", 40],
  ]);
  expect(warnings).toEqual([]);
});

test("a page nobody touched reports nothing", async ({ page }) => {
  const warnings = await showServerPage(page);
  await page.getByRole("spinbutton", { name: "Quantity" }).focus();
  await hydrate(page);
  await box(page, "Name").focus();
  expect((await seen(page)).reports).toEqual([]);
  expect(warnings).toEqual([]);
  expect(await state(page)).toEqual({
    name: "Ada",
    search: "",
    quantity: 25,
    shipping: "ground",
    color: "#222222",
  });
});

test("a number field focused before hydration reports that it was cleared", async ({ page }) => {
  await showServerPage(page);
  await page.getByRole("spinbutton", { name: "Quantity" }).focus();
  await hydrate(page);
  await page.getByRole("spinbutton", { name: "Quantity" }).fill("");
  await box(page, "Name").focus();
  expect((await seen(page)).reports).toEqual([["quantity", null]]);
});

test("unavailable buttons do nothing before or after hydration", async ({ page }) => {
  await showServerPage(page);
  const pressAll = async () => {
    for (const name of ["Publish", "Saving", "Clear", "Send"]) {
      const button = page.getByRole("button", { name, exact: true });
      await button.focus();
      await expect(button).toBeFocused();
      await page.keyboard.press("Enter");
    }
  };
  await box(page, "Name").fill("Grace");
  await pressAll();
  expect((await seen(page)).submits).toBe(0);
  await expect(box(page, "Name")).toHaveValue("Grace");

  await hydrate(page);
  await pressAll();
  expect((await seen(page)).submits).toBe(0);
  await expect(page.getByRole("button", { name: "Publish" })).toHaveAttribute("type", "submit");
  await page.getByRole("button", { name: "Submit" }).click();
  expect((await seen(page)).submits).toBe(1);
});

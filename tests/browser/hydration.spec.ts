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

type Fixture = "HydratedForm" | "CorrectedForm";

const html = {} as Record<Fixture, string>;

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
    for (const name of ["HydratedForm", "CorrectedForm"] as const) {
      const fixture = await vite.ssrLoadModule(`/tests/browser/fixtures/${name}.svelte`);
      html[name] = render(fixture["default"] as Component).body;
    }
  } finally {
    await vite.close();
  }
});

/** Shows the server's HTML, with no code attached to it yet. */
async function showServerPage(page: Page, name: Fixture = "HydratedForm"): Promise<string[]> {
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
  }, html[name]);
  return warnings;
}

const hydrate = (page: Page, name: Fixture = "HydratedForm") =>
  page.evaluate(async (name) => {
    const [{ hydrate, flushSync }, { default: Form }] = await Promise.all([
      import("/node_modules/.vite/deps/svelte.js"),
      name === "HydratedForm"
        ? import("/tests/browser/fixtures/HydratedForm.svelte")
        : import("/tests/browser/fixtures/CorrectedForm.svelte"),
    ]);
    hydrate(Form, {
      target: document.getElementById("server-page")!,
      props: {
        report: (name: string, value: unknown) =>
          void window.__hydrated!.reports.push([name, value]),
      },
    });
    flushSync();
  }, name);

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

test("a field shows the app's correction of early text, even while it has the focus", async ({
  page,
}) => {
  await showServerPage(page, "CorrectedForm");
  await box(page, "Quantity").fill("280");
  await hydrate(page, "CorrectedForm");
  await expect(box(page, "Quantity")).toBeFocused();
  await expect(box(page, "Quantity")).toHaveValue("25");
  expect((await seen(page)).reports).toEqual([["capped", "25"]]);
});

test("a number field drops early text that is no number", async ({ page }) => {
  await showServerPage(page, "CorrectedForm");
  await page.getByRole("spinbutton", { name: "Amount" }).fill("abc");
  await hydrate(page, "CorrectedForm");
  await expect(page.getByRole("spinbutton", { name: "Amount" })).toHaveValue("25");
  expect(await state(page)).toMatchObject({ amount: 25 });
});

test("an early choice is reported once, and the app can correct it", async ({ page }) => {
  await showServerPage(page, "CorrectedForm");
  await page.getByLabel("express").check();
  await page.getByLabel("window").check();
  await hydrate(page, "CorrectedForm");
  await expect(page.getByLabel("courier")).toBeChecked();
  await expect(page.getByLabel("window")).toBeChecked();
  expect(await state(page)).toMatchObject({ shipping: "courier", seat: "window" });
  expect((await seen(page)).reports).toEqual([
    ["shipping", "express"],
    ["seat", "window"],
  ]);
});

test("the app keeps what was entered in a field that lost the focus early", async ({ page }) => {
  await showServerPage(page);
  await page.getByRole("spinbutton", { name: "Quantity" }).fill("40");
  await box(page, "Hex color").fill("#0072b2");
  await box(page, "Name").focus();
  await box(page, "Hex color").focus();
  await hydrate(page);
  await expect.poll(() => state(page)).toMatchObject({ quantity: 40, color: "#0072b2" });
});

test("a choice the app refuses goes back, early or late", async ({ page }) => {
  await showServerPage(page, "CorrectedForm");
  await page.getByLabel("gift yes").check();
  await hydrate(page, "CorrectedForm");
  await expect(page.getByLabel("gift no")).toBeChecked();
  await page.getByLabel("gift yes").click();
  await expect(page.getByLabel("gift no")).toBeChecked();
  expect((await seen(page)).reports).toEqual([
    ["gift", "no"],
    ["gift", "no"],
  ]);
});

test("a color the app refuses goes back, early or late", async ({ page }) => {
  await showServerPage(page, "CorrectedForm");
  const picker = page.getByLabel("Open color picker");
  await picker.focus();
  await picker.fill("#ffffff");
  await hydrate(page, "CorrectedForm");
  await expect(picker).toHaveValue("#222222");
  await expect(box(page, "Hex color")).toHaveValue("#222222");
  expect((await seen(page)).reports).toEqual([["color", "#ffffff"]]);

  await box(page, "Hex color").fill("#0072b2");
  await page.keyboard.press("Enter");
  await expect(box(page, "Hex color")).toHaveValue("#222222");
  await picker.fill("#ffffff");
  await expect(picker).toHaveValue("#222222");
  await expect(box(page, "Hex color")).toHaveValue("#222222");
});

test("a reset after hydration restores the values from the server", async ({ page }) => {
  await showServerPage(page);
  const original = {
    name: "Ada",
    search: "",
    quantity: 25,
    shipping: "ground",
    color: "#222222",
  };
  await box(page, "Name").fill("Grace");
  await hydrate(page);
  await page.getByRole("spinbutton", { name: "Quantity" }).fill("40");
  await page.getByLabel("Express").check();
  await page.getByLabel("Open color picker").fill("#0072b2");
  await expect.poll(() => state(page)).toMatchObject({ name: "Grace", color: "#0072b2" });
  await page.evaluate(() => document.querySelector("form")!.reset());
  await expect.poll(() => state(page)).toEqual(original);
  await expect(box(page, "Name")).toHaveValue("Ada");
  await expect(page.getByRole("spinbutton", { name: "Quantity" })).toHaveValue("25");
  await expect(box(page, "Hex color")).toHaveValue("#222222");
  await expect(page.getByLabel("Open color picker")).toHaveValue("#222222");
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

test("a busy choice does not change before hydration, and can take the focus after it", async ({
  page,
}) => {
  const warnings = await showServerPage(page);
  const controls = [
    page.getByRole("switch", { name: "Pause reviews" }),
    page.getByRole("checkbox", { name: "Weekly digest" }),
    page.getByRole("radio", { name: "Team" }),
  ];
  // Playwright would wait for a disabled control.
  for (const control of controls) await control.click({ force: true });
  await hydrate(page);
  for (const control of controls) {
    await expect(control).not.toBeChecked();
    await expect(control).toHaveJSProperty("disabled", false);
    await control.focus();
    await expect(control).toBeFocused();
  }
  expect((await seen(page)).reports).toEqual([]);
  expect(warnings).toEqual([]);
});

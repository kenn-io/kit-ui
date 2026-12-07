import { expect, test, type Page } from "@playwright/test";
import { gotoPage } from "./helpers.js";

type Pending = { pending: Array<{ resolve: () => void }> };

async function mountFixture(page: Page, name: "CopyRefresh" | "CopySidebar") {
  await gotoPage(page, "copy-command");
  await page.evaluate(async (name) => {
    const [{ mountReactive }, { default: Fixture }] = await Promise.all([
      import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
      name === "CopyRefresh"
        ? import("/tests/browser/fixtures/CopyRefresh.svelte")
        : import("/tests/browser/fixtures/CopySidebar.svelte"),
    ]);
    const host = document.createElement("div");
    document.body.style.margin = "0";
    document.body.replaceChildren(host);
    mountReactive(Fixture, host, {});
  }, name);
}

/** Make every clipboard write wait until the test resolves it. */
async function holdClipboard(page: Page) {
  await page.addInitScript(() => {
    const state = window as unknown as Pending;
    state.pending = [];
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: () => new Promise<void>((resolve) => state.pending.push({ resolve })) },
    });
  });
}

async function resolveWrites(page: Page, count: number) {
  await expect
    .poll(() => page.evaluate(() => (window as unknown as Pending).pending.length))
    .toBe(count);
  await page.evaluate(() => (window as unknown as Pending).pending.forEach((w) => w.resolve()));
}

const check = (page: Page, name: string) =>
  page.getByRole("button", { name: `Copy command: ${name}` }).locator("svg.lucide-check");

test.describe("parent refreshes with unchanged text", () => {
  test.beforeEach(async ({ page }) => {
    await holdClipboard(page);
    await mountFixture(page, "CopyRefresh");
  });

  test("CopyCommand keeps a pending and a finished copy", async ({ page }) => {
    await page.getByRole("button", { name: "Copy command: git status" }).click();
    await page.getByRole("button", { name: "Refresh" }).click();
    await resolveWrites(page, 1);
    await expect(check(page, "git status")).toHaveCount(1);
    await page.getByRole("button", { name: "Refresh" }).click();
    await expect(check(page, "git status")).toHaveCount(1);
    await expect(page.getByRole("status").first()).toHaveText("Copied");
  });

  test("CopyCommand keeps a step's check when oncopy rebuilds the same list", async ({ page }) => {
    await page.getByRole("button", { name: "Copy command: make build" }).click();
    await resolveWrites(page, 1);
    await expect(check(page, "make build")).toHaveCount(1);
    await page.waitForTimeout(100);
    await expect(check(page, "make build")).toHaveCount(1);
  });

  test("CopyValue keeps a pending and a finished copy", async ({ page }) => {
    const value = page.getByRole("button", { name: "Copy hash: abc123" });
    const status = value.locator("..").getByRole("status");
    await value.click();
    await page.getByRole("button", { name: "Refresh" }).click();
    await resolveWrites(page, 1);
    await expect(status).toHaveText("Copied");
    await page.getByRole("button", { name: "Refresh" }).click();
    await expect(status).toHaveText("Copied");
    await expect(value.locator(".kit-copy-value__feedback").getByText("Copied")).toBeVisible();
  });

  test("a command changed away and back stays unmarked", async ({ page }) => {
    await page.getByRole("button", { name: "Copy command: git status" }).click();
    await resolveWrites(page, 1);
    await expect(check(page, "git status")).toHaveCount(1);
    await page.getByRole("button", { name: "Toggle" }).click();
    await expect(check(page, "git log")).toHaveCount(0);
    await page.getByRole("button", { name: "Toggle" }).click();
    await expect(page.getByRole("button", { name: "Copy command: git status" })).toBeVisible();
    await expect(check(page, "git status")).toHaveCount(0);
  });
});

for (const width of [1430, 320]) {
  test(`long unbroken values and commands stay inside a fixed sidebar at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await mountFixture(page, "CopySidebar");
    const sidebar = page.getByTestId("sidebar");
    const bounds = (await sidebar.boundingBox())!;
    expect(bounds.width).toBe(240);
    expect(await sidebar.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    const controls = sidebar.locator(".kit-copy-value, .kit-copy-command");
    expect(await controls.count()).toBe(10);
    for (const control of await controls.all()) {
      const box = (await control.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(bounds.x);
      expect(box.x + box.width).toBeLessThanOrEqual(bounds.x + bounds.width);
    }
    for (const next of ["after-value", "after-wrapped", "after-command"]) {
      const box = (await page.getByTestId(next).boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(bounds.x + bounds.width);
    }
    for (const text of await sidebar.locator(".kit-copy-value__value").all())
      expect(await text.evaluate((el) => el.clientWidth)).toBeGreaterThanOrEqual(24);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  });
}

test("hover and focus leave both controls and their neighbors in place", async ({ page }) => {
  await page.setViewportSize({ width: 1430, height: 900 });
  await mountFixture(page, "CopySidebar");
  const sidebar = page.getByTestId("sidebar");
  const tracked = [
    sidebar.locator(".kit-copy-value, .kit-copy-command"),
    page.getByTestId("after-value"),
    page.getByTestId("after-wrapped"),
    page.getByTestId("after-command"),
    page.getByTestId("main"),
  ];
  const boxes = async () => {
    const out = [];
    for (const locator of tracked)
      for (const el of await locator.all())
        out.push(
          await el.evaluate((node) => {
            const r = node.getBoundingClientRect();
            return [r.x + scrollX, r.y + scrollY, r.width, r.height];
          }),
        );
    return out;
  };
  const rest = await boxes();
  const targets = await sidebar.locator(".kit-copy-value, .kit-copy-command__row").all();
  for (const target of targets) {
    await target.hover();
    expect(await boxes()).toEqual(rest);
    await target.focus();
    expect(await boxes()).toEqual(rest);
  }
});

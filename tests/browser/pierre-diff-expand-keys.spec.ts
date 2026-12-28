import { expect, test, type Page } from "@playwright/test";
import type { ComponentProps } from "svelte";
import type PierreFileDiff from "../../src/lib/components/PierreFileDiff.svelte";
import { gotoPage } from "./helpers.js";

type Settings = Partial<
  Pick<ComponentProps<typeof PierreFileDiff>, "viewMode" | "enableLineSelection">
> & { lines?: number; highlight?: boolean; slow?: boolean };

declare global {
  interface Window {
    __diff?: { selected: number[]; load: () => void };
  }
}

/** Mounts a diff with changes on lines 10 and 20, so with three gaps: lines
 * 1–9, 11–19, and 21 to the end. A slow one loads when told to. */
async function mountDiff(page: Page, settings: Settings = {}): Promise<void> {
  // Browser tests run without highlighting unless they ask for it.
  if (settings.highlight) {
    await page.addInitScript(() => Reflect.set(globalThis, "__kitUiForceSyntaxHighlight", true));
  }
  await gotoPage(page, "pierre-file-diff");
  await page.evaluate(async ({ lines = 30, highlight = false, slow = false, ...props }) => {
    const { mount } = await import("/node_modules/.vite/deps/svelte.js");
    const { default: PierreFileDiff } = await import("/src/lib/components/PierreFileDiff.svelte");
    const text = (side: string) =>
      Array.from({ length: lines }, (_, i) =>
        i === 9 || i === 19 ? `const ${side}${i + 1} = 0;` : `const line${i + 1} = ${i + 1};`,
      ).join("\n") + "\n";
    const context = { oldText: text("before"), newText: text("after") };
    const diff = { selected: [] as number[], load: () => {} };
    window.__diff = diff;
    const link = document.createElement("a");
    link.href = "#before";
    link.textContent = "Before the diff";
    const field = document.createElement("input");
    field.ariaLabel = "After the diff";
    const host = document.createElement("div");
    document.body.replaceChildren(link, host, field);
    mount(PierreFileDiff, {
      target: host,
      props: {
        file: {
          path: "lines.ts",
          patch: [10, 20]
            .flatMap((n) => [
              `@@ -${n} +${n} @@`,
              `-const before${n} = 0;`,
              `+const after${n} = 0;`,
            ])
            .concat("")
            .join("\n"),
        },
        disableSyntaxHighlighting: !highlight,
        onLineSelected: (range) => void diff.selected.push(range?.start ?? 0),
        loadFileContext: () =>
          slow
            ? new Promise((resolve) => (diff.load = () => resolve(context)))
            : Promise.resolve(context),
        ...props,
      },
    });
  }, settings);
  await expect(buttons(page).first()).toBeVisible();
}

const diff = (page: Page) => page.locator("diffs-container");
const buttons = (page: Page) => page.locator("diffs-container [data-expand-button]:visible");
const load = (page: Page) => page.evaluate(() => window.__diff!.load());

/** The name or text of the element with focus inside the diff. */
const focused = (page: Page) =>
  page.evaluate(() => {
    const active = document.querySelector("diffs-container")?.shadowRoot?.activeElement;
    return active ? (active.getAttribute("aria-label") ?? active.textContent.trim()) : null;
  });

const FIRST = "Show more lines before the change below";
const MIDDLE = "Show unmodified lines";
const LAST = "Show more lines after the change above";

for (const viewMode of ["unified", "split"] as const) {
  for (const key of ["Enter", "Space"]) {
    test(`Tab and ${key} open every gap of a ${viewMode} diff in turn`, async ({ page }) => {
      await mountDiff(page, { viewMode });
      await page.getByRole("link", { name: "Before the diff" }).focus();
      for (const [button, line] of [
        [FIRST, 1],
        [MIDDLE, 11],
        [LAST, 21],
      ] as const) {
        await page.keyboard.press("Tab");
        await expect.poll(() => focused(page)).toBe(button);
        await expect(diff(page)).not.toContainText(`line${line} =`);
        await page.keyboard.press(key);
        await expect(diff(page)).toContainText(`line${line} =`);
        // The number of the first line that appeared.
        await expect.poll(() => focused(page)).toBe(String(line));
      }
    });
  }
}

test("a long gap keeps focus on the button that shows more of it", async ({ page }) => {
  await mountDiff(page, { lines: 500 });
  const shown = diff(page).locator("[data-line-type='context-expanded'][data-line]");
  // The last gap gets its button once the file has loaded.
  await buttons(page).first().focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => focused(page)).toBe("1");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect.poll(() => focused(page)).toBe(LAST);
  const before = await shown.count();
  await page.keyboard.press("Enter");
  await expect.poll(() => shown.count()).toBeGreaterThan(before);
  const first = await shown.count();
  await expect.poll(() => focused(page)).toBe(LAST);
  await page.keyboard.press("Enter");
  await expect.poll(() => shown.count()).toBeGreaterThan(first);
  await expect.poll(() => focused(page)).toBe(LAST);
});

test("focus stays on the line number when the code gets its colors", async ({ page }) => {
  await mountDiff(page, { enableLineSelection: true, highlight: true });
  await buttons(page).first().focus();
  await page.keyboard.press("Enter");
  await expect(
    diff(page).locator("[data-line][data-diff-new-line='1'] span[style*='--diffs-token']").first(),
  ).toBeVisible();
  await expect.poll(() => focused(page)).toBe("Select new line 1");
});

test("holding Enter opens the lines and selects none", async ({ page }) => {
  await mountDiff(page, { enableLineSelection: true });
  await buttons(page).first().focus();
  await page.keyboard.down("Enter");
  await expect.poll(() => focused(page)).toBe("Select new line 1");
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  expect(await page.evaluate(() => window.__diff!.selected)).toEqual([]);
  await page.keyboard.press("Enter");
  expect(await page.evaluate(() => window.__diff!.selected)).toEqual([1]);
});

test.describe("while the lines load", () => {
  test("focus stays on a button the reader moved to", async ({ page }) => {
    await mountDiff(page, { slow: true });
    await buttons(page).first().focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await expect.poll(() => focused(page)).toBe(MIDDLE);
    await load(page);
    await expect(diff(page)).toContainText("line1 =");
    await expect.poll(() => focused(page)).toBe(MIDDLE);
  });

  test("a reader who scrolled on is not pulled back", async ({ page }) => {
    await mountDiff(page, { slow: true });
    await page.evaluate(() => (document.body.style.paddingBottom = "3000px"));
    await buttons(page).first().focus();
    await page.keyboard.press("Enter");
    await page.evaluate(() => window.scrollTo(0, 2000));
    await load(page);
    await expect(diff(page)).toContainText("line1 =");
    await expect.poll(() => focused(page)).toBe("1");
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(1500);
  });

  test("focus that went to another field, or to nothing, stays away", async ({ page }) => {
    await mountDiff(page, { slow: true });
    await buttons(page).first().focus();
    await page.keyboard.press("Enter");
    const field = page.getByRole("textbox", { name: "After the diff" });
    await field.focus();
    await page.keyboard.type("note");
    await field.blur();
    await load(page);
    await expect(diff(page)).toContainText("line1 =");
    expect(await focused(page)).toBeNull();
  });
});

test("the mouse opens lines without moving focus onto them", async ({ page }) => {
  await mountDiff(page);
  await buttons(page).first().click();
  await expect(diff(page)).toContainText("line1 =");
  expect(await focused(page)).toBeNull();
});

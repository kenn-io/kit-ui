import { expect, test, type Page } from "@playwright/test";
import type { ComponentProps } from "svelte";
import type Fixture from "./fixtures/DialogShortcuts.svelte";
import { gotoPage } from "./helpers.js";

type Props = ComponentProps<typeof Fixture>;

/** Opens the dialog in an app where "e" archives the selected item, and "x"
 * works on the item in the dialog. Returns how often each has run. */
async function openDialog(page: Page, props: Props) {
  await gotoPage(page, "modal");
  const app = await page.evaluateHandle(async (props) => {
    const [{ appShortcuts, initShortcuts }, { mountReactive }, { default: Fixture }] =
      await Promise.all([
        import("/src/lib/utils/shortcuts.ts"),
        import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
        import("/tests/browser/fixtures/DialogShortcuts.svelte"),
      ]);
    initShortcuts();
    const runs = { e: 0, x: 0 };
    appShortcuts.register("e", () => (runs.e += 1));
    appShortcuts.register("x", () => (runs.x += 1), { scope: "item" });
    const host = document.createElement("div");
    host.style.cssText = "position: fixed; left: 4px; top: 4px; z-index: 5";
    document.body.append(host);
    const { update } = mountReactive(Fixture, host, props);
    return { runs, update };
  }, props);
  await page.getByRole("button", { name: "Open dialog" }).click();
  const dialog = page.getByRole("dialog", { name: "Item" });
  await expect(dialog).toBeVisible();
  return {
    dialog,
    runs: () => app.evaluate(({ runs }) => ({ ...runs })),
    update: (next: Partial<Props>) => app.evaluate(({ update }, next) => void update(next), next),
  };
}

for (const kind of ["modal", "drawer", "confirm"] as const) {
  test(`a key leaves the page behind a ${kind} alone`, async ({ page }) => {
    const { dialog, runs } = await openDialog(page, { kind });
    await page.keyboard.press("e");
    expect(await runs()).toEqual({ e: 0, x: 0 });

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await page.keyboard.press("e");
    expect(await runs()).toEqual({ e: 1, x: 0 });
  });
}

for (const kind of ["modal", "drawer"] as const) {
  test(`a ${kind} can leave the app's shortcuts on`, async ({ page }) => {
    const { runs } = await openDialog(page, { kind, pauseShortcuts: false });
    await page.keyboard.press("e");
    expect(await runs()).toEqual({ e: 1, x: 0 });
  });

  for (const scoped of ["around", "inside"] as const) {
    test(`shortcuts that an app adds ${scoped} its ${kind} work there`, async ({ page }) => {
      const { runs } = await openDialog(page, { kind, scoped });
      await page.keyboard.press("e");
      await page.keyboard.press("x");
      expect(await runs()).toEqual({ e: 0, x: 1 });
    });
  }

  test(`shortcuts of a ${kind} go on working when its props change`, async ({ page }) => {
    const { runs, update } = await openDialog(page, {
      kind,
      scoped: "inside",
      pauseShortcuts: false,
    });
    await page.keyboard.press("x");
    expect(await runs()).toEqual({ e: 0, x: 1 });

    await update({ title: "Item 2" });
    await expect(page.getByRole("dialog", { name: "Item 2" })).toBeVisible();
    await page.keyboard.press("x");
    expect(await runs()).toEqual({ e: 0, x: 2 });

    await update({ pauseShortcuts: true });
    await page.keyboard.press("x");
    await page.keyboard.press("e");
    expect(await runs()).toEqual({ e: 0, x: 3 });
  });

  test(`shortcuts work in a ${kind} that opens while another fades out`, async ({ page }) => {
    await gotoPage(page, "modal");
    const app = await page.evaluateHandle(async (kind) => {
      const [{ appShortcuts, initShortcuts }, { mountReactive }, { default: Fixture }] =
        await Promise.all([
          import("/src/lib/utils/shortcuts.ts"),
          import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
          import("/tests/browser/fixtures/FadingDialogs.svelte"),
        ]);
      initShortcuts();
      const runs = { x: 0 };
      appShortcuts.register("x", () => (runs.x += 1), { scope: "item" });
      mountReactive(Fixture, document.body, { kind });
      return runs;
    }, kind);
    await page.getByRole("button", { name: "Next" }).click();
    await expect(page.getByRole("dialog", { name: "Second" })).toBeVisible();
    await page.keyboard.press("x");
    expect(await app.evaluate(({ x }) => x)).toBe(1);
  });

  test(`a ${kind} can start and stop pausing while it is open`, async ({ page }) => {
    const { runs, update } = await openDialog(page, { kind });
    await update({ pauseShortcuts: false });
    await page.keyboard.press("e");
    expect(await runs()).toEqual({ e: 1, x: 0 });
    await update({ pauseShortcuts: true });
    await page.keyboard.press("e");
    expect(await runs()).toEqual({ e: 1, x: 0 });
  });

  for (const pauseShortcuts of [true, false]) {
    test(`the keys of a diff in a ${kind} work with pauseShortcuts ${pauseShortcuts}`, async ({
      page,
    }) => {
      const { dialog } = await openDialog(page, {
        kind,
        pauseShortcuts,
        diff: true,
        nested: true,
      });
      const viewed = dialog.locator("[data-kit-diff-progress]");
      await expect(viewed).toHaveText("0 / 2 viewed");
      await page.keyboard.press("v");
      await expect(viewed).toHaveText("1 / 2 viewed");

      // A dialog over this one takes the keys, and gives them back.
      await page.getByRole("button", { name: "Open nested" }).click();
      const nested = page.getByRole("dialog", { name: "Nested" });
      await expect(nested).toBeVisible();
      await page.keyboard.press("v");
      await page.keyboard.press("Escape");
      await expect(nested).toBeHidden();
      await expect(viewed).toHaveText("1 / 2 viewed");
      await page.keyboard.press("v");
      await expect(viewed).toHaveText("0 / 2 viewed");
    });
  }
}

test("the keys of a diff stop when its dialog closes, also while it fades out", async ({
  page,
}) => {
  await gotoPage(page, "modal");
  await page.evaluate(async () => {
    const [{ mountReactive }, { default: Fixture }] = await Promise.all([
      import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
      import("/tests/browser/fixtures/FadingDiff.svelte"),
    ]);
    mountReactive(Fixture, document.body, {});
  });
  await page.getByRole("button", { name: "Open diff" }).click();
  const viewed = page.getByRole("status").filter({ hasText: "viewed" });
  await page.keyboard.press("v");
  await expect(viewed).toHaveText("1 viewed");

  await page.keyboard.press("Escape");
  await expect(page.getByTestId("fading")).toHaveAttribute("inert");
  await page.keyboard.press("v");
  // Long enough for a key that did count to show.
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(done)));
  await expect(viewed).toHaveText("1 viewed");
});

test("the keys of a diff work in a native dialog on a page made inert", async ({ page }) => {
  await gotoPage(page, "modal");
  await page.evaluate(async () => {
    const [{ mountReactive }, { default: DiffViewer }] = await Promise.all([
      import("/tests/browser/fixtures/mount-reactive.svelte.ts"),
      import("/src/lib/components/DiffViewer.svelte"),
    ]);
    const main = document.createElement("main");
    const dialog = document.createElement("dialog");
    dialog.style.cssText = "width: 900px; height: 300px";
    main.append(dialog);
    document.body.append(main);
    const patch = "@@ -1,1 +1,1 @@\n-a\n+b\n";
    mountReactive(DiffViewer, dialog, { files: [{ path: "a.ts", status: "modified", patch }] });
    main.inert = true;
    dialog.showModal();
  });
  await page.keyboard.press("v");
  await expect(page.locator("dialog [data-kit-diff-progress]")).toHaveText("1 / 1 viewed");
});
